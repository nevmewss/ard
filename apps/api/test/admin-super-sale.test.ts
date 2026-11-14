import { randomInt, randomUUID } from 'node:crypto'
import { and, asc, eq } from 'drizzle-orm'
import { afterAll, expect, test } from 'vitest'
import { createAccount } from '../src/admin/accounts.ts'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import {
  adminJournal,
  brands,
  products,
  sections,
  siteProducts,
  siteSettings,
  sites,
  superSaleProducts,
} from '../src/db/schema.ts'

const PASSWORD = 'secret-pass-1'
const ACTION = 'Поменял список супер скидки'
const FIELD = 'цена супер скидки'

type Row = { sku: string; title: string; price: number; salePrice: number; active: boolean }
type Problem = { sku: string; problem: string }

afterAll(async () => {
  await db.$client.end()
})

function uid() {
  return randomUUID().slice(0, 8)
}

function uniqueIp() {
  return `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`
}

function firstId(rows: { id: number }[]) {
  const [row] = rows
  if (!row) {
    throw new Error('insert did not return a row')
  }
  return row.id
}

async function makeActor(isOwner = true) {
  const login = `u${uid()}`
  const result = await createAccount({ login, name: 'Влад', password: PASSWORD, isOwner })
  if (!result.ok) {
    throw new Error(`createAccount failed: ${JSON.stringify(result.problems)}`)
  }
  const res = await app.request('/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client-IP': uniqueIp() },
    body: JSON.stringify({ login, password: PASSWORD }),
  })
  expect(res.status).toBe(200)
  const line = res.headers.getSetCookie().find(part => part.startsWith('admin_session='))
  if (!line) {
    throw new Error('no admin_session cookie in response')
  }
  return { login, token: line.split(';')[0]!.slice('admin_session='.length) }
}

function headersOf(token: string | undefined, extra: Record<string, string> = {}) {
  const headers: Record<string, string> = { ...extra }
  if (token !== undefined) {
    headers.Cookie = `admin_session=${token}`
  }
  return headers
}

async function getList(token: string | undefined, query: string, extra: Record<string, string> = {}) {
  const res = await app.request(`/admin/super-sale${query}`, { method: 'GET', headers: headersOf(token, extra) })
  return { status: res.status, body: (await res.json().catch(() => null)) as unknown }
}

async function putRaw(token: string | undefined, raw: string) {
  const res = await app.request('/admin/super-sale', {
    method: 'PUT',
    headers: headersOf(token, { 'Content-Type': 'application/json' }),
    body: raw,
  })
  return { status: res.status, body: (await res.json().catch(() => null)) as unknown }
}

function putList(token: string | undefined, site: string, changes: unknown) {
  return putRaw(token, JSON.stringify({ site, changes }))
}

async function rowsOf(token: string, slug: string) {
  const { status, body } = await getList(token, `?site=${slug}`)
  expect(status).toBe(200)
  return (body as { products: Row[] }).products
}

async function insertBrand() {
  const rows = await db
    .insert(brands)
    .values({ title: `Brand ${uid()}` })
    .returning({ id: brands.id })
  return firstId(rows)
}

async function insertProduct(sectionId: number, sku: string, title: string, isActive = true) {
  const rows = await db
    .insert(products)
    .values({ sku, sectionId, title, brandId: await insertBrand(), descriptionHtml: '', isActive })
    .returning({ id: products.id })
  return firstId(rows)
}

async function showOn(siteId: number, productId: number, price: number) {
  await db.insert(siteProducts).values({ siteId, productId, price })
}

