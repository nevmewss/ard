import { randomInt, randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { afterAll, expect, test } from 'vitest'
import { createAccount } from '../src/admin/accounts.ts'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { adminJournal, brands, images, products, sections, siteProducts, sites } from '../src/db/schema.ts'

const PASSWORD = 'secret-pass-1'

afterAll(async () => {
  await db.$client.end()
})

function uid() {
  return randomUUID().slice(0, 8)
}

function uniqueIp() {
  return `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`
}

function digits(length: number) {
  let out = ''
  for (let i = 0; i < length; i++) {
    out += Math.floor(Math.random() * 10)
  }
  return out
}

function tenMlSku() {
  return '00' + String(1 + Math.floor(Math.random() * 9)) + digits(10)
}

async function signIn(isOwner: boolean) {
  const login = `u${uid()}`
  const created = await createAccount({ login, name: 'Влад', password: PASSWORD, isOwner })
  if (!created.ok) {
    throw new Error(`createAccount failed: ${JSON.stringify(created.problems)}`)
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
  return { token: line.split(';')[0]!.slice('admin_session='.length), login }
}

async function signInAs(isOwner: boolean) {
  return (await signIn(isOwner)).token
}

type Site = { site: string; price: number }
type Row = {
  sku: string
  title: string
  section: string
  brand: string
  volumeMl: number | null
  image: string | null
  isTop: boolean
  sites: Site[]
}
type Listing = { products: Row[]; sections: { slug: string; title: string }[] }

async function fetchList(token: string | undefined) {
  const headers: Record<string, string> = {}
  if (token !== undefined) {
    headers.Cookie = `admin_session=${token}`
  }
  return app.request('/admin/products', { method: 'GET', headers })
}

async function listing(): Promise<Listing> {
  const res = await fetchList(await signInAs(false))
  expect(res.status).toBe(200)
  return (await res.json()) as Listing
}

function firstId(rows: { id: number }[]) {
  const [row] = rows
  if (!row) {
    throw new Error('insert did not return a row')
  }
  return row.id
}

async function makeSite(slug = `s${uid()}`) {
  const id = firstId(await db.insert(sites).values({ slug, title: slug }).returning({ id: sites.id }))
  return { id, slug }
}

async function makeSection(title = `Розділ ${uid()}`, slug = `sec-${uid()}`) {
  const id = firstId(await db.insert(sections).values({ slug, title }).returning({ id: sections.id }))
  return { id, slug, title }
}

async function makeBrand(title = `Brand ${uid()}`) {
  const id = firstId(await db.insert(brands).values({ title }).returning({ id: brands.id }))
  return { id, title }
}

type SiteRow = { site: { id: number }; price: number }

async function makeProduct(
  input: {
    sku?: string
    title?: string
    isTop?: boolean
    isActive?: boolean
    section?: { id: number }
    brand?: { id: number }
    rows?: SiteRow[]
  } = {}
) {
  const section = input.section ?? (await makeSection())
  const brand = input.brand ?? (await makeBrand())
  const sku = input.sku ?? `AP${uid()}`
  const id = firstId(
    await db
      .insert(products)
      .values({
        sku,
        sectionId: section.id,
        title: input.title ?? `Товар ${uid()}`,
        brandId: brand.id,
        descriptionHtml: '<p>x</p>',
        isTop: input.isTop ?? false,
        isActive: input.isActive ?? true,
      })
      .returning({ id: products.id })
  )
  for (const row of input.rows ?? []) {
    await addSiteRow(id, row)
  }
  return { id, sku }
}

async function addImage(productId: number, siteId: number | null, path: string) {
  await db.insert(images).values({ productId, siteId, path, width: 100, height: 100 })
}

async function addSiteRow(productId: number, row: SiteRow) {
  await db.insert(siteProducts).values({ siteId: row.site.id, productId, price: row.price })
}

function rowOf(list: Listing, sku: string) {
  const row = list.products.find(p => p.sku === sku)
  if (!row) {
    throw new Error(`product ${sku} is not in the response`)
  }
  return row
}

// AP-1

test.each([
  { who: 'a manager', isOwner: false },
  { who: 'an owner', isOwner: true },
])('AP-1 $who with a live session gets 200', async ({ isOwner }) => {
  const res = await fetchList(await signInAs(isOwner))

  expect(res.status).toBe(200)
})

test('AP-1 without a session the list is 401 unauthorized', async () => {
  const res = await fetchList(undefined)

  expect(res.status).toBe(401)
  expect(await res.json()).toEqual({ error: 'unauthorized' })
})

// AP-2

test('AP-2 a row carries title, isTop, section slug, brand title and common image path, and no price keys', async () => {
  const section = await makeSection('Розділ А', `sec-a-${uid()}`)
  const brand = await makeBrand(`Chanel ${uid()}`)
  const imagePath = `ap1-${uid()}.jpg`
  const one = await makeSite()
  const product = await makeProduct({
    title: 'Парфуми № 1',
    isTop: true,
    section,
    brand,
    rows: [{ site: one, price: 166 }],
  })
  await addImage(product.id, null, imagePath)

  const row = rowOf(await listing(), product.sku)

  expect(row).toEqual({
    sku: product.sku,
    title: 'Парфуми № 1',
    isTop: true,
    section: section.slug,
    brand: brand.title,
    volumeMl: null,
    image: `/images/360/${imagePath}`,
    sites: [{ site: one.slug, price: 166 }],
  })
  expect(Object.keys(row)).not.toContain('price')
  expect(Object.keys(row)).not.toContain('oldPrice')
})

test('AP-2 the volume comes from the article', async () => {
  const product = await makeProduct({ sku: tenMlSku() })

  const row = rowOf(await listing(), product.sku)

  expect(row.volumeMl).toBe(10)
})

test('AP-2 a product with only a site image shows that image', async () => {
  const site = await makeSite()
  const product = await makeProduct({ rows: [{ site, price: 100 }] })
  const own = `ap3-${uid()}.jpg`
  await addImage(product.id, site.id, own)

  const row = rowOf(await listing(), product.sku)

  expect(row.image).toBe(`/images/360/${own}`)
})

test('AP-2 a product with own images on two sites shows the image of the site with the lower id', async () => {
  const one = await makeSite()
  const two = await makeSite()
  const product = await makeProduct({
    rows: [
      { site: one, price: 100 },
      { site: two, price: 100 },
    ],
  })
  const first = `first-${uid()}.jpg`
  await addImage(product.id, two.id, `second-${uid()}.jpg`)
  await addImage(product.id, one.id, first)

  const row = rowOf(await listing(), product.sku)

  expect(row.image).toBe(`/images/360/${first}`)
})

test('AP-2 a product without any image has image null', async () => {
  const site = await makeSite()
  const product = await makeProduct({ rows: [{ site, price: 100 }] })

  const row = rowOf(await listing(), product.sku)

  expect(row.image).toBeNull()
})

test('AP-2 the site image does not replace the common one', async () => {
  const site = await makeSite()
  const product = await makeProduct({ rows: [{ site, price: 100 }] })
  const commonPath = `common-${uid()}.jpg`
  await addImage(product.id, null, commonPath)
  await addImage(product.id, site.id, `own-${uid()}.jpg`)

  const row = rowOf(await listing(), product.sku)

  expect(row.image).toBe(`/images/360/${commonPath}`)
})

// AP-12

test('AP-12 one row per product, sites in id order with own price, a site without a row is absent', async () => {
  const two = await makeSite(`s-two-${uid()}`)
  const one = await makeSite(`s-one-${uid()}`)
  await makeSite(`s-three-${uid()}`)
  const product = await makeProduct({
    rows: [
      { site: one, price: 170 },
      { site: two, price: 180 },
    ],
  })

  const list = await listing()

  expect(list.products.filter(p => p.sku === product.sku)).toHaveLength(1)
  expect(rowOf(list, product.sku).sites).toEqual([
    { site: two.slug, price: 180 },
    { site: one.slug, price: 170 },
  ])
})

// AP-4

test('AP-4 a product without an image in a section no site names is listed with image null', async () => {
  const section = await makeSection(`Розділ X ${uid()}`, `sec-x-${uid()}`)
  const product = await makeProduct({ section })

  const row = rowOf(await listing(), product.sku)

  expect(row.image).toBeNull()
  expect(row.section).toBe(section.slug)
})

test('AP-4 products are ordered by id', async () => {
  const shared = uid()
  const first = await makeProduct({ sku: `AP8-${shared}` })
  const second = await makeProduct({ sku: `AP7-${shared}` })

  const skus = (await listing()).products.map(p => p.sku)

  expect(skus.indexOf(first.sku)).toBeGreaterThanOrEqual(0)
  expect(skus.indexOf(first.sku)).toBeLessThan(skus.indexOf(second.sku))
})

// AP-5

test('AP-5 sections include those without products, ordered by id, with slug and title', async () => {
  const z = await makeSection('Порожній Z', `sec-z-${uid()}`)
  const empty = await makeSection('Порожній E', `sec-empty-${uid()}`)

  const list = await listing()

  const slugs = list.sections.map(s => s.slug)
  expect(slugs.indexOf(z.slug)).toBeGreaterThanOrEqual(0)
  expect(slugs.indexOf(z.slug)).toBeLessThan(slugs.indexOf(empty.slug))
  expect(list.sections).toContainEqual({ slug: z.slug, title: 'Порожній Z' })
  expect(list.sections).toContainEqual({ slug: empty.slug, title: 'Порожній E' })
})

// AP-6 .. AP-9

type Edit = { sku: string; site: string | null; field: string; value: unknown }
type Problem = { site: string; problem: string; price: number }

async function patchProducts(token: string | undefined, body: unknown) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token !== undefined) {
    headers.Cookie = `admin_session=${token}`
  }
  return app.request('/admin/products', { method: 'PATCH', headers, body: JSON.stringify(body) })
}

