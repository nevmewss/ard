import { parse } from 'csv-parse/sync'
import { eq, sql } from 'drizzle-orm'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import sharp from 'sharp'
import { db } from '../src/db/client.ts'
import { images, products } from '../src/db/schema.ts'
import { env } from '../src/env.ts'

const smallWidth = 360

const path = process.argv[2]
if (!path) {
  console.error('Usage: node --env-file=.env scripts/import-tilda-images.ts <catalog.csv>')
  process.exit(1)
}

const rows: { SKU: string; Photo?: string }[] = parse(readFileSync(path, 'utf8'), {
  bom: true,
  delimiter: ';',
  columns: true,
})
const productIds = new Map(
  (await db.select({ id: products.id, sku: products.sku }).from(products).where(eq(products.isActive, true))).map(
    product => [product.sku, product.id]
  )
)

await mkdir(join(env.IMAGES_DIR, 'original'), { recursive: true })
await mkdir(join(env.IMAGES_DIR, String(smallWidth)), { recursive: true })

const saved = []
let downloaded = 0
for (const row of rows) {
  const productId = productIds.get(row.SKU)
  if (productId === undefined) {
    throw new Error(`SKU ${row.SKU} is not in the database, import the catalog first`)
  }
  if (!row.Photo) {
    throw new Error(`SKU ${row.SKU} has no photo`)
  }

  const file = `${row.SKU}-${productId}${extname(new URL(row.Photo).pathname)}`
  const original = join(env.IMAGES_DIR, 'original', file)
  if (!existsSync(original)) {
    const response = await fetch(row.Photo, { signal: AbortSignal.timeout(30_000) })
    if (!response.ok) {
      throw new Error(`SKU ${row.SKU} photo ${row.Photo} answered ${response.status}`)
    }
    await writeFile(`${original}.part`, Buffer.from(await response.arrayBuffer()))
    await rename(`${original}.part`, original)
    downloaded++
    if (downloaded % 50 === 0) {
      console.log(`${downloaded} downloaded`)
    }
    await setTimeout(300)
  }

  const small = join(env.IMAGES_DIR, String(smallWidth), file)
  if (!existsSync(small)) {
    await sharp(original).resize(smallWidth).toFile(small)
  }

  const { width, height } = await sharp(original).metadata()
  saved.push({ productId, path: file, width, height })
}

await db
  .insert(images)
  .values(saved)
  .onConflictDoUpdate({
    target: [images.productId, images.siteId],
    set: { path: sql`excluded.path`, width: sql`excluded.width`, height: sql`excluded.height` },
  })
await db.$client.end()

console.log(`${saved.length} images, ${downloaded} downloaded`)
