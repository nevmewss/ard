import { randomInt, randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { eq, sql } from 'drizzle-orm'
import sharp from 'sharp'
import { afterAll, expect, test, vi } from 'vitest'
import type { AdminCard, AdminCardOptions, AdminCardUpdate } from '@limans/contracts/admin-product-card'
import { createAccount } from '../src/admin/accounts.ts'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { env } from '../src/env.ts'
import {
  adminJournal,
  aromaGroups,
  brands,
  images,
  productAromaGroups,
  products,
  sections,
  siteProducts,
  sites,
} from '../src/db/schema.ts'

// the feed of stock.test.ts on the default port lists no SKU of these tests, and a new SKU the feed lacks is 409 (PC-22)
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

function uniqueIp() {
  return `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`
}

async function signInAs(isOwner: boolean, name = 'Влад') {
  const login = `u${uid()}`
  const created = await createAccount({ login, name, password: PASSWORD, isOwner })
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
  return { login, name, token: line.split(';')[0]!.slice('admin_session='.length) }
}

function call(method: string, path: string, token: string | undefined, body?: unknown) {
  const headers: Record<string, string> = {}
  if (token !== undefined) {
    headers.Cookie = `admin_session=${token}`
  }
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

type Response = { product: AdminCard; options: AdminCardOptions }
type SiteBody = AdminCardUpdate['sites'][number]

// The example world of the spec. s-two is created before s-one, sec-b before sec-a, Lanvin before Chanel, so the id order differs from the order by slug, title and body.
// PC1: s-one published at 166, s-two hidden at 180, no row on any other site of the shared database.
async function makeWorld(input: { description?: string } = {}) {
  const u = uid()
  const sTwo = { slug: `s-two-${u}` }
  const sOne = { slug: `s-one-${u}` }
  const sTwoId = firstId(await db.insert(sites).values({ slug: sTwo.slug, title: sTwo.slug }).returning())
  const sOneId = firstId(await db.insert(sites).values({ slug: sOne.slug, title: sOne.slug }).returning())
  const secB = { slug: `sec-b-${u}`, title: 'Розділ Б' }
  const secA = { slug: `sec-a-${u}`, title: 'Розділ А' }
  firstId(await db.insert(sections).values(secB).returning())
  const secAId = firstId(await db.insert(sections).values(secA).returning())
  const lanvin = `Lanvin ${u}`
  const chanel = `Chanel ${u}`
  firstId(await db.insert(brands).values({ title: lanvin }).returning())
  const chanelId = firstId(await db.insert(brands).values({ title: chanel }).returning())
  const gOne = `g-one-${u}`
  const gTwo = `g-two-${u}`
  const gThree = `g-three-${u}`
  const gOneId = firstId(await db.insert(aromaGroups).values({ title: gOne }).returning())
  const gTwoId = firstId(await db.insert(aromaGroups).values({ title: gTwo }).returning())
  firstId(await db.insert(aromaGroups).values({ title: gThree }).returning())
  const sku = `PC${u}`
  const productId = firstId(
    await db
      .insert(products)
      .values({
        sku,
        sectionId: secAId,
        title: 'Парфуми №1',
        brandId: chanelId,
        descriptionHtml: input.description ?? '<p>A</p>',
        isTop: false,
      })
      .returning()
  )
  await db.insert(productAromaGroups).values({ productId, aromaGroupId: gTwoId })
  await db.insert(productAromaGroups).values({ productId, aromaGroupId: gOneId })
  await db.insert(siteProducts).values({ siteId: sOneId, productId, price: 166 })
  await db.insert(siteProducts).values({ siteId: sTwoId, productId, price: 180 })
  return {
    u,
    sku,
    productId,
    secAId,
    chanelId,
    sOne: { ...sOne, id: sOneId },
    sTwo: { ...sTwo, id: sTwoId },
    secA,
    secB,
    chanel,
    lanvin,
    gOne,
    gTwo,
    gThree,
  }
}

type World = Awaited<ReturnType<typeof makeWorld>>

function siteBody(slug: string, price: number): SiteBody {
  return { site: slug, price }
}

// the sites go in the order s-one, s-two, not in the order of id
function defaultSites(w: World): SiteBody[] {
  return [siteBody(w.sOne.slug, 166), siteBody(w.sTwo.slug, 180)]
}

function defaultBody(w: World, description = '<p>A</p>'): AdminCardUpdate {
  return {
    sku: w.sku,
    title: 'Парфуми №1',
    section: w.secA.slug,
    brand: w.chanel,
    aromaGroups: [w.gOne, w.gTwo],
    descriptionHtml: description,
    isTop: false,
    sites: defaultSites(w),
  }
}

function omit(obj: object, key: string) {
  return Object.fromEntries(Object.entries(obj).filter(([k]) => k !== key))
}

async function getCard(token: string | undefined, sku: string) {
  return call('GET', `/admin/products/${encodeURIComponent(sku)}`, token)
}

async function cardOf(sku: string): Promise<Response> {
  const res = await getCard((await signInAs(false)).token, sku)
  expect(res.status).toBe(200)
  return (await res.json()) as Response
}

function patch(token: string | undefined, sku: string, body: unknown) {
  return call('PATCH', `/admin/products/${encodeURIComponent(sku)}`, token, body)
}

function del(token: string | undefined, sku: string) {
  return call('DELETE', `/admin/products/${encodeURIComponent(sku)}`, token)
}

function siteOf(card: AdminCard, slug: string) {
  const found = card.sites.find(s => s.site === slug)
  if (!found) {
    throw new Error(`site ${slug} is not in the card`)
  }
  return found
}

async function journalOf(sku: string) {
  return db
    .select()
    .from(adminJournal)
    .where(sql`${adminJournal.products} @> ${JSON.stringify([{ sku }])}::jsonb`)
    .orderBy(adminJournal.id)
}

async function storedDescription(sku: string) {
  const [row] = await db.select({ d: products.descriptionHtml }).from(products).where(eq(products.sku, sku))
  return row!.d
}

async function storedPrice(productId: number, siteId: number) {
  const [row] = await db
    .select({ price: siteProducts.price })
    .from(siteProducts)
    .where(sql`${siteProducts.productId} = ${productId} and ${siteProducts.siteId} = ${siteId}`)
  return row!.price
}

async function siteRowCount(productId: number) {
  return (await db.select().from(siteProducts).where(eq(siteProducts.productId, productId))).length
}

// PC-1

test.each([
  { who: 'a manager', isOwner: false },
  { who: 'an owner', isOwner: true },
])('PC-1 $who with a live session reads and saves the card', async ({ isOwner }) => {
  const w = await makeWorld()
  const actor = await signInAs(isOwner)

  const got = await getCard(actor.token, w.sku)
  const saved = await patch(actor.token, w.sku, defaultBody(w))

  expect(got.status).toBe(200)
  expect(saved.status).toBe(200)
})

test('PC-1 without a session every card route is 401 unauthorized and the product is untouched', async () => {
  const w = await makeWorld()
  const responses = [
    await getCard(undefined, w.sku),
    await patch(undefined, w.sku, { ...defaultBody(w), title: 'Змінено' }),
    await call('POST', '/admin/products', undefined, { ...defaultBody(w), sku: `N${uid()}` }),
    await del(undefined, w.sku),
    await call('GET', `/admin/opencart?sku=${encodeURIComponent(w.sku)}`, undefined),
  ]

  for (const res of responses) {
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'unauthorized' })
  }
  const [row] = await db.select().from(products).where(eq(products.sku, w.sku))
  expect(row).toMatchObject({ title: 'Парфуми №1', isActive: true })
  expect(await journalOf(w.sku)).toEqual([])
})