// AP10 (s-one 166, s-two 190, isTop false) is created before AP11 (100 and 100), s-one before s-two
async function makeWorld() {
  const one = await makeSite()
  const two = await makeSite()
  const a = await makeProduct({
    sku: `AP10-${uid()}`,
    rows: [
      { site: one, price: 166 },
      { site: two, price: 190 },
    ],
  })
  const b = await makeProduct({
    sku: `AP11-${uid()}`,
    rows: [
      { site: one, price: 100 },
      { site: two, price: 100 },
    ],
  })
  return { one, two, a: a.sku, b: b.sku }
}

async function journalOf(sku: string) {
  return db
    .select()
    .from(adminJournal)
    .where(sql`${adminJournal.products} @> ${JSON.stringify([{ sku }])}::jsonb`)
    .orderBy(adminJournal.id)
}

async function storedPrice(sku: string, siteId: number) {
  const [row] = await db
    .select({ price: siteProducts.price })
    .from(siteProducts)
    .innerJoin(products, eq(products.id, siteProducts.productId))
    .where(sql`${products.sku} = ${sku} and ${siteProducts.siteId} = ${siteId} and ${products.isActive}`)
  return row!.price
}

function sitePart(row: Row, slug: string) {
  return row.sites.find(s => s.site === slug)!
}