async function setup() {
  const prefix = `su-${uid()}`
  const sectionId = firstId(
    await db
      .insert(sections)
      .values({ slug: `${prefix}-section`, title: `${prefix} section` })
      .returning({ id: sections.id })
  )
  const slugs = { L: `${prefix}-l`, L2: `${prefix}-l2`, N: `${prefix}-n` }
  const siteIds = { L: 0, L2: 0, N: 0 }
  for (const key of ['L', 'L2', 'N'] as const) {
    siteIds[key] = firstId(
      await db.insert(sites).values({ slug: slugs[key], title: slugs[key] }).returning({ id: sites.id })
    )
    if (key !== 'N') {
      await db.insert(siteSettings).values({ key: 'sale.timerMinutes', siteId: siteIds[key], value: 5 })
    }
  }
  const skus = {
    A: `${prefix}-a`,
    B: `${prefix}-b`,
    C: `${prefix}-c`,
    D: `${prefix}-d`,
    ZZ: `${prefix}-zz`,
  }
  const ids = {
    A: await insertProduct(sectionId, skus.A, 'Парфуми A'),
    B: await insertProduct(sectionId, skus.B, 'Парфуми B'),
    C: await insertProduct(sectionId, skus.C, 'Парфуми C'),
    D: await insertProduct(sectionId, skus.D, 'Парфуми D', false),
  }
  await showOn(siteIds.L, ids.A, 159)
  await showOn(siteIds.L2, ids.A, 120)
  await showOn(siteIds.N, ids.A, 159)
  await showOn(siteIds.L, ids.B, 149)
  await showOn(siteIds.L, ids.C, 173)
  await showOn(siteIds.L, ids.D, 150)
  return { prefix, slugs, siteIds, skus, ids }
}

type Fixture = Awaited<ReturnType<typeof setup>>

async function listRow(f: Fixture, site: 'L' | 'L2' | 'N', product: 'A' | 'B' | 'C' | 'D', salePrice: number) {
  await db.insert(superSaleProducts).values({ siteId: f.siteIds[site], productId: f.ids[product], salePrice })
}

async function tableRows(f: Fixture, site: 'L' | 'L2' | 'N') {
  const rows = await db
    .select({ productId: superSaleProducts.productId, salePrice: superSaleProducts.salePrice })
    .from(superSaleProducts)
    .where(eq(superSaleProducts.siteId, f.siteIds[site]))
    .orderBy(asc(superSaleProducts.id))
  return rows
}

async function salePriceInTable(f: Fixture, site: 'L' | 'L2' | 'N', product: 'A' | 'B' | 'C' | 'D') {
  const rows = await db
    .select({ salePrice: superSaleProducts.salePrice })
    .from(superSaleProducts)
    .where(and(eq(superSaleProducts.siteId, f.siteIds[site]), eq(superSaleProducts.productId, f.ids[product])))
  return rows.map(row => row.salePrice)
}

async function journalOf(login: string) {
  return db
    .select({
      action: adminJournal.action,
      scope: adminJournal.scope,
      siteId: adminJournal.siteId,
      products: adminJournal.products,
    })
    .from(adminJournal)
    .where(and(eq(adminJournal.login, login), eq(adminJournal.action, ACTION)))
    .orderBy(asc(adminJournal.id))
}

// SU-1

test('SU-1 both routes without a session are 401 unauthorized and the list stays', async () => {
  const f = await setup()
  await listRow(f, 'L', 'A', 113)

  const read = await getList(undefined, `?site=${f.slugs.L}`)
  const write = await putList(undefined, f.slugs.L, [{ sku: f.skus.A, salePrice: 119 }])

  expect(read).toEqual({ status: 401, body: { error: 'unauthorized' } })
  expect(write).toEqual({ status: 401, body: { error: 'unauthorized' } })
  expect(await tableRows(f, 'L')).toEqual([{ productId: f.ids.A, salePrice: 113 }])
})

test('SU-1 a manager reads and saves the list', async () => {
  const f = await setup()
  await listRow(f, 'L', 'A', 113)
  const mgr = await makeActor(false)

  const read = await getList(mgr.token, `?site=${f.slugs.L}`)
  const write = await putList(mgr.token, f.slugs.L, [{ sku: f.skus.A, salePrice: 119 }])

  expect(read.status).toBe(200)
  expect(write.status).toBe(200)
  expect(await salePriceInTable(f, 'L', 'A')).toEqual([119])
})

test('SU-1 a request with X-Site is 404', async () => {
  const f = await setup()
  const own = await makeActor()

  const { status } = await getList(own.token, `?site=${f.slugs.L}`, { 'X-Site': f.slugs.L })

  expect(status).toBe(404)
})

// SU-2

test('SU-2 a site without sale.timerMinutes answers GET with 404 no_super_sale', async () => {
  const f = await setup()
  const own = await makeActor()

  const { status, body } = await getList(own.token, `?site=${f.slugs.N}`)

  expect(status).toBe(404)
  expect(body).toEqual({ error: 'no_super_sale' })
})

