import { randomInt, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import { eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, expect, test } from 'vitest'
import type { AdminCard, AdminCardUpdate } from '@limans/contracts/admin-product-card'

const PORT = 3197
const PASSWORD = 'secret-pass-1'
const KNOWN = `PC1-${randomUUID().slice(0, 8)}`

let server: Server
// Only grows, with SKUs unique to a test, so no test sees the entry of another
const listed = new Set<string>([KNOWN])

beforeAll(async () => {
  process.env.OPENCART_STOCK_URL = `http://127.0.0.1:${PORT}/stock`
  server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(
      JSON.stringify({
        date: 'd',
        products: [...listed].map(model => ({ model, quantity: 5, available: true })),
      })
    )
  })
  await new Promise<void>(resolve => server.listen(PORT, resolve))
})

afterAll(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()))
  const { db } = await import('../src/db/client.ts')
  await db.$client.end()
})

async function signIn(isOwner = false) {
  const { createAccount } = await import('../src/admin/accounts.ts')
  const { app } = await import('../src/app.ts')
  const login = `u${randomUUID().slice(0, 8)}`
  const created = await createAccount({ login, name: 'Влад', password: PASSWORD, isOwner })
  if (!created.ok) {
    throw new Error(`createAccount failed: ${JSON.stringify(created.problems)}`)
  }
  const res = await app.request('/admin/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Client-IP': `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`,
    },
    body: JSON.stringify({ login, password: PASSWORD }),
  })
  expect(res.status).toBe(200)
  const line = res.headers.getSetCookie().find(part => part.startsWith('admin_session='))
  return line!.split(';')[0]!
}

async function ask(query: string) {
  const { app } = await import('../src/app.ts')
  const res = await app.request(`/admin/opencart${query}`, { headers: { Cookie: await signIn() } })
  return { status: res.status, body: (await res.json()) as unknown }
}

test('PC-17 a SKU present in the feed is known true', async () => {
  const { status, body } = await ask(`?sku=${encodeURIComponent(KNOWN)}`)

  expect(status).toBe(200)
  expect(body).toEqual({ known: true })
})

test('PC-17 a SKU absent from a reachable feed is known false', async () => {
  const { status, body } = await ask(`?sku=PC404-${randomUUID().slice(0, 8)}`)

  expect(status).toBe(200)
  expect(body).toEqual({ known: false })
})

test.each([
  { name: 'no sku', query: '' },
  { name: 'an empty sku', query: '?sku=' },
])('PC-17 $name is 400 invalid_request', async ({ query }) => {
  const { status, body } = await ask(query)

  expect(status).toBe(400)
  expect(body).toEqual({ error: 'invalid_request' })
})

async function makeWorld() {
  const { db } = await import('../src/db/client.ts')
  const { brands, sections, sites } = await import('../src/db/schema.ts')
  const u = randomUUID().slice(0, 8)
  const section = { slug: `sec-${u}`, title: 'Розділ А' }
  const brand = `Chanel ${u}`
  const siteSlug = `s-one-${u}`
  const [sectionRow] = await db.insert(sections).values(section).returning({ id: sections.id })
  const [brandRow] = await db.insert(brands).values({ title: brand }).returning({ id: brands.id })
  await db.insert(sites).values({ slug: siteSlug, title: siteSlug })
  return { u, section: section.slug, sectionId: sectionRow!.id, brand, brandId: brandRow!.id, siteSlug }
}

type World = Awaited<ReturnType<typeof makeWorld>>

function skuOf(world: World, name: string) {
  return `${name}-${world.u}`
}

// a row on every site of the table, as the invariant has it
async function insertProduct(
  world: World,
  sku: string,
  price = 166,
  extra: { title?: string; isActive?: boolean } = {}
) {
  const { db } = await import('../src/db/client.ts')
  const { products, siteProducts, sites } = await import('../src/db/schema.ts')
  const [row] = await db
    .insert(products)
    .values({
      sku,
      sectionId: world.sectionId,
      title: extra.title ?? 'Парфуми №1',
      brandId: world.brandId,
      descriptionHtml: '<p>A</p>',
      isActive: extra.isActive ?? true,
    })
    .returning({ id: products.id })
  for (const site of await db.select({ id: sites.id }).from(sites)) {
    await db.insert(siteProducts).values({ siteId: site.id, productId: row!.id, price })
  }
}

// the body carries every site of the table, read right before the request; the site of the test gets the given price
async function bodyOf(world: World, sku: string, price = 166): Promise<AdminCardUpdate> {
  const { db } = await import('../src/db/client.ts')
  const { sites } = await import('../src/db/schema.ts')
  const slugs = await db.select({ slug: sites.slug }).from(sites).orderBy(sites.id)
  return {
    sku,
    title: 'Парфуми №1',
    section: world.section,
    brand: world.brand,
    aromaGroups: [],
    descriptionHtml: '<p>A</p>',
    isTop: false,
    sites: slugs.map(({ slug }) => ({ site: slug, price: slug === world.siteSlug ? price : 166 })),
  }
}

function priceOf(card: AdminCard, world: World) {
  return card.sites.find(s => s.site === world.siteSlug)!.price
}