// PC-2

test('PC-2 an unknown article is 404 not_found for GET and PATCH', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const missing = `NO${uid()}`

  const got = await getCard(actor.token, missing)
  const saved = await patch(actor.token, missing, defaultBody(w))

  expect(got.status).toBe(404)
  expect(await got.json()).toEqual({ error: 'not_found' })
  expect(saved.status).toBe(404)
  expect(await saved.json()).toEqual({ error: 'not_found' })
})

async function extraProduct(w: World, input: { sku: string; title?: string; isActive?: boolean }) {
  return firstId(
    await db
      .insert(products)
      .values({
        sku: input.sku,
        sectionId: w.secAId,
        title: input.title ?? `Інший ${uid()}`,
        brandId: w.chanelId,
        descriptionHtml: '<p>x</p>',
        isActive: input.isActive ?? true,
      })
      .returning()
  )
}

async function rowsOf(sku: string) {
  return db.select().from(products).where(eq(products.sku, sku))
}

test('PC-2 a deleted product is 404 not_found for GET, PATCH and DELETE and stays as it was', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const gone = `PC3-${uid()}`
  const goneId = await extraProduct(w, { sku: gone, title: 'Видалений', isActive: false })
  await db.insert(siteProducts).values({ siteId: w.sOne.id, productId: goneId, price: 150 })

  const got = await getCard(actor.token, gone)
  const saved = await patch(actor.token, gone, {
    ...defaultBody(w),
    sku: gone,
    sites: [siteBody(w.sOne.slug, 180), siteBody(w.sTwo.slug, 180)],
  })
  const deleted = await del(actor.token, gone)

  for (const res of [got, saved, deleted]) {
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'not_found' })
  }
  expect(await rowsOf(gone)).toMatchObject([{ title: 'Видалений', isActive: false }])
  expect(await storedPrice(goneId, w.sOne.id)).toBe(150)
  expect(await journalOf(gone)).toEqual([])
})

// PC-23

test('PC-23 the product carries the common values and no price keys', async () => {
  const w = await makeWorld()

  const { product } = await cardOf(w.sku)

  expect(product).toMatchObject({
    sku: w.sku,
    title: 'Парфуми №1',
    section: w.secA.slug,
    brand: w.chanel,
    aromaGroups: [w.gOne, w.gTwo],
    descriptionHtml: '<p>A</p>',
    isTop: false,
  })
  expect(Object.keys(product)).not.toContain('price')
  expect(Object.keys(product)).not.toContain('oldPrice')
})

test('PC-23 sites are exactly the rows of the product in sites.id order with price and photo only', async () => {
  const w = await makeWorld()
  await makeWorld()

  const { product } = await cardOf(w.sku)

  expect(product.sites).toEqual([
    { site: w.sTwo.slug, price: 180, photo: null },
    { site: w.sOne.slug, price: 166, photo: null },
  ])
})

// PC-4

