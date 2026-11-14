import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import pg from 'pg'
import {
  brands,
  hitPositions,
  images,
  products,
  sections,
  siteProducts,
  siteSettings,
  sites,
  superSaleProducts,
} from '../apps/api/src/db/schema.ts'
import { SITES, assertSiteTable } from './sites.ts'

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  throw new Error('DATABASE_URL is missing')
}

const imagesDir = process.env.IMAGES_DIR
if (!imagesDir) {
  throw new Error('IMAGES_DIR is missing')
}
const TINY_WEBP = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64')

const url = new URL(databaseUrl)
const name = url.pathname.slice(1)

const admin = new pg.Client({ connectionString: new URL('/postgres', url).href })
await admin.connect()
await admin.query(`drop database if exists "${name}" with (force)`)
await admin.query(`create database "${name}"`)
await admin.end()

const db = drizzle(url.href)
await migrate(db, { migrationsFolder: 'apps/api/drizzle' })

assertSiteTable()
const [site] = await db.insert(sites).values({ slug: 'beauty', title: 'Beauty-Parfum' }).returning({ id: sites.id })
const siteIds = new Map<string, number>()
for (const row of SITES) {
  if (row.slug === 'beauty' && site) {
    siteIds.set(row.slug, site.id)
    continue
  }
  const [existing] = await db.select({ id: sites.id }).from(sites).where(eq(sites.slug, row.slug))
  if (!existing) {
    throw new Error(`site "${row.slug}" from the e2e site table is missing after migrations`)
  }
  siteIds.set(row.slug, existing.id)
}
await db.insert(siteSettings).values([
  { key: 'home.visitors', siteId: site.id, value: { min: 925, max: 1100 } },
  { key: 'home.checkouts', siteId: site.id, value: { min: 115, max: 135 } },
  { key: 'card.leftTop', siteId: site.id, value: { min: 4, max: 8 } },
  { key: 'card.leftRegular', siteId: site.id, value: { min: 6, max: 13 } },
  { key: 'card.orderedTop', siteId: site.id, value: { min: 70000, max: 85000 } },
  { key: 'card.orderedRegular', siteId: site.id, value: { min: 30000, max: 40000 } },
  { key: 'card.watchingTop', siteId: site.id, value: { min: 20, max: 30 } },
  { key: 'card.watchingRegular', siteId: site.id, value: { min: 5, max: 10 } },
  { key: 'description.oils', siteId: site.id, value: 35 },
  { key: 'description.longevity', siteId: site.id, value: 28 },
  {
    key: 'contacts.addresses',
    siteId: site.id,
    value: [
      { name: 'Головний офіс', line: 'м. Київ БЦ Гулівер оф. 546' },
      { name: 'Склад Харків', line: 'Провулок Подільський 7' },
      { name: 'Склад Одеса', line: 'Проспект Лесі Українки 11' },
      { name: 'Склад Дніпро', line: 'Вул. Барикадна 15А' },
    ],
  },
  { key: 'cart.setPrice', siteId: site.id, value: 131 },
  { key: 'cart.fopName', siteId: site.id, value: 'ФОП Тест Реквізитів' },
  { key: 'cart.fopIban', siteId: site.id, value: 'UA213223130000026007233566001' },
  { key: 'cart.fopTaxId', siteId: site.id, value: '12345678' },
  { key: 'cart.fopCard', siteId: site.id, value: '4111111111111111' },
])
await db.delete(siteSettings).where(inArray(siteSettings.key, ['pixels.meta', 'pixels.tiktok']))
await db.insert(siteSettings).values(
  SITES.flatMap(row => [
    { key: 'pixels.meta', siteId: siteIds.get(row.slug)!, value: ['100000000000001', '100000000000002'] },
    { key: 'pixels.tiktok', siteId: siteIds.get(row.slug)!, value: ['E2ETIKTOKPIXEL000001', 'E2ETIKTOKPIXEL000002'] },
  ])
)
const commonRates = { 'cart.bottleFee': 14, 'cart.sprayFee': 15, 'cart.packingFee': 24, 'cart.fopDiscount': 8 }
for (const [key, value] of Object.entries(commonRates)) {
  await db
    .update(siteSettings)
    .set({ value })
    .where(and(isNull(siteSettings.siteId), eq(siteSettings.key, key)))
}
const [brand] = await db.insert(brands).values({ title: 'E2E Brand' }).returning({ id: brands.id })
const [women] = await db
  .insert(sections)
  .values({ slug: 'women', title: 'Жіночі 100 мл' })
  .returning({ id: sections.id })
const [mini] = await db.insert(sections).values({ slug: 'mini', title: 'Парфуми 5 мл' }).returning({ id: sections.id })
const [men] = await db.insert(sections).values({ slug: 'men', title: 'Чоловічі 100 мл' }).returning({ id: sections.id })
const [unisex] = await db
  .insert(sections)
  .values({ slug: 'unisex', title: 'Унісекс 100 мл' })
  .returning({ id: sections.id })

const [mini10] = await db
  .insert(sections)
  .values({ slug: 'mini10', title: 'Пробники ароматів 10 мл' })
  .returning({ id: sections.id })

if (!site || !brand || !women || !mini || !men || !unisex || !mini10) {
  throw new Error('seed insert did not return a row')
}