async function storedPriceById(productId: number, siteId: number) {
  const [row] = await db
    .select({ price: siteProducts.price })
    .from(siteProducts)
    .where(sql`${siteProducts.productId} = ${productId} and ${siteProducts.siteId} = ${siteId}`)
  return row!.price
}

test('AP-6 a manager edits one site price, the other site keeps its price, the response row equals a new GET row', async () => {
  const w = await makeWorld()

  const res = await patchProducts(await signInAs(false), {
    edits: [{ sku: w.a, site: w.one.slug, field: 'price', value: 180 }],
  })

  expect(res.status).toBe(200)
  const body = (await res.json()) as { products: Row[] }
  expect(body.products.map(p => p.sku)).toEqual([w.a])
  expect(sitePart(body.products[0]!, w.one.slug).price).toBe(180)
  expect(sitePart(body.products[0]!, w.two.slug).price).toBe(190)
  expect(body.products[0]).toEqual(rowOf(await listing(), w.a))
})

test('AP-6 without a session PATCH is 401 unauthorized', async () => {
  const w = await makeWorld()

  const res = await patchProducts(undefined, {
    edits: [{ sku: w.a, site: w.one.slug, field: 'price', value: 180 }],
  })

  expect(res.status).toBe(401)
  expect(await res.json()).toEqual({ error: 'unauthorized' })
  expect(await storedPrice(w.a, w.one.id)).toBe(166)
})

