import type { AdminCatalogTile, AdminCatalogTilesSite } from '@limans/contracts/admin-catalog-tiles'
import type { JournalChange } from '@limans/contracts/admin-journal'
import {
  CATALOG_TILE_KEYS,
  CATALOG_TILE_LABELS,
  TILE_IMAGE_SIZE,
  type CatalogTileKey,
  type CatalogTilesInput,
} from '@limans/domain/catalog-tiles'
import { asc, eq } from 'drizzle-orm'
import { createHash } from 'node:crypto'
import { access } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { db } from '../db/client.ts'
import { catalogTiles, sites } from '../db/schema.ts'
import { env } from '../env.ts'
import { writeJournal } from './journal.ts'
import { writeNew } from './photos.ts'

const IMAGE_QUALITY = 85
const IMAGE_FORMATS = new Set(['jpeg', 'png', 'webp'])

export type SaveCatalogTilesResult =
  { ok: true } | { ok: false; noTiles: true } | { ok: false; invalid: CatalogTileKey }

function fileExists(file: string): Promise<boolean> {
  return access(file).then(
    () => true,
    () => false
  )
}

function imageFile(path: string): string {
  return join(env.IMAGES_DIR, 'original', path.replace(/^\/images\/original\//, ''))
}

export async function listCatalogTiles(): Promise<AdminCatalogTilesSite[]> {
  const rows = await db
    .select({ site: sites.slug, key: catalogTiles.key, image: catalogTiles.image, priceText: catalogTiles.priceText })
    .from(catalogTiles)
    .innerJoin(sites, eq(sites.id, catalogTiles.siteId))
    .orderBy(asc(sites.id), asc(catalogTiles.id))
  const bySite = new Map<string, AdminCatalogTile[]>()
  for (const { site, ...tile } of rows) {
    bySite.set(site, [...(bySite.get(site) ?? []), { ...tile, key: tile.key as CatalogTileKey }])
  }
  return [...bySite].map(([site, tiles]) => ({
    site,
    tiles: [...tiles].sort((a, b) => CATALOG_TILE_KEYS.indexOf(a.key) - CATALOG_TILE_KEYS.indexOf(b.key)),
  }))
}

export async function saveCatalogTiles(input: CatalogTilesInput, accountId: number): Promise<SaveCatalogTilesResult> {
  return db.transaction(async tx => {
    const [site] = await tx.select({ id: sites.id }).from(sites).where(eq(sites.slug, input.site))
    const stored = site ? await tx.select().from(catalogTiles).where(eq(catalogTiles.siteId, site.id)) : []
    if (!site || stored.length === 0) {
      return { ok: false, noTiles: true } as const
    }
    const changed = []
    for (const tile of input.tiles) {
      const before = stored.find(row => row.key === tile.key)
      if (!before) {
        return { ok: false, invalid: tile.key } as const
      }
      if (before.image === tile.image && before.priceText === tile.priceText) {
        continue
      }
      // the path comes from the browser, so a new one must not point at a file that is not there
      if (tile.image !== null && tile.image !== before.image && !(await fileExists(imageFile(tile.image)))) {
        return { ok: false, invalid: tile.key } as const
      }
      changed.push({ tile, before })
    }
    const changes: JournalChange[] = []
    for (const { tile, before } of changed) {
      await tx
        .update(catalogTiles)
        .set({ image: tile.image, priceText: tile.priceText })
        .where(eq(catalogTiles.id, before.id))
      const label = CATALOG_TILE_LABELS[tile.key]
      if (before.image !== tile.image) {
        changes.push({
          field: `Плитка "${label}", картинка`,
          before: before.image ?? 'нет',
          after: tile.image ?? 'нет',
        })
      }
      if (before.priceText !== tile.priceText) {
        changes.push({
          field: `Плитка "${label}", красный текст`,
          before: before.priceText || 'пусто',
          after: tile.priceText || 'пусто',
        })
      }
    }
    if (changes.length > 0) {
      await writeJournal(
        { accountId, action: 'Поменял плитки каталога', scope: { kind: 'site', siteId: site.id }, changes },
        tx
      )
    }
    return { ok: true } as const
  })
}

export async function saveTileImage(bytes: Buffer): Promise<{ ok: true; path: string } | { ok: false }> {
  const format = await (async () => sharp(bytes).metadata())().then(
    metadata => metadata.format,
    () => undefined
  )
  if (!format || !IMAGE_FORMATS.has(format)) {
    return { ok: false }
  }
  const jpeg = await (async () =>
    sharp(bytes)
      .rotate()
      .resize(TILE_IMAGE_SIZE, TILE_IMAGE_SIZE, { fit: 'cover' })
      // a PNG with transparency has no alpha in JPEG, the tile shows it on white
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: IMAGE_QUALITY })
      .toBuffer())().catch(() => null)
  if (!jpeg) {
    return { ok: false }
  }
  const hash = createHash('sha256').update(jpeg).digest('hex').slice(0, 12)
  const path = `/images/original/tiles/${hash}.jpg`
  await writeNew(imageFile(path), jpeg)
  return { ok: true, path }
}