test('SU-2 a site without sale.timerMinutes answers PUT with 404 and writes neither the table nor the journal', async () => {
  const f = await setup()
  const own = await makeActor()

  const { status, body } = await putList(own.token, f.slugs.N, [{ sku: f.skus.A, salePrice: 113 }])

  expect(status).toBe(404)
  expect(body).toEqual({ error: 'no_super_sale' })
  expect(await tableRows(f, 'N')).toEqual([])
  expect(await journalOf(own.login)).toEqual([])
})

// SU-3

test('SU-3 a row of a deleted product is not returned although its list row stays', async () => {
  const f = await setup()
  await listRow(f, 'L', 'A', 113)
  await listRow(f, 'L', 'B', 118)
  await db.update(products).set({ isActive: false }).where(eq(products.id, f.ids.A))
  const own = await makeActor()

  const rows = await rowsOf(own.token, f.slugs.L)

  expect(rows.map(row => row.sku)).toEqual([f.skus.B])
})

test('SU-3 rows come in the order of adding, and replacing a price does not move the row', async () => {
  const f = await setup()
  const own = await makeActor()

  await putList(own.token, f.slugs.L, [
    { sku: f.skus.B, salePrice: 118 },
    { sku: f.skus.A, salePrice: 113 },
  ])
  const first = await rowsOf(own.token, f.slugs.L)
  await putList(own.token, f.slugs.L, [{ sku: f.skus.B, salePrice: 120 }])
  const second = await rowsOf(own.token, f.slugs.L)

  expect(first.map(row => [row.sku, row.salePrice])).toEqual([
    [f.skus.B, 118],
    [f.skus.A, 113],
  ])
  expect(second.map(row => [row.sku, row.salePrice])).toEqual([
    [f.skus.B, 120],
    [f.skus.A, 113],
  ])
})

// SU-4

test('SU-4 a new product is added with both prices, its title and active true', async () => {
  const f = await setup()
  const own = await makeActor()

  const { status, body } = await putList(own.token, f.slugs.L, [{ sku: f.skus.A, salePrice: 113 }])

  expect(status).toBe(200)
  expect(body).toEqual({
    products: [{ sku: f.skus.A, title: 'Парфуми A', price: 159, salePrice: 113, active: true }],
  })
  expect(await tableRows(f, 'L')).toEqual([{ productId: f.ids.A, salePrice: 113 }])
})

test('SU-4 a product already in the list gets the new price and stays one row', async () => {
  const f = await setup()
  await listRow(f, 'L', 'A', 113)
  const own = await makeActor()

  const { status, body } = await putList(own.token, f.slugs.L, [{ sku: f.skus.A, salePrice: 119 }])

  expect(status).toBe(200)
  expect((body as { products: Row[] }).products).toEqual([
    { sku: f.skus.A, title: 'Парфуми A', price: 159, salePrice: 119, active: true },
  ])
  expect(await tableRows(f, 'L')).toEqual([{ productId: f.ids.A, salePrice: 119 }])
})

test('SU-4 the highest allowed price is one below the site price', async () => {
  const f = await setup()
  const own = await makeActor()

  const { status, body } = await putList(own.token, f.slugs.L, [{ sku: f.skus.A, salePrice: 158 }])

  expect(status).toBe(200)
  expect((body as { products: Row[] }).products[0]).toMatchObject({ salePrice: 158, active: true })
})

type InvalidSaleCase = {
  name: string
  site: 'L' | 'L2'
  changes: (f: Fixture) => { sku: string; salePrice: unknown }[]
  problems: (f: Fixture) => Problem[]
}