test('AP-6 an owner can save too', async () => {
  const w = await makeWorld()

  const res = await patchProducts(await signInAs(true), {
    edits: [{ sku: w.a, site: w.one.slug, field: 'price', value: 181 }],
  })

  expect(res.status).toBe(200)
})

test('AP-6 the response lists products in the order of their first edit', async () => {
  const w = await makeWorld()

  const res = await patchProducts(await signInAs(false), {
    edits: [
      { sku: w.b, site: w.one.slug, field: 'price', value: 110 },
      { sku: w.a, site: w.one.slug, field: 'price', value: 180 },
    ],
  })

  expect(res.status).toBe(200)
  expect(((await res.json()) as { products: Row[] }).products.map(p => p.sku)).toEqual([w.b, w.a])
})

test('AP-6 the common isTop edit changes only isTop, prices of the sites stay', async () => {
  const w = await makeWorld()

  const res = await patchProducts(await signInAs(false), {
    edits: [{ sku: w.a, site: null, field: 'isTop', value: true }],
  })

  expect(res.status).toBe(200)
  const fromPatch = ((await res.json()) as { products: Row[] }).products[0]!
  const fromGet = rowOf(await listing(), w.a)
  for (const row of [fromPatch, fromGet]) {
    expect(row.isTop).toBe(true)
    expect(row.sites).toEqual([
      { site: w.one.slug, price: 166 },
      { site: w.two.slug, price: 190 },
    ])
  }
})

test('AP-6 price edits of two sites of one product are both saved', async () => {
  const w = await makeWorld()

  const res = await patchProducts(await signInAs(false), {
    edits: [
      { sku: w.a, site: w.one.slug, field: 'price', value: 170 },
      { sku: w.a, site: w.two.slug, field: 'price', value: 175 },
    ],
  })

  expect(res.status).toBe(200)
  const fromPatch = ((await res.json()) as { products: Row[] }).products[0]!
  const fromGet = rowOf(await listing(), w.a)
  for (const row of [fromPatch, fromGet]) {
    expect(sitePart(row, w.one.slug).price).toBe(170)
    expect(sitePart(row, w.two.slug).price).toBe(175)
  }
})

// AP-7

test.each([
  { name: 'body is not an object', body: 'nope' },
  { name: 'edits is missing', body: {} },
  { name: 'edits is not an array', body: { edits: 'x' } },
  { name: 'edits is empty', body: { edits: [] } },
])('AP-7 $name is invalid_request', async ({ body }) => {
  const res = await patchProducts(await signInAs(false), body)

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
})

test('AP-7 more than 20000 edits is invalid_request and nothing is saved', async () => {
  const w = await makeWorld()
  const edits = Array.from({ length: 20001 }, () => ({ sku: w.a, site: w.one.slug, field: 'price', value: 180 }))

  const res = await patchProducts(await signInAs(false), { edits })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(await storedPrice(w.a, w.one.id)).toBe(166)
})

test('AP-7 exactly 5000 edits are accepted', async () => {
  const w = await makeWorld()
  const edits = Array.from({ length: 5000 }, () => ({ sku: w.a, site: w.one.slug, field: 'price', value: 180 }))

  const res = await patchProducts(await signInAs(false), { edits })

  expect(res.status).toBe(200)
  expect(await storedPrice(w.a, w.one.id)).toBe(180)
})

