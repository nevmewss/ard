import { randomInt, randomUUID } from 'node:crypto'
import { asc, eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { createAccount } from '../src/admin/accounts.ts'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { adminJournal, brands, hitPositions, products, sections } from '../src/db/schema.ts'

const PASSWORD = 'secret-pass-1'

type JournalRow = {
  action: string
  scope: 'none' | 'common' | 'site'
  siteId: number | null
  products: { sku: string; title: string; changes: { field: string; before: string; after: string }[] }[]
}
type World = Awaited<ReturnType<typeof makeWorld>>

let hitsSnapshot: { productId: number; position: number }[] = []
let topSnapshot: number[] = []

beforeAll(async () => {
  hitsSnapshot = await db
    .select({ productId: hitPositions.productId, position: hitPositions.position })
    .from(hitPositions)
  topSnapshot = (await db.select({ id: products.id }).from(products).where(eq(products.isTop, true))).map(r => r.id)
})

afterAll(async () => {
  await db.delete(hitPositions)
  await db.update(products).set({ isTop: false })
  for (const id of topSnapshot) {
    await db.update(products).set({ isTop: true }).where(eq(products.id, id))
  }
  if (hitsSnapshot.length > 0) {
    await db.insert(hitPositions).values(hitsSnapshot)
  }
  await db.$client.end()
})

function uid() {
  return randomUUID().slice(0, 8)
}

function uniqueIp() {
  return `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`
}

async function makeActor(isOwner = false) {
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

function get(token: string | undefined, headers: Record<string, string> = {}) {
  const all = { ...headers }
  if (token !== undefined) {
    all.Cookie = `admin_session=${token}`
  }
  return app.request('/admin/hits', { method: 'GET', headers: all })
}

function putRaw(token: string | undefined, raw: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token !== undefined) {
    headers.Cookie = `admin_session=${token}`
  }
  return app.request('/admin/hits', { method: 'PUT', headers, body: raw })
}

function put(token: string | undefined, body: unknown) {
  return putRaw(token, JSON.stringify(body))
}

async function hitsOf(token: string) {
  const res = await get(token)
  expect(res.status).toBe(200)
  return ((await res.json()) as { hits: string[] }).hits
}

async function saved(token: string, hits: string[]) {
  const res = await put(token, { hits })
  expect(res.status).toBe(200)
  return ((await res.json()) as { hits: string[] }).hits
}

// Starts from an empty order and no top product but the own ones: places are counted among all top products
async function makeWorld(suffixes: string[] = ['p1', 'p2', 'p3']) {
  await db.delete(hitPositions)
  await db.update(products).set({ isTop: false }).where(eq(products.isTop, true))
  const prefix = `h${uid()}`
  const [section] = await db
    .insert(sections)
    .values({ slug: `${prefix}-sec`, title: `${prefix}-sec` })
    .returning()
  const [brand] = await db
    .insert(brands)
    .values({ title: `${prefix}-brand` })
    .returning()
  const sectionId = section!.id
  const brandId = brand!.id

  async function insertProduct(suffix: string, input: { isTop?: boolean; isActive?: boolean } = {}) {
    const sku = `${prefix}-${suffix}`
    const [product] = await db
      .insert(products)
      .values({
        sku,
        sectionId,
        brandId,
        title: `Title ${sku}`,
        descriptionHtml: '<p>x</p>',
        isTop: true,
        ...input,
      })
      .returning()
    return { sku, id: product!.id }
  }

  const skus: string[] = []
  const ids: number[] = []
  for (const suffix of suffixes) {
    const product = await insertProduct(suffix)
    skus.push(product.sku)
    ids.push(product.id)
  }
  return { prefix, skus, ids, insertProduct }
}

// Writes rows of hit_positions directly, place 1 for the first element
async function setRows(rows: { id: number; position?: number }[]) {
  await db.delete(hitPositions)
  await db.insert(hitPositions).values(rows.map((r, i) => ({ productId: r.id, position: r.position ?? i + 1 })))
}

async function rowCount(productId: number) {
  return (await db.select().from(hitPositions).where(eq(hitPositions.productId, productId))).length
}

async function journalOf(login: string) {
  return (await db
    .select({
      action: adminJournal.action,
      scope: adminJournal.scope,
      siteId: adminJournal.siteId,
      products: adminJournal.products,
    })
    .from(adminJournal)
    .where(eq(adminJournal.login, login))
    .orderBy(asc(adminJournal.id))) as JournalRow[]
}

function move(sku: string, before: number, after: number) {
  return {
    sku,
    title: `Title ${sku}`,
    changes: [{ field: 'место в хитах', before: String(before), after: String(after) }],
  }
}

async function makeWorldWithNontop() {
  const w = await makeWorld(['p1', 'p2'])
  const pn = await w.insertProduct('pn', { isTop: false })
  return { ...w, pn }
}

describe('access and reading', () => {
  test('HT-1 reading without a session is 401 unauthorized', async () => {
    const res = await get(undefined)

    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'unauthorized' })
  })

  test('HT-1 saving without a session is 401 unauthorized', async () => {
    const res = await put(undefined, { hits: ['any-sku'] })

    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'unauthorized' })
  })

  test('HT-1 a request with the X-Site header is 404', async () => {
    const res = await get(undefined, { 'X-Site': 'some-site' })

    expect(res.status).toBe(404)
  })

  test.each([
    { who: 'a manager', isOwner: false },
    { who: 'an owner', isOwner: true },
  ])('HT-1 $who reads and saves', async ({ isOwner }) => {
    const w = await makeWorld()
    const actor = await makeActor(isOwner)

    const answer = await saved(actor.token, [w.skus[2]!, w.skus[0]!])

    expect(answer).toEqual([w.skus[2], w.skus[0]])
    expect(await hitsOf(actor.token)).toEqual([w.skus[2], w.skus[0]])
  })

  test('HT-2 the row of a deleted product is not shown', async () => {
    const w = await makeWorld(['p1', 'p2'])
    const gone = await w.insertProduct('px', { isTop: true, isActive: false })
    const actor = await makeActor()
    await setRows([{ id: w.ids[0]! }, { id: gone.id }, { id: w.ids[1]! }])

    expect(await hitsOf(actor.token)).toEqual([w.skus[0], w.skus[1]])
  })

  test('HT-2 rows are read by position, not by insertion order', async () => {
    const w = await makeWorld(['p1', 'p2'])
    const actor = await makeActor()
    await setRows([
      { id: w.ids[0]!, position: 9 },
      { id: w.ids[1]!, position: 5 },
    ])

    expect(await hitsOf(actor.token)).toEqual([w.skus[1], w.skus[0]])
  })

  test('HT-2 a product with isTop false but a row is shown', async () => {
    const w = await makeWorldWithNontop()
    const actor = await makeActor()
    await setRows([{ id: w.ids[0]! }, { id: w.pn.id }])

    expect(await hitsOf(actor.token)).toEqual([w.skus[0], w.pn.sku])
  })
})