const invalidSaleCases: InvalidSaleCase[] = [
  {
    name: 'a sale price equal to the site price is not_below_price',
    site: 'L',
    changes: f => [{ sku: f.skus.A, salePrice: 159 }],
    problems: f => [{ sku: f.skus.A, problem: 'not_below_price' }],
  },
  {
    name: 'a fraction below 1 is type and not not_positive',
    site: 'L',
    changes: f => [{ sku: f.skus.A, salePrice: 0.5 }],
    problems: f => [{ sku: f.skus.A, problem: 'type' }],
  },
  {
    name: 'a fraction above the site price is type and not not_below_price',
    site: 'L',
    changes: f => [{ sku: f.skus.A, salePrice: 159.5 }],
    problems: f => [{ sku: f.skus.A, problem: 'type' }],
  },
  {
    name: 'a boolean is type',
    site: 'L',
    changes: f => [{ sku: f.skus.A, salePrice: true }],
    problems: f => [{ sku: f.skus.A, problem: 'type' }],
  },
  {
    name: 'every problem is listed in request order and the valid change of the same request is not saved',
    site: 'L',
    changes: f => [
      { sku: f.skus.B, salePrice: 0 },
      { sku: f.skus.A, salePrice: 113 },
      { sku: f.skus.D, salePrice: 0 },
      { sku: f.skus.C, salePrice: '113' },
    ],
    problems: f => [
      { sku: f.skus.B, problem: 'not_positive' },
      { sku: f.skus.D, problem: 'unknown_product' },
      { sku: f.skus.C, problem: 'type' },
    ],
  },
  {
    name: 'a sku that is no product at all is unknown_product',
    site: 'L',
    changes: f => [{ sku: f.skus.ZZ, salePrice: 113 }],
    problems: f => [{ sku: f.skus.ZZ, problem: 'unknown_product' }],
  },
  {
    name: 'a product without a site_products row on the requested site is unknown_product',
    site: 'L2',
    changes: f => [{ sku: f.skus.C, salePrice: 100 }],
    problems: f => [{ sku: f.skus.C, problem: 'unknown_product' }],
  },
]

test.each(invalidSaleCases)('SU-4 $name', async ({ site, changes, problems }) => {
  const f = await setup()
  const own = await makeActor()

  const { status, body } = await putList(own.token, f.slugs[site], changes(f))

  expect(status).toBe(400)
  expect(body).toEqual({ error: 'invalid_sale', problems: problems(f) })
  expect(await tableRows(f, site)).toEqual([])
  expect(await journalOf(own.login)).toEqual([])
})

test('SU-4 a stored price that stopped being a discount is rejected again on resend and stays as it was', async () => {
  const f = await setup()
  await listRow(f, 'L', 'A', 113)
  await db
    .update(siteProducts)
    .set({ price: 113 })
    .where(and(eq(siteProducts.siteId, f.siteIds.L), eq(siteProducts.productId, f.ids.A)))
  const own = await makeActor()

  const { status, body } = await putList(own.token, f.slugs.L, [{ sku: f.skus.A, salePrice: 113 }])

  expect(status).toBe(400)
  expect(body).toEqual({ error: 'invalid_sale', problems: [{ sku: f.skus.A, problem: 'not_below_price' }] })
  expect(await salePriceInTable(f, 'L', 'A')).toEqual([113])
  expect(await journalOf(own.login)).toEqual([])
})

// SU-5

test('SU-5 a null removes the product from the list', async () => {
  const f = await setup()
  await listRow(f, 'L', 'A', 113)
  const own = await makeActor()

  const { status, body } = await putList(own.token, f.slugs.L, [{ sku: f.skus.A, salePrice: null }])

  expect(status).toBe(200)
  expect(body).toEqual({ products: [] })
  expect(await tableRows(f, 'L')).toEqual([])
})

test('SU-5 removing a product that is not in the list is 200 and writes no journal record', async () => {
  const f = await setup()
  const own = await makeActor()

  const { status, body } = await putList(own.token, f.slugs.L, [{ sku: f.skus.A, salePrice: null }])

  expect(status).toBe(200)
  expect(body).toEqual({ products: [] })
  expect(await journalOf(own.login)).toEqual([])
})

test('SU-5 an unknown sku in a removal rejects the whole request', async () => {
  const f = await setup()
  await listRow(f, 'L', 'A', 113)
  const own = await makeActor()

  const { status, body } = await putList(own.token, f.slugs.L, [
    { sku: f.skus.A, salePrice: null },
    { sku: f.skus.D, salePrice: null },
  ])

  expect(status).toBe(400)
  expect(body).toEqual({ error: 'invalid_sale', problems: [{ sku: f.skus.D, problem: 'unknown_product' }] })
  expect(await salePriceInTable(f, 'L', 'A')).toEqual([113])
  expect(await journalOf(own.login)).toEqual([])
})

// SU-6