test('PC-4 options list every section, brand and aroma group in id order, including unused ones', async () => {
  const w = await makeWorld()
  const empty = { slug: `sec-empty-${uid()}`, title: 'Порожній' }
  await db.insert(sections).values(empty)

  const { options } = await cardOf(w.sku)

  const slugs = options.sections.map(s => s.slug)
  expect(slugs.filter(s => [w.secA.slug, w.secB.slug, empty.slug].includes(s))).toEqual([
    w.secB.slug,
    w.secA.slug,
    empty.slug,
  ])
  expect(options.sections).toContainEqual({ slug: w.secA.slug, title: 'Розділ А' })
  expect(options.sections).toContainEqual({ slug: w.secB.slug, title: 'Розділ Б' })
  expect(options.sections).toContainEqual({ slug: empty.slug, title: 'Порожній' })
  expect(options.brands.filter(b => [w.chanel, w.lanvin].includes(b))).toEqual([w.lanvin, w.chanel])
  expect(options.aromaGroups.filter(g => [w.gOne, w.gTwo, w.gThree].includes(g))).toEqual([w.gOne, w.gTwo, w.gThree])
})

// PC-5

test('PC-5 the title is trimmed, section by slug, brand and groups by title ignoring case, groups replaced and deduplicated', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await patch(actor.token, w.sku, {
    ...defaultBody(w),
    title: '  Парфуми №2 ',
    section: w.secB.slug,
    brand: w.lanvin.toLowerCase(),
    aromaGroups: [w.gThree.toUpperCase(), w.gThree],
    isTop: true,
  })

  expect(res.status).toBe(200)
  const expected = {
    sku: w.sku,
    title: 'Парфуми №2',
    section: w.secB.slug,
    brand: w.lanvin,
    aromaGroups: [w.gThree],
    isTop: true,
  }
  expect(((await res.json()) as Response).product).toMatchObject(expected)
  expect((await cardOf(w.sku)).product).toMatchObject(expected)
})

test('PC-5 each site row is found by its slug, not by its place in the body, and takes only its own values', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await patch(actor.token, w.sku, {
    ...defaultBody(w),
    sites: [siteBody(w.sOne.slug, 190), siteBody(w.sTwo.slug, 180)],
  })

  expect(res.status).toBe(200)
  const want = [
    { site: w.sTwo.slug, price: 180, photo: null },
    { site: w.sOne.slug, price: 190, photo: null },
  ]
  expect(((await res.json()) as Response).product.sites).toEqual(want)
  expect((await cardOf(w.sku)).product.sites).toEqual(want)
})

// PC-6

test('PC-6 the description is cleaned before it is saved', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await patch(actor.token, w.sku, defaultBody(w, '<p>A<script>x</script></p>'))

  expect(res.status).toBe(200)
  expect((await cardOf(w.sku)).product.descriptionHtml).toBe('<p>A</p>')
  expect(await storedDescription(w.sku)).toBe('<p>A</p>')
})

// PC-21

test.each([
  { name: 'placeholders stay raw in the base, the PATCH answer and the GET answer', text: '<p>Масла - {масла}%</p>' },
  { name: 'a hand-typed number is saved as written and no placeholder is forced', text: '<p>Масла - 40%</p>' },
])('PC-21 $name', async ({ text }) => {
  const w = await makeWorld({ description: text })
  const actor = await signInAs(false)

  const saved = await patch(actor.token, w.sku, defaultBody(w, text))
  const got = await getCard(actor.token, w.sku)

  expect(saved.status).toBe(200)
  expect(((await saved.json()) as Response).product.descriptionHtml).toBe(text)
  expect(((await got.json()) as Response).product.descriptionHtml).toBe(text)
  expect(await storedDescription(w.sku)).toBe(text)
})

// PC-8

const bad: { name: string; field: string; change: (w: World) => Partial<AdminCardUpdate> }[] = [
  { name: 'a title of spaces', field: 'title', change: () => ({ title: '   ' }) },
  { name: 'a title of 201 characters', field: 'title', change: () => ({ title: 'я'.repeat(201) }) },
  { name: 'an unknown section slug', field: 'section', change: () => ({ section: 'no-such' }) },
  { name: 'a brand of spaces', field: 'brand', change: () => ({ brand: '   ' }) },
]

test.each(bad)('PC-8 $name is 400 invalid_card with the field, nothing saved and no journal entry', async row => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const before = await cardOf(w.sku)

  const res = await patch(actor.token, w.sku, {
    ...defaultBody(w),
    // a valid part next to the bad one must not be saved either
    isTop: true,
    ...row.change(w),
  })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_card', field: row.field })
  expect((await cardOf(w.sku)).product).toEqual(before.product)
  expect(await journalOf(w.sku)).toEqual([])
})

async function groupRows(title: string) {
  return db.select().from(aromaGroups).where(eq(aromaGroups.title, title))
}

async function brandRows(title: string) {
  return db.select().from(brands).where(eq(brands.title, title))
}

test('PC-8 an unknown aroma group from a manager is 400 aromaGroups, groups unchanged and the group not created', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)
  const unknown = `Нема такої ${uid()}`
  const before = await cardOf(w.sku)

  const res = await patch(manager.token, w.sku, { ...defaultBody(w), aromaGroups: [w.gOne, unknown] })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_card', field: 'aromaGroups' })
  expect((await cardOf(w.sku)).product.aromaGroups).toEqual(before.product.aromaGroups)
  expect(await groupRows(unknown)).toEqual([])
  expect(await journalOf(w.sku)).toEqual([])
})