async function send(method: 'POST' | 'PATCH', path: string, cookie: string, body: AdminCardUpdate) {
  const { app } = await import('../src/app.ts')
  const res = await app.request(path, {
    method,
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { status: res.status, body: (await res.json()) as { product?: AdminCard; error?: string } }
}

function create(cookie: string, body: AdminCardUpdate) {
  return send('POST', '/admin/products', cookie, body)
}

function change(cookie: string, current: string, body: AdminCardUpdate) {
  return send('PATCH', `/admin/products/${encodeURIComponent(current)}`, cookie, body)
}

async function stored(sku: string) {
  const { db } = await import('../src/db/client.ts')
  const { products } = await import('../src/db/schema.ts')
  return db.select().from(products).where(eq(products.sku, sku))
}

// the price of the site of the test, read from the base
async function storedPrices(world: World, sku: string) {
  const { db } = await import('../src/db/client.ts')
  const { products, siteProducts, sites } = await import('../src/db/schema.ts')
  return db
    .select({ isActive: products.isActive, price: siteProducts.price })
    .from(siteProducts)
    .innerJoin(products, eq(products.id, siteProducts.productId))
    .innerJoin(sites, eq(sites.id, siteProducts.siteId))
    .where(sql`${products.sku} = ${sku} and ${sites.slug} = ${world.siteSlug}`)
}

async function journalCount(sku: string) {
  const { db } = await import('../src/db/client.ts')
  const { adminJournal } = await import('../src/db/schema.ts')
  const rows = await db
    .select()
    .from(adminJournal)
    .where(sql`${adminJournal.products} @> ${JSON.stringify([{ sku }])}::jsonb`)
  return rows.length
}

test('PC-22 a POST with a SKU a reachable feed lacks is 409 not_in_opencart, no product and no journal entry', async () => {
  const world = await makeWorld()
  const sku = skuOf(world, 'PC404')

  const res = await create(await signIn(true), await bodyOf(world, sku))

  expect(res.status).toBe(409)
  expect(res.body).toEqual({ error: 'not_in_opencart' })
  expect(await stored(sku)).toEqual([])
  expect(await journalCount(sku)).toBe(0)
})

test('PC-22 a POST with a SKU the feed lists creates the product', async () => {
  const world = await makeWorld()
  const sku = skuOf(world, 'PCOK')
  listed.add(sku)

  const res = await create(await signIn(false), await bodyOf(world, sku))

  expect(res.status).toBe(201)
  expect(res.body.product!.sku).toBe(sku)
  expect(await stored(sku)).toHaveLength(1)
})

test('PC-22 a PATCH that changes the SKU to one the feed lacks is 409 and leaves the SKU and the price as they were', async () => {
  const world = await makeWorld()
  const sku = skuOf(world, 'PC1')
  listed.add(sku)
  await insertProduct(world, sku, 166)

  const res = await change(await signIn(false), sku, await bodyOf(world, skuOf(world, 'PC404'), 170))

  expect(res.status).toBe(409)
  expect(res.body).toEqual({ error: 'not_in_opencart' })
  expect(await stored(skuOf(world, 'PC404'))).toEqual([])
  expect((await storedPrices(world, sku)).map(row => row.price)).toEqual([166])
  expect(await journalCount(sku)).toBe(0)
})

test('PC-22 a PATCH that keeps the SKU does not ask the feed, so a product the feed lacks is saved', async () => {
  const world = await makeWorld()
  const sku = skuOf(world, 'PC2')
  await insertProduct(world, sku, 166)

  const res = await change(await signIn(false), sku, await bodyOf(world, sku, 170))

  expect(res.status).toBe(200)
  expect(priceOf(res.body.product!, world)).toBe(170)
})

test('PC-22 a PATCH whose SKU differs from the saved one only by spaces keeps the product and is not asked of the feed', async () => {
  const world = await makeWorld()
  const sku = skuOf(world, 'PC2')
  await insertProduct(world, sku, 166)

  const res = await change(await signIn(false), sku, await bodyOf(world, ` ${sku} `, 170))

  expect(res.status).toBe(200)
  expect(res.body.product!.sku).toBe(sku)
  expect(priceOf(res.body.product!, world)).toBe(170)
})

test('PC-22 a SKU of another live product is sku_taken, and that check comes before the feed', async () => {
  const world = await makeWorld()
  const mine = skuOf(world, 'PC2')
  const taken = skuOf(world, 'PC1')
  listed.add(mine)
  await insertProduct(world, mine)
  await insertProduct(world, taken)

  const res = await change(await signIn(false), mine, await bodyOf(world, taken))

  expect(res.status).toBe(409)
  expect(res.body).toMatchObject({ error: 'sku_taken' })
})

test('PC-22 a PATCH that changes the SKU to one the feed lists is saved under the new SKU', async () => {
  const world = await makeWorld()
  const sku = skuOf(world, 'PC1')
  const renamed = skuOf(world, 'PC1-new')
  listed.add(renamed)
  await insertProduct(world, sku)

  const res = await change(await signIn(false), sku, await bodyOf(world, renamed))

  expect(res.status).toBe(200)
  expect(res.body.product!.sku).toBe(renamed)
})

test('PC-22 a POST with the SKU of a deleted product the feed lacks is 409 not_in_opencart and the deleted row stays as it was', async () => {
  const world = await makeWorld()
  const sku = skuOf(world, 'PC3')
  await insertProduct(world, sku, 166, { isActive: false })

  const res = await create(await signIn(false), await bodyOf(world, sku, 190))

  expect(res.status).toBe(409)
  expect(res.body).toEqual({ error: 'not_in_opencart' })
  expect((await stored(sku)).map(row => row.isActive)).toEqual([false])
  expect(await storedPrices(world, sku)).toEqual([{ isActive: false, price: 166 }])
})

test('PC-22 a POST with the SKU of a live product the feed lacks is sku_taken with its title, not not_in_opencart', async () => {
  const world = await makeWorld()
  const sku = skuOf(world, 'PC2')
  await insertProduct(world, sku, 166, { title: sku })

  const res = await create(await signIn(false), await bodyOf(world, sku))

  expect(res.status).toBe(409)
  expect(res.body).toEqual({ error: 'sku_taken', title: sku })
})