const seedProducts = [
  {
    sku: '9003',
    sectionId: women.id,
    title: 'Парфуми № 9003 (аромат схожий на Gamma Oud) Жіночі 100 мл',
    isTop: false,
    price: 1350,
  },
  {
    sku: '54',
    sectionId: women.id,
    title: 'Парфуми № 54 (аромат схожий на Eta Vanilla) Жіночі 100 мл',
    isTop: true,
    price: 1150,
  },
  {
    sku: '9001',
    sectionId: women.id,
    title: 'Парфуми № 9001 (аромат схожий на Alpha Rose) Жіночі 100 мл',
    isTop: false,
    price: 1200,
  },
  {
    sku: '144',
    sectionId: women.id,
    title: 'Парфуми № 144 (аромат схожий на Theta Lily) Жіночі 100 мл',
    isTop: true,
    price: 1250,
  },
  {
    sku: '09004',
    sectionId: mini.id,
    title: 'Пробник №09004 (аромат схожий на Delta Amber) Жіночий 5 мл',
    isTop: true,
    price: 250,
  },
  {
    sku: '9101',
    sectionId: men.id,
    title: 'Парфуми №9101 (аромат схожий на Kappa Musk) Чоловічі 100 мл',
    isTop: false,
    price: 1100,
  },
  {
    sku: '9102',
    sectionId: men.id,
    title: 'Парфуми №9102 (аромат схожий на Lambda Wood) Чоловічі 100 мл',
    isTop: false,
    price: 1100,
  },
  {
    sku: '9103',
    sectionId: men.id,
    title: 'Парфуми №9103 (аромат схожий на Mu Citrus) Чоловічі 100 мл',
    isTop: false,
    price: 1100,
  },
  {
    sku: '9104',
    sectionId: men.id,
    title: 'Парфуми №9104 (аромат схожий на Nu Leather) Чоловічі 100 мл',
    isTop: false,
    price: 1100,
  },
  {
    sku: '9105',
    sectionId: men.id,
    title: 'Парфуми №9105 (аромат схожий на Xi Vetiver) Чоловічі 100 мл',
    isTop: false,
    price: 1100,
  },
  {
    sku: '9201',
    sectionId: unisex.id,
    title: 'Парфуми №9201 (аромат схожий на Epsilon Musk) Унісекс 100 мл',
    isTop: false,
    price: 173,
  },
  {
    sku: '09202',
    sectionId: mini.id,
    title: 'Пробник №09202 (аромат схожий на Zeta Iris) Чоловічий 5 мл',
    isTop: false,
    price: 75,
  },
  {
    sku: '09301',
    sectionId: mini.id,
    title: 'Пробник №09301 (аромат схожий на Iota Citrus) Чоловічий 5 мл',
    isTop: false,
    price: 20,
  },
  {
    sku: '009302',
    sectionId: mini.id,
    title: 'Пробник №009302 (аромат схожий на Omicron Cedar) Чоловічий 10 мл',
    isTop: false,
    price: 30,
  },
  {
    sku: '9203',
    sectionId: unisex.id,
    title: 'Парфуми №9203 (аромат схожий на Eta Vetiver) Унісекс 100 мл',
    isTop: false,
    price: 173,
  },
  {
    sku: '009301',
    sectionId: mini10.id,
    title: 'Пробник №009301 (аромат схожий на Theta Ten) Унісекс 10 мл',
    isTop: false,
    price: 47,
  },
]

const productIds = new Map<string, number>()

for (const seedProduct of seedProducts) {
  const [product] = await db
    .insert(products)
    .values({
      sku: seedProduct.sku,
      sectionId: seedProduct.sectionId,
      title: seedProduct.title,
      brandId: brand.id,
      descriptionHtml: '<p>E2E</p>',
      isTop: seedProduct.isTop,
    })
    .returning({ id: products.id })
  if (!product) {
    throw new Error('seed insert did not return a row')
  }
  productIds.set(seedProduct.sku, product.id)
  for (const variant of ['original', '360']) {
    const file = join(imagesDir, variant, 'e2e', `${seedProduct.sku}.webp`)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, TINY_WEBP)
  }
  await db.insert(images).values({
    productId: product.id,
    siteId: null,
    path: `e2e/${seedProduct.sku}.webp`,
    width: 1254,
    height: 1254,
  })
  await db.insert(siteProducts).values(
    SITES.map(row => ({
      siteId: siteIds.get(row.slug)!,
      productId: product.id,
      price: seedProduct.price + row.priceOffset,
    }))
  )
}

const luxSiteId = siteIds.get('lux-parfum')
const saleEtaId = productIds.get('9203')
const saleEpsilonId = productIds.get('9201')
if (luxSiteId === undefined || saleEtaId === undefined || saleEpsilonId === undefined) {
  throw new Error('lux-parfum or its super sale seed products are missing')
}
const timerRow = await db
  .update(siteSettings)
  .set({ value: 3 })
  .where(and(eq(siteSettings.key, 'sale.timerMinutes'), eq(siteSettings.siteId, luxSiteId)))
  .returning({ id: siteSettings.id })
if (timerRow.length === 0) {
  await db.insert(siteSettings).values({ key: 'sale.timerMinutes', siteId: luxSiteId, value: 3 })
}
await db.insert(superSaleProducts).values([
  { siteId: luxSiteId, productId: saleEtaId, salePrice: 151 },
  { siteId: luxSiteId, productId: saleEpsilonId, salePrice: 201 },
])

const hitOrder = ['144', '54']
for (const [position, sku] of hitOrder.entries()) {
  const productId = productIds.get(sku)
  if (productId === undefined) {
    throw new Error(`seed product ${sku} is missing`)
  }
  await db.insert(hitPositions).values({ productId, position })
}

await db.$client.end()