test.each([
  { name: 'a body without isTop', body: (w: World) => omit(defaultBody(w), 'isTop') },
  { name: 'a body without sku', body: (w: World) => omit(defaultBody(w), 'sku') },
  {
    name: 'a site row without price',
    body: (w: World) => ({
      ...defaultBody(w),
      sites: [omit(siteBody(w.sOne.slug, 166), 'price'), siteBody(w.sTwo.slug, 180)],
    }),
  },
  {
    name: 'a site row with price null',
    body: (w: World) => ({
      ...defaultBody(w),
      sites: [{ ...siteBody(w.sOne.slug, 166), price: null }, siteBody(w.sTwo.slug, 180)],
    }),
  },
])('PC-8 $name is 400 invalid_request', async row => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await patch(actor.token, w.sku, row.body(w))

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
})

// PC-9

test('PC-9 a save with a difference writes one journal entry with the account and the changes', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false, 'Менеджер')

  const res = await patch(manager.token, w.sku, {
    ...defaultBody(w),
    title: 'Парфуми №2',
    section: w.secB.slug,
    sites: [siteBody(w.sOne.slug, 170), siteBody(w.sTwo.slug, 180)],
  })

  expect(res.status).toBe(200)
  const entries = await journalOf(w.sku)
  expect(entries).toHaveLength(1)
  expect(entries[0]).toMatchObject({
    action: `Изменил товар ${w.sku}`,
    scope: 'none',
    siteId: null,
    login: manager.login,
    name: 'Менеджер',
  })
  expect(entries[0]!.products).toEqual([
    {
      sku: w.sku,
      title: 'Парфуми №2',
      changes: [
        { field: 'раздел', before: 'Розділ А', after: 'Розділ Б' },
        { scope: 'common', field: 'название', before: 'Парфуми №1', after: 'Парфуми №2' },
        { scope: w.sOne.slug, field: 'цена', before: '166', after: '170' },
      ],
    },
  ])
})

test('PC-9 a save without a difference is 200 and writes no journal entry', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await patch(actor.token, w.sku, defaultBody(w))

  expect(res.status).toBe(200)
  expect(await journalOf(w.sku)).toEqual([])
})

test('PC-9 an old description that only differs before cleaning is no difference and the stored value is untouched', async () => {
  const w = await makeWorld({ description: '<p>a<br>b</p>' })
  const actor = await signInAs(false)

  const res = await patch(actor.token, w.sku, defaultBody(w, '<p>a<br>b</p>'))

  expect(res.status).toBe(200)
  expect(await journalOf(w.sku)).toEqual([])
  expect(await storedDescription(w.sku)).toBe('<p>a<br>b</p>')
})

// PC-10

test('PC-10 a manager saving an unknown brand creates it trimmed, links the product, lists it and journals it', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)
  const name = `Нова Марка ${uid()}`

  const res = await patch(manager.token, w.sku, { ...defaultBody(w), brand: `  ${name} ` })

  expect(res.status).toBe(200)
  expect(((await res.json()) as Response).product.brand).toBe(name)
  expect(await brandRows(name)).toHaveLength(1)
  const after = await cardOf(w.sku)
  expect(after.product.brand).toBe(name)
  expect(after.options.brands).toContain(name)
  const entries = await journalOf(w.sku)
  expect(entries).toHaveLength(1)
  expect(entries[0]).toMatchObject({
    action: `Изменил товар ${w.sku}, новый бренд ${name}`,
    products: [{ sku: w.sku, changes: [{ field: 'бренд', before: w.chanel, after: name }] }],
  })
})

test('PC-10 a brand of 101 characters is 400 brand and is not created', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)
  const name = 'м'.repeat(101)

  const res = await patch(manager.token, w.sku, { ...defaultBody(w), brand: name })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_card', field: 'brand' })
  expect(await brandRows(name)).toEqual([])
  expect(await journalOf(w.sku)).toEqual([])
})

// PC-11

test('PC-11 an owner saving unknown groups creates them trimmed in request order and journals them', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const u = uid()
  const first = `Нова група ${u}`
  const second = `Ще одна ${u}`

  const res = await patch(owner.token, w.sku, {
    ...defaultBody(w),
    aromaGroups: [w.gOne, ` ${first} `, second],
  })

  expect(res.status).toBe(200)
  expect(((await res.json()) as Response).product.aromaGroups).toEqual([w.gOne, first, second])
  const after = await cardOf(w.sku)
  expect(after.options.aromaGroups.filter(g => g === first || g === second)).toEqual([first, second])
  const entries = await journalOf(w.sku)
  expect(entries).toHaveLength(1)
  expect(entries[0]!.action).toBe(`Изменил товар ${w.sku}, новые группы ${first}, ${second}`)
})

test('PC-11 the journal action lists the new brand before a single new group', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const u = uid()
  const brand = `Нова Марка ${u}`
  const group = `Нова група ${u}`

  const res = await patch(owner.token, w.sku, {
    ...defaultBody(w),
    brand,
    aromaGroups: [w.gOne, w.gTwo, group],
  })

  expect(res.status).toBe(200)
  const entries = await journalOf(w.sku)
  expect(entries).toHaveLength(1)
  expect(entries[0]!.action).toBe(`Изменил товар ${w.sku}, новый бренд ${brand}, новая группа ${group}`)
})

test('PC-11 a new group of 61 characters from an owner is 400 aromaGroups and is not created', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const name = 'г'.repeat(61)

  const res = await patch(owner.token, w.sku, { ...defaultBody(w), aromaGroups: [w.gOne, name] })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_card', field: 'aromaGroups' })
  expect(await groupRows(name)).toEqual([])
  expect(await journalOf(w.sku)).toEqual([])
})

