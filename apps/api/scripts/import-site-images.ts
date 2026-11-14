import { and, eq, sql } from 'drizzle-orm'
import { copyFile, mkdir, readdir } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import sharp from 'sharp'
import { db } from '../src/db/client.ts'
import { images, products, siteProducts, sites } from '../src/db/schema.ts'
import { env } from '../src/env.ts'

const smallWidth = 360
const quality = 82

const [slug, ...folders] = process.argv.slice(2)
if (!slug || folders.length === 0) {
  console.error('Usage: node --env-file=.env scripts/import-site-images.ts <site> <folder>...')
  process.exit(1)
}

const [site] = await db.select({ id: sites.id }).from(sites).where(eq(sites.slug, slug))
if (!site) {
  throw new Error(`Site ${slug} is not in the database`)
}
const productIds = new Map(
  (
    await db
      .select({ id: products.id, sku: products.sku })
      .from(products)
      .innerJoin(siteProducts, and(eq(siteProducts.productId, products.id), eq(siteProducts.siteId, site.id)))
      .where(eq(products.isActive, true))
  ).map(product => [product.sku, product.id])
)

const sources = new Map<string, string>()
for (const folder of folders) {
  for (const name of await readdir(folder)) {
    const sku = basename(name, extname(name))
    if (sources.has(sku)) {
      throw new Error(`SKU ${sku} has two files, ${sources.get(sku)} and ${join(folder, name)}`)
    }
    sources.set(sku, join(folder, name))
  }
}

await mkdir(join(env.IMAGES_DIR, 'original', slug), { recursive: true })
await mkdir(join(env.IMAGES_DIR, String(smallWidth), slug), { recursive: true })

const saved = []
const skipped = []
for (const [sku, source] of sources) {
  const productId = productIds.get(sku)
  if (productId === undefined) {
    skipped.push(sku)
    continue
  }
  const path = `${slug}/${sku}-${productId}.webp`
  const original = join(env.IMAGES_DIR, 'original', path)
  if (extname(source) === '.webp') {
    await copyFile(source, original)
  } else {
    await sharp(source).webp({ quality }).toFile(original)
  }
  await sharp(original)
    .resize(smallWidth)
    .webp({ quality })
    .toFile(join(env.IMAGES_DIR, String(smallWidth), path))
  const { width, height } = await sharp(original).metadata()
  saved.push({ productId, siteId: site.id, path, width, height })
  if (saved.length % 100 === 0) {
    console.log(`${saved.length} converted`)
  }
}

if (saved.length > 0) {
  await db
    .insert(images)
    .values(saved)
    .onConflictDoUpdate({
      target: [images.productId, images.siteId],
      set: { path: sql`excluded.path`, width: sql`excluded.width`, height: sql`excluded.height` },
    })
}
console.log(`${saved.length} images saved for ${slug}`)
console.log(`${skipped.length} files skipped, their SKU is not in the ${slug} catalog: ${skipped.sort().join(' ')}`)
await db.$client.end()