test.each([
  { name: 'price without a site', site: null, field: 'price', value: 180 },
  { name: 'price null', site: 'one', field: 'price', value: null },
  { name: 'price 1.5', site: 'one', field: 'price', value: 1.5 },
  { name: 'price -1000001', site: 'one', field: 'price', value: -1000001 },
  { name: 'price 1000001', site: 'one', field: 'price', value: 1000001 },
  { name: 'isTop null', site: null, field: 'isTop', value: null },
  { name: 'isTop with a site', site: 'one', field: 'isTop', value: true },
  { name: 'isPublished', site: 'one', field: 'isPublished', value: false },
  { name: 'oldPrice, a field the list has not', site: 'one', field: 'oldPrice', value: 350 },
])('AP-7 $name is invalid_request and nothing is saved', async ({ site, field, value }) => {
  const w = await makeWorld()
  const edits = [
    { sku: w.a, site: w.one.slug, field: 'price', value: 180 },
    { sku: w.a, site: site === 'one' ? w.one.slug : null, field, value },
  ]

  const res = await patchProducts(await signInAs(false), { edits })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(await storedPrice(w.a, w.one.id)).toBe(166)
  expect(await journalOf(w.a)).toHaveLength(0)
})

test('AP-7 the price bound 1000000 itself is accepted', async () => {
  const w = await makeWorld()

  const res = await patchProducts(await signInAs(false), {
    edits: [{ sku: w.a, site: w.one.slug, field: 'price', value: 1000000 }],
  })

  expect(res.status).toBe(200)
  expect(sitePart(rowOf(await listing(), w.a), w.one.slug).price).toBe(1000000)
})

test('AP-7 an unknown article is invalid_edits with that article and nothing is saved', async () => {
  const w = await makeWorld()

  const res = await patchProducts(await signInAs(false), {
    edits: [
      { sku: w.a, site: w.one.slug, field: 'price', value: 180 },
      { sku: 'нема', site: w.one.slug, field: 'price', value: 180 },
    ],
  })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_edits', sku: 'нема' })
  expect(await storedPrice(w.a, w.one.id)).toBe(166)
  expect(await journalOf(w.a)).toHaveLength(0)
})

test('AP-7 an unknown site is invalid_edits with the article of the first bad edit', async () => {
  const w = await makeWorld()

  const res = await patchProducts(await signInAs(false), {
    edits: [
      { sku: w.a, site: `no-such-${uid()}`, field: 'price', value: 180 },
      { sku: 'нема', site: w.one.slug, field: 'price', value: 180 },
    ],
  })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_edits', sku: w.a })
})

test('AP-7 a site that exists but where the product has no row is invalid_edits, the row is not created', async () => {
  const w = await makeWorld()
  const free = await makeSite()

  const res = await patchProducts(await signInAs(false), {
    edits: [
      { sku: w.a, site: w.one.slug, field: 'price', value: 180 },
      { sku: w.a, site: free.slug, field: 'price', value: 170 },
    ],
  })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_edits', sku: w.a })
  expect(await storedPrice(w.a, w.one.id)).toBe(166)
  expect(rowOf(await listing(), w.a).sites.map(s => s.site)).toEqual([w.one.slug, w.two.slug])
})

// AP-8

test('AP-8 a zero price is invalid_prices for that product only, the other product is not saved either', async () => {
  const w = await makeWorld()

  const res = await patchProducts(await signInAs(false), {
    edits: [
      { sku: w.a, site: w.one.slug, field: 'price', value: 0 },
      { sku: w.b, site: w.one.slug, field: 'price', value: 120 },
    ],
  })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_prices',
    products: [{ sku: w.a, problems: [{ site: w.one.slug, problem: 'nonPositive', price: 0 }] }],
  })
  expect(await storedPrice(w.a, w.one.id)).toBe(166)
  expect(await storedPrice(w.b, w.one.id)).toBe(100)
  expect(await journalOf(w.a)).toHaveLength(0)
  expect(await journalOf(w.b)).toHaveLength(0)
})

