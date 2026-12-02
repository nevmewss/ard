import { randomInt, randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { afterAll, expect, test, vi } from 'vitest'
import type { AdminCard, AdminCardUpdate } from '@limans/contracts/admin-product-card'
import { createAccount } from '../src/admin/accounts.ts'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { adminJournal, aromaGroups, brands, products, sections, siteProducts, sites } from '../src/db/schema.ts'

// no feed answers on the closed port, so a SKU is never refused as missing from OpenCart (PC-22)
vi.hoisted(() => {
  process.env.OPENCART_STOCK_URL = 'http://127.0.0.1:9/stock'
})

const PASSWORD = 'secret-pass-1'

afterAll(async () => {
  await db.$client.end()
})

function uid() {
  return randomUUID().slice(0, 8)
}

async function signInAs(isOwner: boolean) {
  const login = `u${uid()}`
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
  if (!line) {
    throw new Error('no admin_session cookie in response')
  }
  return { login, token: line.split(';')[0]!.slice('admin_session='.length) }
}

function call(method: string, path: string, token: string, body?: unknown) {
  const headers: Record<string, string> = { Cookie: `admin_session=${token}` }
  let payload: string | undefined
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  return app.request(path, { method, headers, body: payload })
}

function firstId(rows: { id: number }[]) {
  const [row] = rows
  if (!row) {
    throw new Error('insert did not return a row')
  }
  return row.id
}

type Response = { product: AdminCard }
type SiteBody = AdminCardUpdate['sites'][number]

// s-two is created before s-one; both are at their own price when the test does not say otherwise
async function makeWorld() {
  const u = uid()
  const sTwo = { slug: `s-two-${u}`, id: 0 }
  const sOne = { slug: `s-one-${u}`, id: 0 }
  sTwo.id = firstId(await db.insert(sites).values({ slug: sTwo.slug, title: sTwo.slug }).returning())
  sOne.id = firstId(await db.insert(sites).values({ slug: sOne.slug, title: sOne.slug }).returning())
  // a site the body of the example does not name, so "the others" is never empty
  await db.insert(sites).values({ slug: `s-three-${u}`, title: 'three' })
  const secA = { slug: `sec-a-${u}`, title: 'Розділ А' }
  const secAId = firstId(await db.insert(sections).values(secA).returning())
  const chanel = `Chanel ${u}`
  const chanelId = firstId(await db.insert(brands).values({ title: chanel }).returning())
  const gOne = `g-one-${u}`
  await db.insert(aromaGroups).values({ title: gOne })
  return { u, sOne, sTwo, secA, secAId, chanel, chanelId, gOne }
}

type World = Awaited<ReturnType<typeof makeWorld>>

// every site of the table, read right before the request: the sites of the test with their values, the others at 100
async function allSites(w: World, own: Record<string, { price: number }>): Promise<SiteBody[]> {
  const slugs = await db.select({ slug: sites.slug }).from(sites).orderBy(sites.id)
  return slugs.map(({ slug }) => ({ site: slug, ...(own[slug] ?? { price: 100 }) }))
}

function ownValues(w: World) {
  return {
    [w.sOne.slug]: { price: 170 },
    [w.sTwo.slug]: { price: 175 },
  }
}

async function bodyOf(w: World, sku: string, over: Partial<AdminCardUpdate> = {}): Promise<AdminCardUpdate> {
  return {
    sku,
    title: 'Парфуми №1',
    section: w.secA.slug,
    brand: w.chanel,
    aromaGroups: [w.gOne],
    descriptionHtml: '<p>A</p>',
    isTop: false,
    sites: await allSites(w, ownValues(w)),
    ...over,
  }
}

function post(token: string, body: unknown) {
  return call('POST', '/admin/products', token, body)
}

async function rowsOf(sku: string) {
  return db.select().from(products).where(eq(products.sku, sku))
}

async function journalOf(sku: string) {
  return db
    .select()
    .from(adminJournal)
    .where(sql`${adminJournal.products} @> ${JSON.stringify([{ sku }])}::jsonb`)
    .orderBy(adminJournal.id)
}

async function siteRows(productId: number) {
  return db.select().from(siteProducts).where(eq(siteProducts.productId, productId))
}

async function cardOf(token: string, sku: string) {
  const res = await call('GET', `/admin/products/${encodeURIComponent(sku)}`, token)
  expect(res.status).toBe(200)
  return ((await res.json()) as Response).product
}

// PC-26

test('PC-26 a manager creates a product with a row on every site of the table, own values for the sites of the test, 100 for the others', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)
  const sku = `PC9-${w.u}`
  const body = await bodyOf(w, sku)

  const res = await post(manager.token, body)

  expect(res.status).toBe(201)
  const { product } = (await res.json()) as Response
  expect(product.sku).toBe(sku)
  expect(product.sites.find(s => s.site === w.sOne.slug)).toMatchObject({ price: 170 })
  expect(product.sites.find(s => s.site === w.sTwo.slug)).toMatchObject({ price: 175 })
  const [created] = await rowsOf(sku)
  const rows = await siteRows(created!.id)
  const tableCount = (await db.select().from(sites)).length
  expect(rows).toHaveLength(tableCount)
  expect(product.sites).toHaveLength(tableCount)
  const others = product.sites.filter(s => s.site !== w.sOne.slug && s.site !== w.sTwo.slug)
  expect(others.length).toBeGreaterThan(0)
  for (const other of others) {
    expect(other).toMatchObject({ price: 100 })
  }
  expect(await cardOf(manager.token, sku)).toEqual(product)
  const entries = await journalOf(sku)
  expect(entries).toHaveLength(1)
  expect(entries[0]).toMatchObject({ action: `Добавил товар ${sku} - Парфуми №1`, login: manager.login })
  expect(entries[0]!.products).toEqual([{ sku, title: 'Парфуми №1', changes: [] }])
})