test('SU-6 the sale price is measured against the price of the requested site, one row stays per product', async () => {
  const f = await setup()
  await listRow(f, 'L', 'A', 113)
  await listRow(f, 'L2', 'A', 99)
  const own = await makeActor()

  const onL = await putList(own.token, f.slugs.L, [{ sku: f.skus.A, salePrice: 125 }])
  const onL2 = await putList(own.token, f.slugs.L2, [{ sku: f.skus.A, salePrice: 125 }])

  expect(onL.status).toBe(200)
  expect((onL.body as { products: Row[] }).products).toEqual([
    { sku: f.skus.A, title: 'Парфуми A', price: 159, salePrice: 125, active: true },
  ])
  expect(await rowsOf(own.token, f.slugs.L)).toHaveLength(1)
  expect(onL2.status).toBe(400)
  expect(onL2.body).toEqual({ error: 'invalid_sale', problems: [{ sku: f.skus.A, problem: 'not_below_price' }] })
  expect(await salePriceInTable(f, 'L2', 'A')).toEqual([99])
})

test('SU-6 removing a product from one site list leaves the list of the other site', async () => {
  const f = await setup()
  await listRow(f, 'L', 'A', 113)
  await listRow(f, 'L2', 'A', 99)
  const own = await makeActor()

  await putList(own.token, f.slugs.L, [{ sku: f.skus.A, salePrice: null }])

  expect(await rowsOf(own.token, f.slugs.L)).toEqual([])
  const rowsL2 = await rowsOf(own.token, f.slugs.L2)
  expect(rowsL2).toHaveLength(1)
  expect(rowsL2[0]).toMatchObject({ sku: f.skus.A, salePrice: 99 })
})

test('SU-6 saving for a site with an empty list does not touch the list of another site and journals the saved site', async () => {
  const f = await setup()
  await listRow(f, 'L', 'A', 113)
  const own = await makeActor()

  const { status } = await putList(own.token, f.slugs.L2, [{ sku: f.skus.A, salePrice: 100 }])

  expect(status).toBe(200)
  expect(await rowsOf(own.token, f.slugs.L2)).toEqual([
    { sku: f.skus.A, title: 'Парфуми A', price: 120, salePrice: 100, active: true },
  ])
  expect((await rowsOf(own.token, f.slugs.L)).map(row => row.salePrice)).toEqual([113])
  expect(await journalOf(own.login)).toEqual([
    {
      action: ACTION,
      scope: 'site',
      siteId: f.siteIds.L2,
      products: [{ sku: f.skus.A, title: 'Парфуми A', changes: [{ field: FIELD, after: '100' }] }],
    },
  ])
})

// SU-10

test('SU-10 a row whose site price fell to the sale price stays in the list with active false', async () => {
  const f = await setup()
  await listRow(f, 'L', 'A', 113)
  await db
    .update(siteProducts)
    .set({ price: 113 })
    .where(and(eq(siteProducts.siteId, f.siteIds.L), eq(siteProducts.productId, f.ids.A)))
  const own = await makeActor()

  const rows = await rowsOf(own.token, f.slugs.L)

  expect(rows).toEqual([{ sku: f.skus.A, title: 'Парфуми A', price: 113, salePrice: 113, active: false }])
})

// SU-8

test('SU-8 two added products make one record with a row per product and no before', async () => {
  const f = await setup()
  const own = await makeActor()

  await putList(own.token, f.slugs.L, [
    { sku: f.skus.A, salePrice: 113 },
    { sku: f.skus.B, salePrice: 118 },
  ])

  expect(await journalOf(own.login)).toEqual([
    {
      action: ACTION,
      scope: 'site',
      siteId: f.siteIds.L,
      products: [
        { sku: f.skus.A, title: 'Парфуми A', changes: [{ field: FIELD, after: '113' }] },
        { sku: f.skus.B, title: 'Парфуми B', changes: [{ field: FIELD, after: '118' }] },
      ],
    },
  ])
})