test('AP-8 a second site with a zero price in the base is checked when another site is edited', async () => {
  const w = await makeWorld()
  await db
    .update(siteProducts)
    .set({ price: 0 })
    .where(
      sql`${siteProducts.siteId} = ${w.two.id} and ${siteProducts.productId} = (select id from products where sku = ${w.a})`
    )

  const res = await patchProducts(await signInAs(false), {
    edits: [{ sku: w.a, site: w.one.slug, field: 'price', value: 250 }],
  })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_prices',
    products: [{ sku: w.a, problems: [{ site: w.two.slug, problem: 'nonPositive', price: 0 }] }],
  })
  expect(await storedPrice(w.a, w.one.id)).toBe(166)
})

test('AP-8 problem products come in the order of their first edit, not of id', async () => {
  const w = await makeWorld()

  const res = await patchProducts(await signInAs(false), {
    edits: [
      { sku: w.b, site: w.one.slug, field: 'price', value: 0 },
      { sku: w.a, site: w.one.slug, field: 'price', value: 0 },
    ],
  })

  expect(res.status).toBe(400)
  const body = (await res.json()) as { error: string; products: { sku: string }[] }
  expect(body.error).toBe('invalid_prices')
  expect(body.products.map(p => p.sku)).toEqual([w.b, w.a])
})

test('AP-8 the problems of one product come in the order of sites id, not of the edits', async () => {
  const w = await makeWorld()

  const res = await patchProducts(await signInAs(false), {
    edits: [
      { sku: w.a, site: w.two.slug, field: 'price', value: -5 },
      { sku: w.a, site: w.one.slug, field: 'price', value: 0 },
    ],
  })

  expect(res.status).toBe(400)
  const body = (await res.json()) as { error: string; products: { sku: string; problems: Problem[] }[] }
  expect(body.products).toEqual([
    {
      sku: w.a,
      problems: [
        { site: w.one.slug, problem: 'nonPositive', price: 0 },
        { site: w.two.slug, problem: 'nonPositive', price: -5 },
      ],
    },
  ])
})

// AP-9

test('AP-9 one save writes a common entry first and a site entry second with the account login', async () => {
  const w = await makeWorld()
  const actor = await signIn(false)

  const res = await patchProducts(actor.token, {
    edits: [
      { sku: w.a, site: w.one.slug, field: 'price', value: 180 },
      { sku: w.a, site: null, field: 'isTop', value: true },
    ],
  })

  expect(res.status).toBe(200)
  const entries = await journalOf(w.a)
  expect(entries).toHaveLength(2)
  expect(entries[0]).toMatchObject({
    scope: 'common',
    siteId: null,
    login: actor.login,
    action: `Поменял топ, товар ${w.a}`,
  })
  expect(entries[1]).toMatchObject({
    scope: 'site',
    siteId: w.one.id,
    login: actor.login,
    action: `Поменял цену, товар ${w.a}`,
  })
})

test('AP-9 site entries come in the order of the first edit of each site', async () => {
  const w = await makeWorld()

  const res = await patchProducts(await signInAs(false), {
    edits: [
      { sku: w.a, site: w.two.slug, field: 'price', value: 175 },
      { sku: w.a, site: w.one.slug, field: 'price', value: 170 },
    ],
  })

  expect(res.status).toBe(200)
  const entries = await journalOf(w.a)
  expect(entries.map(e => [e.scope, e.siteId])).toEqual([
    ['site', w.two.id],
    ['site', w.one.id],
  ])
})

test('AP-9 an edit to the price already in the base answers 200 and writes nothing', async () => {
  const w = await makeWorld()

  const res = await patchProducts(await signInAs(false), {
    edits: [{ sku: w.a, site: w.one.slug, field: 'price', value: 166 }],
  })

  expect(res.status).toBe(200)
  expect(await journalOf(w.a)).toHaveLength(0)
  const row = ((await res.json()) as { products: Row[] }).products[0]!
  expect(sitePart(row, w.one.slug).price).toBe(166)
})

// AP-10

type Wizard = { action: string; amount: number; group: string; undo: boolean }