test('PC-26 a price of 0 on a site is 400 prices and no product is created', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)
  const sku = `N${w.u}`
  const body = await bodyOf(w, sku)

  const res = await post(manager.token, {
    ...body,
    sites: body.sites.map(s => (s.site === w.sOne.slug ? { ...s, price: 0 } : s)),
  })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_card', field: 'prices' })
  expect(await rowsOf(sku)).toEqual([])
  expect(await journalOf(sku)).toEqual([])
})

test('PC-26 a new brand is created and the journal action names it', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)
  const sku = `N${w.u}`
  const brand = `Нова Марка ${w.u}`

  const res = await post(manager.token, await bodyOf(w, sku, { brand }))

  expect(res.status).toBe(201)
  expect(await db.select().from(brands).where(eq(brands.title, brand))).toHaveLength(1)
  const entries = await journalOf(sku)
  expect(entries).toHaveLength(1)
  expect(entries[0]!.action).toBe(`Добавил товар ${sku} - Парфуми №1, новый бренд ${brand}`)
})

test('PC-26 a manager with an unknown aroma group gets 400 aromaGroups, no product and no group', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)
  const sku = `N${w.u}`
  const group = `Нова група ${w.u}`

  const res = await post(manager.token, await bodyOf(w, sku, { aromaGroups: [w.gOne, group] }))

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_card', field: 'aromaGroups' })
  expect(await rowsOf(sku)).toEqual([])
  expect(await db.select().from(aromaGroups).where(eq(aromaGroups.title, group))).toEqual([])
})

test('PC-26 a SKU of spaces is 400 sku and no product is created', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)
  const title = `Нове ${w.u}`

  const res = await post(manager.token, await bodyOf(w, '   ', { title }))

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_card', field: 'sku' })
  expect(await db.select().from(products).where(eq(products.title, title))).toEqual([])
})

test('PC-26 the description is cleaned before it is saved', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)
  const sku = `N${w.u}`

  const res = await post(manager.token, await bodyOf(w, sku, { descriptionHtml: '<p>A<script>x</script></p>' }))

  expect(res.status).toBe(201)
  expect((await cardOf(manager.token, sku)).descriptionHtml).toBe('<p>A</p>')
})

test('PC-26 a SKU of a deleted product can be reused and PATCH then changes only the new product', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)
  const sku = `PC3-${w.u}`
  const deletedId = firstId(
    await db
      .insert(products)
      .values({
        sku,
        sectionId: w.secAId,
        title: 'Старий',
        brandId: w.chanelId,
        descriptionHtml: '<p>x</p>',
        isActive: false,
      })
      .returning()
  )
  await db.insert(siteProducts).values({ siteId: w.sOne.id, productId: deletedId, price: 150 })

  const created = await post(manager.token, await bodyOf(w, sku, { title: 'Новий' }))

  expect(created.status).toBe(201)
  expect((await cardOf(manager.token, sku)).title).toBe('Новий')
  const body = await bodyOf(w, sku, { title: 'Новий' })
  const saved = await call('PATCH', `/admin/products/${encodeURIComponent(sku)}`, manager.token, {
    ...body,
    sites: body.sites.map(s => (s.site === w.sOne.slug ? { ...s, price: 180 } : s)),
  })
  expect(saved.status).toBe(200)
  const live = (await rowsOf(sku)).find(r => r.isActive)!
  const [liveOne] = (await siteRows(live.id)).filter(r => r.siteId === w.sOne.id)
  expect(liveOne!.price).toBe(180)
  const [oldOne] = await siteRows(deletedId)
  expect(oldOne!.price).toBe(150)
})