// PC-24

type PriceChange = { scope: string; field: string; before: string; after: string }

async function changesOf(sku: string) {
  const entries = await journalOf(sku)
  expect(entries).toHaveLength(1)
  return entries[0]!.products[0]!.changes as PriceChange[]
}

test('PC-24 a price is written to the row of its site only and journaled as one price line', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await patch(actor.token, w.sku, {
    ...defaultBody(w),
    sites: [siteBody(w.sOne.slug, 190), siteBody(w.sTwo.slug, 180)],
  })

  expect(res.status).toBe(200)
  const { product } = (await res.json()) as Response
  expect(siteOf(product, w.sOne.slug).price).toBe(190)
  expect(siteOf(product, w.sTwo.slug).price).toBe(180)
  expect(siteOf((await cardOf(w.sku)).product, w.sOne.slug).price).toBe(190)
  expect(await changesOf(w.sku)).toEqual([{ scope: w.sOne.slug, field: 'цена', before: '166', after: '190' }])
})

test('PC-24 price lines of two sites come in the order of sites.id, not of the body', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await patch(actor.token, w.sku, {
    ...defaultBody(w),
    sites: [siteBody(w.sOne.slug, 170), siteBody(w.sTwo.slug, 175)],
  })

  expect(res.status).toBe(200)
  expect(await storedPrice(w.productId, w.sOne.id)).toBe(170)
  expect(await storedPrice(w.productId, w.sTwo.id)).toBe(175)
  expect(await changesOf(w.sku)).toEqual([
    { scope: w.sTwo.slug, field: 'цена', before: '180', after: '175' },
    { scope: w.sOne.slug, field: 'цена', before: '166', after: '170' },
  ])
})

const badNumbers: { name: string; sites: (w: World) => unknown[] }[] = [
  { name: 'a fractional price', sites: w => [siteBody(w.sOne.slug, 1.5), siteBody(w.sTwo.slug, 180)] },
  {
    name: 'a price above 1000000',
    sites: w => [siteBody(w.sOne.slug, 166), siteBody(w.sTwo.slug, 1000001)],
  },
  {
    name: 'a price below -1000000',
    sites: w => [siteBody(w.sOne.slug, 166), siteBody(w.sTwo.slug, -1000001)],
  },
  {
    name: 'a null price',
    sites: w => [siteBody(w.sOne.slug, 166), { ...siteBody(w.sTwo.slug, 180), price: null }],
  },
  {
    name: 'a missing price',
    sites: w => [siteBody(w.sOne.slug, 166), omit(siteBody(w.sTwo.slug, 180), 'price')],
  },
]

test.each(badNumbers)('PC-24 $name is 400 invalid_request and nothing is saved', async row => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const before = await cardOf(w.sku)

  const res = await patch(actor.token, w.sku, { ...defaultBody(w), sites: row.sites(w) })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect((await cardOf(w.sku)).product).toEqual(before.product)
})

test('PC-24 a price of exactly 1000000 is accepted', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await patch(actor.token, w.sku, {
    ...defaultBody(w),
    sites: [siteBody(w.sOne.slug, 1000000), siteBody(w.sTwo.slug, 180)],
  })

  expect(res.status).toBe(200)
  expect(await storedPrice(w.productId, w.sOne.id)).toBe(1000000)
})

// PC-25

test.each([
  { name: 'the first site with price 0', sOne: 0, sTwo: 180 },
  { name: 'the second site with price -3', sOne: 166, sTwo: -3 },
])('PC-25 $name is 400 invalid_card prices, nothing saved and no journal entry', async ({ sOne, sTwo }) => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const before = await cardOf(w.sku)

  const res = await patch(actor.token, w.sku, {
    ...defaultBody(w),
    isTop: true,
    sites: [siteBody(w.sOne.slug, sOne), siteBody(w.sTwo.slug, sTwo)],
  })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_card', field: 'prices' })
  expect((await cardOf(w.sku)).product).toEqual(before.product)
  expect(await journalOf(w.sku)).toEqual([])
})

test('PC-25 the lowest price 1 and a high price 100000 are saved', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await patch(actor.token, w.sku, {
    ...defaultBody(w),
    sites: [siteBody(w.sOne.slug, 1), siteBody(w.sTwo.slug, 100000)],
  })

  expect(res.status).toBe(200)
  expect(await storedPrice(w.productId, w.sOne.id)).toBe(1)
  expect(await storedPrice(w.productId, w.sTwo.id)).toBe(100000)
})

// PC-28

test.each([
  { name: 'a body without s-two', sites: (w: World) => [siteBody(w.sOne.slug, 166)] },
  {
    name: 'one site twice and s-two missing, the same count as the rows of the product',
    sites: (w: World) => [siteBody(w.sOne.slug, 166), siteBody(w.sOne.slug, 166)],
  },
  {
    name: 'one site twice next to all sites of the product',
    sites: (w: World) => [siteBody(w.sOne.slug, 170), siteBody(w.sOne.slug, 190), siteBody(w.sTwo.slug, 180)],
  },
  {
    name: 'an unknown slug next to all sites of the product',
    sites: (w: World) => [...defaultSites(w), siteBody(`no-site-${w.u}`, 100)],
  },
  {
    name: 'an unknown slug instead of s-two, the same count as the rows of the product',
    sites: (w: World) => [siteBody(w.sOne.slug, 170), siteBody(`no-site-${w.u}`, 180)],
  },
])('PC-28 $name is 400 invalid_card sites and nothing is saved', async row => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const before = await cardOf(w.sku)

  const res = await patch(actor.token, w.sku, { ...defaultBody(w), sites: row.sites(w) })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_card', field: 'sites' })
  expect((await cardOf(w.sku)).product).toEqual(before.product)
  expect(await journalOf(w.sku)).toEqual([])
})