function wizardNote(overrides: Partial<Wizard> = {}): Wizard {
  return { action: 'minus', amount: 4, group: 'выбранные', undo: false, ...overrides }
}

async function setPrice(sku: string, siteId: number, price: number) {
  await db
    .update(siteProducts)
    .set({ price })
    .where(
      sql`${siteProducts.siteId} = ${siteId} and ${siteProducts.productId} = (select id from products where sku = ${sku} and is_active)`
    )
}

// AP10 on s-one costs 162 and AP11 96, the prices of the wizard rows
async function wizardWorld() {
  const w = await makeWorld()
  await setPrice(w.a, w.one.id, 162)
  await setPrice(w.b, w.one.id, 96)
  return w
}

function wizardEdits(w: { one: { slug: string }; a: string; b: string }): Edit[] {
  return [
    { sku: w.a, site: w.one.slug, field: 'price', value: 158 },
    { sku: w.b, site: w.one.slug, field: 'price', value: 92 },
  ]
}

test('AP-10 a wizard save writes one site entry named by the wizard with the count of products', async () => {
  const w = await wizardWorld()
  const actor = await signIn(false)

  const res = await patchProducts(actor.token, { edits: wizardEdits(w), wizard: wizardNote() })

  expect(res.status).toBe(200)
  const entries = await journalOf(w.a)
  expect(entries).toHaveLength(1)
  expect(entries[0]).toMatchObject({
    scope: 'site',
    siteId: w.one.id,
    login: actor.login,
    action: 'Мастер цен - цена дешевле на 4 грн, выбранные, 2 товара',
  })
  expect((entries[0]!.products as { sku: string }[]).map(p => p.sku)).toEqual([w.a, w.b])
  expect(sitePart(rowOf(await listing(), w.a), w.one.slug).price).toBe(158)
})

test('AP-10 the undo save is a second entry named "Вернул мастер цен" and restores the prices', async () => {
  const w = await wizardWorld()
  const token = await signInAs(false)
  await patchProducts(token, { edits: wizardEdits(w), wizard: wizardNote() })

  const res = await patchProducts(token, {
    edits: [
      { sku: w.a, site: w.one.slug, field: 'price', value: 162 },
      { sku: w.b, site: w.one.slug, field: 'price', value: 96 },
    ],
    wizard: wizardNote({ undo: true }),
  })

  expect(res.status).toBe(200)
  const entries = await journalOf(w.a)
  expect(entries.map(e => e.action)).toEqual([
    'Мастер цен - цена дешевле на 4 грн, выбранные, 2 товара',
    'Вернул мастер цен (отмена - цена дешевле на 4 грн, выбранные, 2 товара)',
  ])
  const list = await listing()
  expect(sitePart(rowOf(list, w.a), w.one.slug).price).toBe(162)
  expect(sitePart(rowOf(list, w.b), w.one.slug).price).toBe(96)
})

test('AP-10 the action counts only the products that changed', async () => {
  const w = await wizardWorld()

  const res = await patchProducts(await signInAs(false), {
    edits: [
      { sku: w.a, site: w.one.slug, field: 'price', value: 158 },
      { sku: w.b, site: w.one.slug, field: 'price', value: 96 },
    ],
    wizard: wizardNote(),
  })

  expect(res.status).toBe(200)
  const entries = await journalOf(w.a)
  expect(entries).toHaveLength(1)
  expect(entries[0]!.action).toBe('Мастер цен - цена дешевле на 4 грн, выбранные, 1 товар')
})

test('AP-10 a wizard save with price edits of two sites is 200 with one entry per site named by the wizard', async () => {
  const w = await wizardWorld()

  const res = await patchProducts(await signInAs(false), {
    edits: [
      { sku: w.a, site: w.one.slug, field: 'price', value: 158 },
      { sku: w.a, site: w.two.slug, field: 'price', value: 186 },
    ],
    wizard: wizardNote(),
  })

  expect(res.status).toBe(200)
  expect(await storedPrice(w.a, w.one.id)).toBe(158)
  expect(await storedPrice(w.a, w.two.id)).toBe(186)
  const entries = await journalOf(w.a)
  expect(entries).toHaveLength(2)
  expect(entries.map(e => e.siteId).sort()).toEqual([w.one.id, w.two.id].sort())
  for (const entry of entries) {
    expect(entry.scope).toBe('site')
    expect(entry.action).toBe('Мастер цен - цена дешевле на 4 грн, выбранные, 1 товар')
  }
})