// PC-29

test.each([
  {
    name: 'every site of the table except s-two',
    sites: async (w: World) => (await allSites(w, ownValues(w))).filter(s => s.site !== w.sTwo.slug),
  },
  {
    name: 'only s-one and s-two while the table holds other sites',
    sites: async (w: World) =>
      (await allSites(w, ownValues(w))).filter(s => s.site === w.sOne.slug || s.site === w.sTwo.slug),
  },
  {
    name: 'every site of the table and a slug that is not there',
    sites: async (w: World) => [...(await allSites(w, ownValues(w))), { site: `no-site-${w.u}`, price: 100 }],
  },
  {
    name: 'every site of the table with an unknown slug instead of s-two',
    sites: async (w: World) => [
      ...(await allSites(w, ownValues(w))).filter(s => s.site !== w.sTwo.slug),
      { site: `no-site-${w.u}`, price: 100 },
    ],
  },
  {
    name: 'every site of the table except s-two and s-one twice in its place',
    sites: async (w: World) => [
      ...(await allSites(w, ownValues(w))).filter(s => s.site !== w.sTwo.slug),
      { site: w.sOne.slug, price: 170 },
    ],
  },
  {
    name: 'every site of the table and s-one twice',
    sites: async (w: World) => [...(await allSites(w, ownValues(w))), { site: w.sOne.slug, price: 170 }],
  },
])('PC-29 a POST with $name is 400 invalid_card sites and no product, no rows and no journal entry', async row => {
  const w = await makeWorld()
  const manager = await signInAs(false)
  const sku = `N${w.u}`
  const rowsBefore = (await db.select().from(siteProducts)).length

  const res = await post(manager.token, await bodyOf(w, sku, { sites: await row.sites(w) }))

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_card', field: 'sites' })
  expect(await rowsOf(sku)).toEqual([])
  expect((await db.select().from(siteProducts)).length).toBe(rowsBefore)
  expect(await journalOf(sku)).toEqual([])
})

// PC-20

test('PC-20 a POST with a photo path string is invalid_card photo, on the common side and on a site, and creates nothing', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)
  const skuCommon = `N${w.u}`
  const skuSite = `M${w.u}`
  const body = await bodyOf(w, skuSite)

  const common = await post(manager.token, await bodyOf(w, skuCommon, { photo: 'PC9-1-aaaaaaaaaaaa.webp' }))
  const site = await post(manager.token, {
    ...body,
    sites: body.sites.map(s =>
      s.site === w.sOne.slug ? { ...s, photo: `${w.sOne.slug}/PC9-1-aaaaaaaaaaaa.webp` } : s
    ),
  })

  for (const res of [common, site]) {
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'invalid_card', field: 'photo' })
  }
  expect(await rowsOf(skuCommon)).toEqual([])
  expect(await rowsOf(skuSite)).toEqual([])
})

test('PC-20 a POST with photo null on the common side and on a site creates the product with no photos', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)
  const sku = `N${w.u}`
  const body = await bodyOf(w, sku, { photo: null })

  const res = await post(manager.token, {
    ...body,
    sites: body.sites.map(s => (s.site === w.sOne.slug ? { ...s, photo: null } : s)),
  })

  expect(res.status).toBe(201)
  const { product } = (await res.json()) as Response
  expect(product.photo).toBeNull()
  expect(product.sites.find(s => s.site === w.sOne.slug)!.photo).toBeNull()
})

// GEL-4, GEL-5

test('GEL-4 a product with a gel SKU lands in the gel section of its volume with a gel title, whatever was typed', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)
  const number = randomInt(100000, 999999)
  const big = await post(manager.token, await bodyOf(w, `G${number}`, { title: 'Парфуми Lost Cherry Унісекс 100 мл' }))
  const small = await post(manager.token, await bodyOf(w, `G0${number}`, { title: 'Lost Cherry Унісекс' }))

  expect(big.status).toBe(201)
  expect(small.status).toBe(201)
  expect(((await big.json()) as Response).product).toMatchObject({
    section: 'gel250',
    title: 'Шампунь, Гель для душу 2в1 Lost Cherry Унісекс 250 мл',
  })
  expect(((await small.json()) as Response).product).toMatchObject({
    section: 'gel30',
    title: 'Шампунь, Гель для душу 2в1 Lost Cherry Унісекс 30 мл',
  })
})