test('SU-8 a removal has before only and a replacement has both, in request order', async () => {
  const f = await setup()
  await listRow(f, 'L', 'A', 113)
  await listRow(f, 'L', 'B', 118)
  const own = await makeActor()

  await putList(own.token, f.slugs.L, [
    { sku: f.skus.B, salePrice: null },
    { sku: f.skus.A, salePrice: 119 },
  ])

  expect(await journalOf(own.login)).toEqual([
    {
      action: ACTION,
      scope: 'site',
      siteId: f.siteIds.L,
      products: [
        { sku: f.skus.B, title: 'Парфуми B', changes: [{ field: FIELD, before: '118' }] },
        { sku: f.skus.A, title: 'Парфуми A', changes: [{ field: FIELD, before: '113', after: '119' }] },
      ],
    },
  ])
})

test('SU-8 the same price changes nothing and writes no record', async () => {
  const f = await setup()
  await listRow(f, 'L', 'A', 113)
  const own = await makeActor()

  const { status } = await putList(own.token, f.slugs.L, [{ sku: f.skus.A, salePrice: 113 }])

  expect(status).toBe(200)
  expect(await journalOf(own.login)).toEqual([])
})

test('SU-8 an unchanged product of a request is left out of the record', async () => {
  const f = await setup()
  await listRow(f, 'L', 'A', 113)
  const own = await makeActor()

  await putList(own.token, f.slugs.L, [
    { sku: f.skus.A, salePrice: 113 },
    { sku: f.skus.B, salePrice: 118 },
  ])

  expect(await journalOf(own.login)).toEqual([
    {
      action: ACTION,
      scope: 'site',
      siteId: f.siteIds.L,
      products: [{ sku: f.skus.B, title: 'Парфуми B', changes: [{ field: FIELD, after: '118' }] }],
    },
  ])
})

// SU-9

type InvalidRequestCase = {
  name: string
  raw: (f: Fixture) => string
}

const invalidRequestCases: InvalidRequestCase[] = [
  { name: 'a body that is not JSON', raw: () => 'not json' },
  {
    name: 'changes that is a string',
    raw: f => JSON.stringify({ site: f.slugs.L, changes: f.skus.A }),
  },
  { name: 'an empty changes list', raw: f => JSON.stringify({ site: f.slugs.L, changes: [] }) },
  { name: 'a change without sku', raw: f => JSON.stringify({ site: f.slugs.L, changes: [{ salePrice: 113 }] }) },
  {
    name: 'a change with an empty sku',
    raw: f => JSON.stringify({ site: f.slugs.L, changes: [{ sku: '', salePrice: 113 }] }),
  },
  {
    name: 'a change without the salePrice key',
    raw: f => JSON.stringify({ site: f.slugs.L, changes: [{ sku: f.skus.A }] }),
  },
  {
    name: 'a change with an extra field',
    raw: f => JSON.stringify({ site: f.slugs.L, changes: [{ sku: f.skus.A, salePrice: 113, extra: 1 }] }),
  },
  {
    name: 'the same sku twice',
    raw: f =>
      JSON.stringify({
        site: f.slugs.L,
        changes: [
          { sku: f.skus.A, salePrice: 113 },
          { sku: f.skus.A, salePrice: 119 },
        ],
      }),
  },
  {
    name: 'an unknown site slug, not 404',
    raw: f => JSON.stringify({ site: `${f.prefix}-ghost`, changes: [{ sku: f.skus.A, salePrice: 113 }] }),
  },
  {
    name: 'a malformed body for a site without the feature, not 404 no_super_sale',
    raw: f => JSON.stringify({ site: f.slugs.N, changes: f.skus.A }),
  },
]

test.each(invalidRequestCases)('SU-9 PUT with $name is 400 invalid_request and nothing is written', async ({ raw }) => {
  const f = await setup()
  const own = await makeActor()

  const { status, body } = await putRaw(own.token, raw(f))

  expect(status).toBe(400)
  expect(body).toEqual({ error: 'invalid_request' })
  expect(await tableRows(f, 'L')).toEqual([])
  expect(await tableRows(f, 'N')).toEqual([])
  expect(await journalOf(own.login)).toEqual([])
})

test.each([
  { name: 'without site', query: () => '' },
  { name: 'with an unknown site', query: (f: Fixture) => `?site=${f.prefix}-ghost` },
])('SU-9 GET $name is 400 invalid_request and not 404', async ({ query }) => {
  const f = await setup()
  const own = await makeActor()

  const { status, body } = await getList(own.token, query(f))

  expect(status).toBe(400)
  expect(body).toEqual({ error: 'invalid_request' })
})