test('AP-10 a wizard with an isTop edit is invalid_request and nothing is saved', async () => {
  const w = await wizardWorld()

  const res = await patchProducts(await signInAs(false), {
    edits: [{ sku: w.a, site: null, field: 'isTop', value: true }],
    wizard: wizardNote(),
  })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(await journalOf(w.a)).toHaveLength(0)
  expect(rowOf(await listing(), w.a).isTop).toBe(false)
})

test.each([
  { name: 'group of 61 characters', wizard: { group: 'я'.repeat(61) } },
  { name: 'empty group', wizard: { group: '' } },
  { name: 'amount 0', wizard: { amount: 0 } },
  { name: 'negative amount', wizard: { amount: -4 } },
  { name: 'amount 1.5', wizard: { amount: 1.5 } },
])('AP-10 a wizard with $name is invalid_request and nothing is saved', async ({ wizard }) => {
  const w = await wizardWorld()

  const res = await patchProducts(await signInAs(false), {
    edits: [{ sku: w.a, site: w.one.slug, field: 'price', value: 158 }],
    wizard: wizardNote(wizard),
  })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(await journalOf(w.a)).toHaveLength(0)
  expect(await storedPrice(w.a, w.one.id)).toBe(162)
})

test('AP-10 a group of exactly 60 characters is accepted', async () => {
  const w = await wizardWorld()
  const group = 'я'.repeat(60)

  const res = await patchProducts(await signInAs(false), {
    edits: [{ sku: w.a, site: w.one.slug, field: 'price', value: 158 }],
    wizard: wizardNote({ group }),
  })

  expect(res.status).toBe(200)
  expect((await journalOf(w.a))[0]!.action).toBe(`Мастер цен - цена дешевле на 4 грн, ${group}, 1 товар`)
})

// AP-11

test('AP-11 a deleted product is not in the list, a live one next to it is', async () => {
  const deleted = await makeProduct({ sku: `AP12-${uid()}`, isActive: false })
  const live = await makeProduct({ sku: `AP12live-${uid()}` })

  const list = await listing()

  expect(list.products.some(p => p.sku === deleted.sku)).toBe(false)
  expect(list.products.some(p => p.sku === live.sku)).toBe(true)
})

test('AP-11 an edit of a deleted product is invalid_edits with its sku and nothing is saved', async () => {
  const one = await makeSite()
  const deleted = await makeProduct({ sku: `AP12-${uid()}`, isActive: false, rows: [{ site: one, price: 166 }] })

  const res = await patchProducts(await signInAs(false), {
    edits: [{ sku: deleted.sku, site: one.slug, field: 'price', value: 180 }],
  })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_edits', sku: deleted.sku })
  expect(await storedPriceById(deleted.id, one.id)).toBe(166)
})

test('AP-11 an edit of a sku held by a deleted and a live product changes only the live one', async () => {
  const one = await makeSite()
  const sku = `AP12-${uid()}`
  const deleted = await makeProduct({ sku, isActive: false, rows: [{ site: one, price: 166 }] })
  const live = await makeProduct({ sku, rows: [{ site: one, price: 166 }] })

  const res = await patchProducts(await signInAs(false), {
    edits: [{ sku, site: one.slug, field: 'price', value: 180 }],
  })

  expect(res.status).toBe(200)
  const body = (await res.json()) as { products: Row[] }
  expect(body.products.map(p => p.sku)).toEqual([sku])
  expect(sitePart(body.products[0]!, one.slug).price).toBe(180)
  expect(await storedPriceById(live.id, one.id)).toBe(180)
  expect(await storedPriceById(deleted.id, one.id)).toBe(166)
})