test('PC-28 a site that exists in the table but where the product has no row is 400 sites and the row is not created', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const free = firstId(
    await db
      .insert(sites)
      .values({ slug: `s-x-${w.u}`, title: 'x' })
      .returning()
  )

  const res = await patch(actor.token, w.sku, {
    ...defaultBody(w),
    sites: [...defaultSites(w), siteBody(`s-x-${w.u}`, 100)],
  })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_card', field: 'sites' })
  expect(await siteRowCount(w.productId)).toBe(2)
  expect(
    await db
      .select()
      .from(siteProducts)
      .where(sql`${siteProducts.productId} = ${w.productId} and ${siteProducts.siteId} = ${free}`)
  ).toEqual([])
})

test('PC-28 an existing foreign site instead of s-two, the same count as the rows of the product, is 400 sites and nothing is saved or created', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const before = await cardOf(w.sku)
  const free = firstId(
    await db
      .insert(sites)
      .values({ slug: `s-x-${w.u}`, title: 'x' })
      .returning()
  )

  const res = await patch(actor.token, w.sku, {
    ...defaultBody(w),
    sites: [siteBody(w.sOne.slug, 170), siteBody(`s-x-${w.u}`, 180)],
  })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_card', field: 'sites' })
  expect((await cardOf(w.sku)).product).toEqual(before.product)
  expect(await journalOf(w.sku)).toEqual([])
  expect(await siteRowCount(w.productId)).toBe(2)
  expect(
    await db
      .select()
      .from(siteProducts)
      .where(sql`${siteProducts.productId} = ${w.productId} and ${siteProducts.siteId} = ${free}`)
  ).toEqual([])
})

// PC-27

async function addPricedProduct(
  sectionId: number,
  brandId: number,
  rows: { siteId: number; price: number }[],
  isActive = true
) {
  const productId = firstId(
    await db
      .insert(products)
      .values({ sku: `M${uid()}`, sectionId, title: 'Медіана', brandId, descriptionHtml: '<p>x</p>', isActive })
      .returning()
  )
  for (const row of rows) {
    await db.insert(siteProducts).values({ siteId: row.siteId, productId, price: row.price })
  }
}

test('PC-27 the median of a section per site counts live products and not deleted ones, and one site does not affect another', async () => {
  const w = await makeWorld()
  const sec = firstId(
    await db
      .insert(sections)
      .values({ slug: `sec-m-${w.u}`, title: 'Медіани' })
      .returning()
  )
  const one = w.sOne.id
  const two = w.sTwo.id
  await addPricedProduct(sec, w.chanelId, [
    { siteId: one, price: 100 },
    { siteId: two, price: 200 },
  ])
  await addPricedProduct(sec, w.chanelId, [
    { siteId: one, price: 400 },
    { siteId: two, price: 200 },
  ])
  await addPricedProduct(sec, w.chanelId, [
    { siteId: one, price: 110 },
    { siteId: two, price: 200 },
  ])
  await addPricedProduct(sec, w.chanelId, [
    { siteId: one, price: 120 },
    { siteId: two, price: 300 },
  ])
  await addPricedProduct(sec, w.chanelId, [{ siteId: one, price: 9999 }], false)

  const { options } = await cardOf(w.sku)

  expect(options.sectionMedians[w.sOne.slug]![`sec-m-${w.u}`]).toBe(115)
  expect(options.sectionMedians[w.sTwo.slug]![`sec-m-${w.u}`]).toBe(200)
})

test('PC-27 a section without products has no key at any site', async () => {
  const w = await makeWorld()
  const empty = { slug: `sec-empty-${uid()}`, title: 'Порожній' }
  await db.insert(sections).values(empty)

  const { options } = await cardOf(w.sku)

  for (const perSite of Object.values(options.sectionMedians)) {
    expect(Object.keys(perSite)).not.toContain(empty.slug)
  }
})

test('PC-27 a site without a single price has no key, not an empty object', async () => {
  const w = await makeWorld()
  const empty = `s-empty-${w.u}`
  await db.insert(sites).values({ slug: empty, title: empty })

  const { options } = await cardOf(w.sku)

  expect(Object.keys(options.sectionMedians)).not.toContain(empty)
})

// PC-14

test('PC-14 a new SKU is trimmed, the card moves to it and the journal names both', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const next = `${w.sku}-new`

  const res = await patch(actor.token, w.sku, { ...defaultBody(w), sku: ` ${next} ` })

  expect(res.status).toBe(200)
  expect(((await res.json()) as Response).product.sku).toBe(next)
  expect((await getCard(actor.token, next)).status).toBe(200)
  expect((await getCard(actor.token, w.sku)).status).toBe(404)
  const entries = await journalOf(next)
  expect(entries).toHaveLength(1)
  expect(entries[0]).toMatchObject({ action: `Изменил товар ${next}, был артикул ${w.sku}` })
  expect(entries[0]!.products[0]!.sku).toBe(next)
  expect(entries[0]!.products[0]!.changes[0]).toMatchObject({ field: 'артикул', before: w.sku, after: next })
})