describe('saving', () => {
  test('HT-3 products without rows are stored in the sent order', async () => {
    const w = await makeWorld()
    const actor = await makeActor()

    await saved(actor.token, [w.skus[1]!, w.skus[2]!, w.skus[0]!])

    expect(await hitsOf(actor.token)).toEqual([w.skus[1], w.skus[2], w.skus[0]])
  })

  test('HT-3 a product left out of the request keeps its place', async () => {
    const w = await makeWorldWithNontop()
    const actor = await makeActor()
    await setRows([{ id: w.ids[0]! }, { id: w.pn.id }, { id: w.ids[1]! }])

    await saved(actor.token, [w.skus[1]!, w.skus[0]!])

    expect(await hitsOf(actor.token)).toEqual([w.skus[1], w.pn.sku, w.skus[0]])
  })

  test('HT-3 a sent product without a row goes after the places the sent ones held', async () => {
    const w = await makeWorldWithNontop()
    const p3 = await w.insertProduct('p3')
    const actor = await makeActor()
    await setRows([{ id: w.pn.id }, { id: w.ids[0]! }, { id: w.ids[1]! }])

    await saved(actor.token, [w.skus[1]!, p3.sku, w.skus[0]!])

    expect(await hitsOf(actor.token)).toEqual([w.pn.sku, w.skus[1], p3.sku, w.skus[0]])
  })

  test('HT-3 a non-top product can be sent and takes a place', async () => {
    const w = await makeWorldWithNontop()
    const actor = await makeActor()
    await setRows([{ id: w.ids[0]! }, { id: w.ids[1]! }, { id: w.pn.id }])

    const res = await put(actor.token, { hits: [w.pn.sku, w.skus[1]!, w.skus[0]!] })

    expect(res.status).toBe(200)
    expect(await hitsOf(actor.token)).toEqual([w.pn.sku, w.skus[1], w.skus[0]])
  })

  test.each([
    { name: 'an unknown sku', body: (w: World) => ({ hits: [w.skus[1]!, w.skus[0]!, `${w.prefix}-nope`] }) },
    {
      name: 'the sku of a deleted product',
      body: (w: World) => ({ hits: [w.skus[1]!, w.skus[0]!, `${w.prefix}-gone`] }),
    },
    { name: 'a repeated sku', body: (w: World) => ({ hits: [w.skus[1]!, w.skus[1]!] }) },
    { name: 'an empty list', body: () => ({ hits: [] }) },
    { name: 'an empty body object', body: () => ({}) },
    { name: 'the old form with common', body: (w: World) => ({ common: [w.skus[1]!, w.skus[0]!] }) },
    {
      name: 'an extra key sites next to hits',
      body: (w: World) => ({ hits: [w.skus[1]!], sites: { 'some-site': [w.skus[0]!] } }),
    },
    { name: 'hits as a string', body: (w: World) => ({ hits: w.skus[1]! }) },
  ])('HT-4 $name is 400 invalid_request and nothing is written', async ({ body }) => {
    const w = await makeWorld(['p1', 'p2'])
    await w.insertProduct('gone', { isTop: true, isActive: false })
    const actor = await makeActor()
    await setRows([{ id: w.ids[0]! }, { id: w.ids[1]! }])

    const res = await put(actor.token, body(w))

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'invalid_request' })
    expect(await hitsOf(actor.token)).toEqual([w.skus[0], w.skus[1]])
    expect(await journalOf(actor.login)).toEqual([])
  })

  test('HT-4 a body that is not JSON is 400 invalid_request', async () => {
    const w = await makeWorld(['p1', 'p2'])
    const actor = await makeActor()
    await setRows([{ id: w.ids[0]! }, { id: w.ids[1]! }])

    const res = await putRaw(actor.token, '{"hits": [')

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'invalid_request' })
    expect(await hitsOf(actor.token)).toEqual([w.skus[0], w.skus[1]])
  })

  test('HT-5 the answer lists the kept non-top product and equals the next read', async () => {
    const w = await makeWorldWithNontop()
    const actor = await makeActor()
    await setRows([{ id: w.pn.id }, { id: w.ids[0]! }, { id: w.ids[1]! }])

    const res = await put(actor.token, { hits: [w.skus[1]!, w.skus[0]!] })

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toEqual({ hits: [w.pn.sku, w.skus[1], w.skus[0]] })
    expect(body).toEqual({ hits: await hitsOf(actor.token) })
  })
})

