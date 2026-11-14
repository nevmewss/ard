import type { AdminPhotoLinkRequest } from '@limans/contracts/admin-photos'
import type { AdminProductRow } from '@limans/contracts/admin-products'
import { photoBatchAction } from '@limans/domain/admin-photo-batch'
import { photoPath, photoPathBelongs } from '@limans/domain/admin-photo-path'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { createHash, randomUUID } from 'node:crypto'
import { access, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import sharp from 'sharp'
import { db, type Tx } from '../db/client.ts'
import { images, products, siteProducts, sites } from '../db/schema.ts'
import { env } from '../env.ts'
import { writeJournal } from './journal.ts'
import { listProductRows } from './products.ts'

const ORIGINAL_MAX_SIDE = 1600
const SMALL_WIDTH = 360
const QUALITY = 82
const FORMATS = new Set(['jpeg', 'png', 'webp'])

function originalFile(path: string): string {
  return join(env.IMAGES_DIR, 'original', path)
}

function smallFile(path: string): string {
  return join(env.IMAGES_DIR, String(SMALL_WIDTH), path)
}

async function exists(file: string): Promise<boolean> {
  return access(file).then(
    () => true,
    () => false
  )
}

export async function photoFilesExist(path: string): Promise<boolean> {
  return (await exists(originalFile(path))) && (await exists(smallFile(path)))
}

export async function writeNew(file: string, bytes: Buffer): Promise<void> {
  await mkdir(dirname(file), { recursive: true })
  const temp = `${file}.${randomUUID()}.part`
  try {
    await writeFile(temp, bytes)
    if (await exists(file)) {
      await unlink(temp)
    } else {
      await rename(temp, file)
    }
  } catch (error) {
    await unlink(temp).catch(() => undefined)
    throw error
  }
}

async function readable(file: string): Promise<boolean> {
  return (async () => sharp(file).metadata())().then(
    () => true,
    () => false
  )
}

export type UploadResult = { ok: true; path: string } | { ok: false; error: 'not_found' | 'invalid_image' }

export async function uploadPhoto(input: { bytes: Buffer; sku: string; site: string | null }): Promise<UploadResult> {
  const [product] = await db
    .select({ id: products.id, sku: products.sku })
    .from(products)
    .where(and(eq(products.sku, input.sku), eq(products.isActive, true)))
  if (!product) {
    return { ok: false, error: 'not_found' }
  }
  if (input.site !== null) {
    const [row] = await db
      .select({ productId: siteProducts.productId })
      .from(siteProducts)
      .innerJoin(sites, eq(sites.id, siteProducts.siteId))
      .where(and(eq(siteProducts.productId, product.id), eq(sites.slug, input.site)))
    if (!row) {
      return { ok: false, error: 'not_found' }
    }
  }
  const format = await (async () => sharp(input.bytes).metadata())().then(
    metadata => metadata.format,
    () => undefined
  )
  if (!format || !FORMATS.has(format)) {
    return { ok: false, error: 'invalid_image' }
  }
  const hash = createHash('sha256').update(input.bytes).digest('hex').slice(0, 12)
  const path = photoPath({ sku: product.sku, productId: product.id, site: input.site, hash })
  const original = originalFile(path)
  const small = smallFile(path)
  const originalExists = await exists(original)
  const smallExists = await exists(small)
  const originalBytes = originalExists
    ? await readFile(original)
    : await (async () =>
        sharp(input.bytes)
          .rotate()
          .resize({ width: ORIGINAL_MAX_SIDE, height: ORIGINAL_MAX_SIDE, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: QUALITY })
          .toBuffer())().catch(() => null)
  const smallBytes =
    smallExists || !originalBytes
      ? null
      : await (async () => sharp(originalBytes).resize(SMALL_WIDTH).webp({ quality: QUALITY }).toBuffer())().catch(
          () => null
        )
  if (!originalBytes || (!smallExists && !smallBytes)) {
    return { ok: false, error: 'invalid_image' }
  }
  if (!originalExists) {
    await writeNew(original, originalBytes)
  }
  if (smallBytes) {
    await writeNew(small, smallBytes)
  }
  return { ok: true, path }
}

export async function currentPhoto(
  executor: Pick<Tx, 'select'>,
  productId: number,
  siteId: number | null
): Promise<string | null> {
  const [row] = await executor
    .select({ path: images.path })
    .from(images)
    .where(and(eq(images.productId, productId), siteId === null ? isNull(images.siteId) : eq(images.siteId, siteId)))
  return row?.path ?? null
}

export async function setPhoto(tx: Tx, productId: number, siteId: number | null, path: string | null): Promise<void> {
  const where = and(
    eq(images.productId, productId),
    siteId === null ? isNull(images.siteId) : eq(images.siteId, siteId)
  )
  if (path === null) {
    await tx.delete(images).where(where)
    return
  }
  const { width, height } = await sharp(originalFile(path)).metadata()
  const values = { path, width: width ?? 0, height: height ?? 0 }
  const updated = await tx.update(images).set(values).where(where).returning({ id: images.id })
  if (!updated.length) {
    await tx.insert(images).values({ productId, siteId, ...values })
  }
}

export async function photoAcceptable(
  path: string,
  stored: string | null,
  target: { sku: string; productId: number; site: string | null }
): Promise<boolean> {
  return (
    path === stored ||
    (photoPathBelongs(path, target) && (await photoFilesExist(path)) && (await readable(originalFile(path))))
  )
}

export type LinkResult =
  | { ok: true; products: AdminProductRow[]; previous: { sku: string; path: string | null }[] }
  | { ok: false; sku: string }

export async function linkPhotos(request: AdminPhotoLinkRequest, accountId: number): Promise<LinkResult> {
  const skus = request.links.map(link => link.sku)
  const failed = { ok: false, sku: skus[0]! } as const
  const outcome = await db.transaction(async tx => {
    const productRows = await tx
      .select({ id: products.id, sku: products.sku, title: products.title })
      .from(products)
      .where(and(eq(products.isActive, true), inArray(products.sku, skus)))
      .for('update')
    const productOf = new Map(productRows.map(row => [row.sku, row]))
    let siteId: number | null = null
    if (request.site !== null) {
      const [site] = await tx.select({ id: sites.id }).from(sites).where(eq(sites.slug, request.site))
      if (!site) {
        return failed
      }
      siteId = site.id
    }
    const previous: { sku: string; path: string | null }[] = []
    const changed: {
      productId: number
      sku: string
      title: string
      path: string | null
      stored: string | null
    }[] = []
    for (const link of request.links) {
      const product = productOf.get(link.sku)
      if (!product) {
        return { ok: false, sku: link.sku } as const
      }
      if (siteId !== null) {
        const [row] = await tx
          .select({ productId: siteProducts.productId })
          .from(siteProducts)
          .where(and(eq(siteProducts.productId, product.id), eq(siteProducts.siteId, siteId)))
        if (!row) {
          return { ok: false, sku: link.sku } as const
        }
      }
      const stored = await currentPhoto(tx, product.id, siteId)
      previous.push({ sku: link.sku, path: stored })
      if (link.path === stored) {
        continue
      }
      if (
        link.path !== null &&
        !(await photoAcceptable(link.path, stored, { sku: product.sku, productId: product.id, site: request.site }))
      ) {
        return { ok: false, sku: link.sku } as const
      }
      changed.push({ productId: product.id, sku: link.sku, title: product.title, path: link.path, stored })
    }
    for (const change of changed) {
      await setPhoto(tx, change.productId, siteId, change.path)
    }
    if (changed.length) {
      const common = new Map<number, string>()
      if (siteId !== null) {
        const rows = await tx
          .select({ productId: images.productId, path: images.path })
          .from(images)
          .where(
            and(
              isNull(images.siteId),
              inArray(
                images.productId,
                changed.map(change => change.productId)
              )
            )
          )
        rows.forEach(row => common.set(row.productId, row.path))
      }
      const side = (productId: number, path: string | null): string =>
        siteId === null ? (path ?? '-') : (path ?? `как в общем (${common.get(productId) ?? '-'})`)
      await writeJournal(
        {
          accountId,
          action: photoBatchAction(
            changed.map(change => change.sku),
            request.undo
          ),
          scope: siteId === null ? { kind: 'common' } : { kind: 'site', siteId },
          products: changed.map(change => ({
            sku: change.sku,
            title: change.title,
            changes: [
              {
                field: 'фото',
                before: side(change.productId, change.stored),
                after: side(change.productId, change.path),
              },
            ],
          })),
        },
        tx
      )
    }
    return { ok: true, previous } as const
  })
  if (!outcome.ok) {
    return outcome
  }
  const fresh = new Map((await listProductRows(db, skus)).map(row => [row.sku, row]))
  return { ok: true, products: skus.map(sku => fresh.get(sku)!), previous: outcome.previous }
}