test('PC-14 the SKU of another active product is 409 sku_taken with its title and nothing is saved', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const other = `PC2-${uid()}`
  await extraProduct(w, { sku: other, title: 'Друге' })

  const res = await patch(actor.token, w.sku, { ...defaultBody(w), sku: other, title: 'Змінено' })

  expect(res.status).toBe(409)
  expect(await res.json()).toEqual({ error: 'sku_taken', title: 'Друге' })
  expect((await cardOf(w.sku)).product.title).toBe('Парфуми №1')
  expect(await journalOf(w.sku)).toEqual([])
})

test('PC-14 the SKU of a deleted product can be taken', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const gone = `PC3-${uid()}`
  await extraProduct(w, { sku: gone, isActive: false })

  const res = await patch(actor.token, w.sku, { ...defaultBody(w), sku: gone })

  expect(res.status).toBe(200)
  expect(((await res.json()) as Response).product.sku).toBe(gone)
})

test('PC-14 a SKU of exactly 32 characters is accepted', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const next = `S${uid()}`.padEnd(32, 'X')

  const res = await patch(actor.token, w.sku, { ...defaultBody(w), sku: next })

  expect(res.status).toBe(200)
  expect(((await res.json()) as Response).product.sku).toBe(next)
})

test.each([
  { name: 'a SKU with a space inside', sku: () => `PC ${uid()}` },
  { name: 'a SKU of spaces', sku: () => '   ' },
  { name: 'a SKU of 33 characters', sku: () => 'A'.repeat(33) },
])('PC-14 $name is 400 invalid_card sku and the product keeps its SKU', async row => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await patch(actor.token, w.sku, { ...defaultBody(w), sku: row.sku(), title: 'Змінено' })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_card', field: 'sku' })
  expect((await cardOf(w.sku)).product.title).toBe('Парфуми №1')
  expect(await journalOf(w.sku)).toEqual([])
})

// PC-16

test('PC-16 a manager deletes a product softly and the journal records it', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)

  const res = await del(manager.token, w.sku)

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ ok: true })
  expect((await getCard(manager.token, w.sku)).status).toBe(404)
  expect(await rowsOf(w.sku)).toMatchObject([{ isActive: false, title: 'Парфуми №1' }])
  expect(await storedPrice(w.productId, w.sOne.id)).toBe(166)
  expect(await storedPrice(w.productId, w.sTwo.id)).toBe(180)
  const entries = await journalOf(w.sku)
  expect(entries).toHaveLength(1)
  expect(entries[0]!.action).toBe(`Удалил товар ${w.sku} - Парфуми №1`)
  expect(entries[0]!.products).toEqual([{ sku: w.sku, title: 'Парфуми №1', changes: [] }])
})

test('PC-16 deleting twice is 404 the second time', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const first = await del(actor.token, w.sku)
  const second = await del(actor.token, w.sku)

  expect(first.status).toBe(200)
  expect(second.status).toBe(404)
})

// PC-18, PC-19

const HASH = 'aaaaaaaaaaaa'

async function putPhotoFiles(path: string, size = { width: 100, height: 50 }, folders = ['original', '360']) {
  const bytes = await sharp({
    create: { width: size.width, height: size.height, channels: 3, background: '#336699' },
  })
    .webp()
    .toBuffer()
  for (const folder of folders) {
    const file = join(env.IMAGES_DIR, folder, path)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, bytes)
  }
}

async function imageRows(productId: number) {
  return db.select().from(images).where(eq(images.productId, productId))
}

function sitesWithPhoto(w: World, photoOfOne: string | null): SiteBody[] {
  return [{ ...siteBody(w.sOne.slug, 166), photo: photoOfOne }, siteBody(w.sTwo.slug, 180)]
}

test('PC-18 GET returns the common photo path and the own path of a site, null for a site without its own row', async () => {
  const w = await makeWorld()
  const common = `${w.sku}-${w.productId}.jpg`
  const own = `${w.sOne.slug}/${w.sku}-${w.productId}.webp`
  await db.insert(images).values({ productId: w.productId, siteId: null, path: common, width: 10, height: 10 })
  await db.insert(images).values({ productId: w.productId, siteId: w.sOne.id, path: own, width: 10, height: 10 })

  const { product } = await cardOf(w.sku)

  expect(product.photo).toBe(common)
  expect(siteOf(product, w.sOne.slug).photo).toBe(own)
  expect(siteOf(product, w.sTwo.slug).photo).toBeNull()
})

test('PC-18 a product without image rows has photo null on the common side and on every site', async () => {
  const w = await makeWorld()

  const { product } = await cardOf(w.sku)

  expect(product.photo).toBeNull()
  expect(siteOf(product, w.sOne.slug).photo).toBeNull()
  expect(siteOf(product, w.sTwo.slug).photo).toBeNull()
})

test('PC-19 a common photo path is linked with the size of its original file and journaled', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const path = `${w.sku}-${w.productId}-${HASH}.webp`
  await putPhotoFiles(path, { width: 120, height: 80 })

  const res = await patch(actor.token, w.sku, { ...defaultBody(w), photo: path })

  expect(res.status).toBe(200)
  expect(((await res.json()) as Response).product.photo).toBe(path)
  expect(await imageRows(w.productId)).toMatchObject([{ siteId: null, path, width: 120, height: 80 }])
  const entries = await journalOf(w.sku)
  expect(entries).toHaveLength(1)
  expect(entries[0]!.products[0]!.changes).toEqual([{ scope: 'common', field: 'фото', before: '-', after: path }])
})