describe('journal', () => {
  test('HT-6 a changed order writes one common entry with the moved products in new-place order', async () => {
    const w = await makeWorld()
    const actor = await makeActor()
    await setRows(w.ids.map(id => ({ id })))

    await saved(actor.token, [w.skus[1]!, w.skus[0]!, w.skus[2]!])

    const entries = await journalOf(actor.login)
    expect(entries).toHaveLength(1)
    expect(entries[0]).toEqual({
      action: 'Поменял порядок хитов',
      scope: 'common',
      siteId: null,
      products: [move(w.skus[1]!, 2, 1), move(w.skus[0]!, 1, 2)],
    })
  })

  test('HT-7 non-top and deleted products do not count in the places', async () => {
    const w = await makeWorld(['p1', 'p2'])
    const pn = await w.insertProduct('pn', { isTop: false })
    const px = await w.insertProduct('px', { isTop: true, isActive: false })
    const actor = await makeActor()
    await setRows([{ id: w.ids[0]! }, { id: pn.id }, { id: px.id }, { id: w.ids[1]! }])

    await saved(actor.token, [w.skus[1]!, w.skus[0]!])

    const entries = await journalOf(actor.login)
    expect(entries).toHaveLength(1)
    expect(entries[0]!.products).toEqual([move(w.skus[1]!, 2, 1), move(w.skus[0]!, 1, 2)])
  })

  test('HT-7 a top product without a row is counted after the rows', async () => {
    const w = await makeWorld()
    const actor = await makeActor()
    await setRows([{ id: w.ids[0]! }, { id: w.ids[1]! }])

    await saved(actor.token, [w.skus[2]!, w.skus[0]!, w.skus[1]!])

    const entries = await journalOf(actor.login)
    expect(entries[0]!.products).toEqual([move(w.skus[2]!, 3, 1), move(w.skus[0]!, 1, 2), move(w.skus[1]!, 2, 3)])
  })

  test('HT-7 products without rows are counted by id, not by sku', async () => {
    const w = await makeWorld(['b1', 'b2', 'z3', 'a4'])
    const actor = await makeActor()
    await setRows([{ id: w.ids[0]! }, { id: w.ids[1]! }])
    const [p1, p2, p3, p4] = w.skus as [string, string, string, string]

    await saved(actor.token, [p4, p3, p1, p2])

    const entries = await journalOf(actor.login)
    expect(entries[0]!.products).toEqual([move(p4, 4, 1), move(p3, 3, 2), move(p1, 1, 3), move(p2, 2, 4)])
  })

  test('HT-8 an order that keeps the top order and names a top product without a row writes nothing', async () => {
    const w = await makeWorld()
    const actor = await makeActor()
    await setRows([{ id: w.ids[0]! }, { id: w.ids[1]! }])

    const res = await put(actor.token, { hits: [w.skus[0]!, w.skus[1]!, w.skus[2]!] })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ hits: [w.skus[0], w.skus[1]] })
    expect(await journalOf(actor.login)).toEqual([])
    expect(await hitsOf(actor.token)).toEqual([w.skus[0], w.skus[1]])
    expect(await rowCount(w.ids[2]!)).toBe(0)
  })

  test('HT-8 an order that keeps the top order around a non-top product writes nothing', async () => {
    const w = await makeWorld(['p1', 'p2'])
    const pn = await w.insertProduct('pn', { isTop: false })
    const actor = await makeActor()
    await setRows([{ id: w.ids[0]! }, { id: pn.id }, { id: w.ids[1]! }])

    const res = await put(actor.token, { hits: [w.skus[0]!, w.skus[1]!] })

    expect(res.status).toBe(200)
    expect(await journalOf(actor.login)).toEqual([])
    expect(await hitsOf(actor.token)).toEqual([w.skus[0], pn.sku, w.skus[1]])
  })

  test('HT-8 sending a non-top product in front changes nothing', async () => {
    const w = await makeWorld(['p1'])
    const pn = await w.insertProduct('pn', { isTop: false })
    const actor = await makeActor()
    await setRows([{ id: w.ids[0]! }, { id: pn.id }])

    const res = await put(actor.token, { hits: [pn.sku, w.skus[0]!] })

    expect(res.status).toBe(200)
    expect(await journalOf(actor.login)).toEqual([])
    expect(await hitsOf(actor.token)).toEqual([w.skus[0], pn.sku])
  })
})

describe('concurrency', () => {
  test('HT-9 saves running at once leave exactly one of the sent orders', async () => {
    const w = await makeWorld(['p1', 'p2', 'p3', 'p4', 'p5'])
    const actor = await makeActor()
    const orders = [0, 1, 2, 3].map(shift => [...w.skus.slice(shift), ...w.skus.slice(0, shift)])

    const results = await Promise.all(orders.map(order => put(actor.token, { hits: order })))

    expect(results.map(r => r.status)).toEqual([200, 200, 200, 200])
    expect(orders).toContainEqual(await hitsOf(actor.token))
  })
})