test('PC-19 a site photo path creates the site row and leaves the common row alone', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const common = `${w.sku}-${w.productId}.jpg`
  const own = `${w.sOne.slug}/${w.sku}-${w.productId}-${HASH}.webp`
  await db.insert(images).values({ productId: w.productId, siteId: null, path: common, width: 7, height: 9 })
  await putPhotoFiles(own, { width: 60, height: 90 })

  const res = await patch(actor.token, w.sku, { ...defaultBody(w), photo: common, sites: sitesWithPhoto(w, own) })

  expect(res.status).toBe(200)
  const rows = await imageRows(w.productId)
  expect(rows).toHaveLength(2)
  expect(rows.find(r => r.siteId === null)).toMatchObject({ path: common, width: 7, height: 9 })
  expect(rows.find(r => r.siteId === w.sOne.id)).toMatchObject({ path: own, width: 60, height: 90 })
  const { product } = await cardOf(w.sku)
  expect(product.photo).toBe(common)
  expect(siteOf(product, w.sOne.slug).photo).toBe(own)
})

test('PC-19 photo null on a site removes its own row and the common photo stays', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const common = `${w.sku}-${w.productId}.jpg`
  await db.insert(images).values({ productId: w.productId, siteId: null, path: common, width: 7, height: 9 })
  await db.insert(images).values({
    productId: w.productId,
    siteId: w.sOne.id,
    path: `${w.sOne.slug}/${w.sku}-${w.productId}.webp`,
    width: 1,
    height: 1,
  })

  const res = await patch(actor.token, w.sku, { ...defaultBody(w), sites: sitesWithPhoto(w, null) })

  expect(res.status).toBe(200)
  expect(await imageRows(w.productId)).toMatchObject([{ siteId: null, path: common }])
  const { product } = await cardOf(w.sku)
  expect(product.photo).toBe(common)
  expect(siteOf(product, w.sOne.slug).photo).toBeNull()
})

test('PC-19 photo null on the common side removes the common row', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  await db
    .insert(images)
    .values({ productId: w.productId, siteId: null, path: `${w.sku}-${w.productId}.jpg`, width: 7, height: 9 })

  const res = await patch(actor.token, w.sku, { ...defaultBody(w), photo: null })

  expect(res.status).toBe(200)
  expect(await imageRows(w.productId)).toEqual([])
})

test('PC-19 without photo fields every photo stays and nothing is journaled', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const common = `${w.sku}-${w.productId}.jpg`
  const own = `${w.sTwo.slug}/${w.sku}-${w.productId}.webp`
  await db.insert(images).values({ productId: w.productId, siteId: null, path: common, width: 7, height: 9 })
  await db.insert(images).values({ productId: w.productId, siteId: w.sTwo.id, path: own, width: 3, height: 4 })

  const res = await patch(actor.token, w.sku, defaultBody(w))

  expect(res.status).toBe(200)
  const { product } = await cardOf(w.sku)
  expect(product.photo).toBe(common)
  expect(siteOf(product, w.sTwo.slug).photo).toBe(own)
  expect(await journalOf(w.sku)).toEqual([])
})

test('PC-19 a path built for another product is invalid_card photo and nothing else is saved', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const foreign = `${w.sku}-${w.productId + 1000000}-${HASH}.webp`
  await putPhotoFiles(foreign)

  const res = await patch(actor.token, w.sku, { ...defaultBody(w), title: 'Нова назва', photo: foreign })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_card', field: 'photo' })
  expect((await cardOf(w.sku)).product.title).toBe('Парфуми №1')
  expect(await imageRows(w.productId)).toEqual([])
  expect(await journalOf(w.sku)).toEqual([])
})

test.each([
  { name: 'without a copy in 360', folders: ['original'] },
  { name: 'without a copy in original', folders: ['360'] },
])('PC-19 a path of this product $name is invalid_card photo', async ({ folders }) => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const path = `${w.sku}-${w.productId}-${HASH}.webp`
  await putPhotoFiles(path, { width: 10, height: 10 }, folders)

  const res = await patch(actor.token, w.sku, { ...defaultBody(w), photo: path })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_card', field: 'photo' })
  expect(await imageRows(w.productId)).toEqual([])
})

test('PC-19 a site folder path on the common side is invalid_card photo', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const path = `${w.sOne.slug}/${w.sku}-${w.productId}-${HASH}.webp`
  await putPhotoFiles(path)

  const res = await patch(actor.token, w.sku, { ...defaultBody(w), photo: path })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_card', field: 'photo' })
})

test('PC-19 a common path on a site side is invalid_card photo', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const path = `${w.sku}-${w.productId}-${HASH}.webp`
  await putPhotoFiles(path)

  const res = await patch(actor.token, w.sku, { ...defaultBody(w), sites: sitesWithPhoto(w, path) })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_card', field: 'photo' })
})

test('PC-19 the stored path is accepted without checks even outside the path scheme and without files', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  await db
    .insert(images)
    .values({ productId: w.productId, siteId: null, path: `legacy-${w.u}.jpg`, width: 5, height: 6 })

  const res = await patch(actor.token, w.sku, { ...defaultBody(w), photo: `legacy-${w.u}.jpg` })

  expect(res.status).toBe(200)
  expect(await imageRows(w.productId)).toMatchObject([{ path: `legacy-${w.u}.jpg`, width: 5, height: 6 }])
  expect(await journalOf(w.sku)).toEqual([])
})
