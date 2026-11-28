import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { eq } from 'drizzle-orm'
import pg from 'pg'
import { afterAll, afterEach, expect, test, vi } from 'vitest'
import type { OpencartState } from '@limans/contracts/admin-orders'
import { createAccount } from '../src/admin/accounts.ts'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { recordGatewayResult } from '../src/order-store.ts'
import { resendFailedOrders } from '../src/order-resend.ts'
import { seedSiteSettings } from './site-settings-seed.ts'
import { brands, images, leads, orders, products, sections, siteProducts, sites } from '../src/db/schema.ts'

const GATEWAY_CONTROL_BASE = 'http://127.0.0.1:3191/control'
const PASSWORD = 'secret-pass-1'
const MINUTE = 60_000

afterEach(() => {
  vi.unstubAllEnvs()
})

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

async function setGateway(project: string, mode: string, answer?: unknown) {
  await fetch(`${GATEWAY_CONTROL_BASE}/${encodeURIComponent(project)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(answer === undefined ? { mode } : { mode, answer }),
  })
}

async function gatewayBodies(project: string): Promise<Record<string, unknown>[]> {
  const res = await fetch(`${GATEWAY_CONTROL_BASE}/${encodeURIComponent(project)}`)
  return (await res.json()) as Record<string, unknown>[]
}

async function loadGateway(nodeEnv: string, gatewayLive: string | undefined) {
  vi.stubEnv('NODE_ENV', nodeEnv)
  vi.stubEnv('GATEWAY_LIVE', gatewayLive)
  vi.resetModules()
  return import('../src/gateway.ts')
}

const ANSWERS = Object.freeze({
  created: { ok: true, type: 'order', orderNumber: '46700', opencart: { ok: true, orderId: 46700 } },
  test: { ok: true, orderNumber: '10031', opencart: { skipped: true, reason: 'test' }, test: true },
  skipped: { ok: true, orderNumber: '10032', opencart: { skipped: true, reason: 'off' } },
  failed: { ok: true, orderNumber: 'T-812', opencart: { ok: false, error: 'x' } },
  duplicate: { ok: true, type: 'order', duplicate: true, orderNumber: '46700' },
})

// storefront order flow

async function orderFixture() {
  const prefix = `oc-${uid()}`
  const slug = `${prefix}-site`
  const siteId = firstId(await db.insert(sites).values({ slug, title: slug }).returning({ id: sites.id }))
  await seedSiteSettings(siteId, { 'cart.setPrice': 135 })
  const sectionId = firstId(
    await db
      .insert(sections)
      .values({ slug: `${prefix}-section`, title: `${prefix} title` })
      .returning({ id: sections.id })
  )
  const brandId = firstId(
    await db
      .insert(brands)
      .values({ title: `Brand ${prefix}` })
      .returning({ id: brands.id })
  )
  const sku = `${prefix}-a`
  const title = `Title ${sku}`
  const productId = firstId(
    await db
      .insert(products)
      .values({ sku, sectionId, title, brandId, descriptionHtml: `<p>${sku}</p>`, isActive: true })
      .returning({ id: products.id })
  )
  await db.insert(images).values({ productId, siteId: null, path: `${sku}.jpg`, width: 10, height: 10 })
  await db.insert(siteProducts).values({ siteId, productId, price: 173 })
  return { prefix, slug, siteId, sku, title, project: `${prefix}-project` }
}

type Fixture = Awaited<ReturnType<typeof orderFixture>>

function orderBody(fixture: Fixture, attemptId: string) {
  return {
    attemptId,
    customer: { name: 'Олена', surname: 'Коваль', phone: '+38 (063) 581-84-20' },
    delivery: { area: 'Київська', city: 'Київ', warehouse: 'Відділення №1', comment: '' },
    lines: [{ sku: fixture.sku, quantity: 1 }],
    prize: null,
    premiumSet: false,
    fop: false,
    paymentScreenshot: null,
    expectedTotal: 218,
    pageUrl: 'https://shop.example/catalog/women',
    attribution: { utm_source: 'fb' },
  }
}

async function postOrder(fixture: Fixture, attemptId: string, env?: string) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Site': fixture.slug,
    'X-Site-Sections': `${fixture.prefix}-section`,
    'X-Gateway-Project': fixture.project,
    'X-Client-IP': uniqueIp(),
  }
  if (env !== undefined) {
    headers['X-Gateway-Env'] = env
  }
  const res = await app.request('/orders', {
    method: 'POST',
    headers,
    body: JSON.stringify(orderBody(fixture, attemptId)),
  })
  return { status: res.status, body: (await res.json().catch(() => null)) as unknown }
}

async function orderRow(siteId: number, attemptId: string) {
  const rows = await db.select().from(orders).where(eq(orders.attemptId, attemptId))
  const row = rows.find(r => r.siteId === siteId)
  if (!row) {
    throw new Error('order row not found')
  }
  return row
}

async function seedOrder(
  siteId: number,
  seed: {
    status: 'new' | 'forwarded' | 'failed'
    opencart?: OpencartState | null
    orderNumber?: string | null
    gatewayBody?: Record<string, unknown>
  }
) {
  return firstId(
    await db
      .insert(orders)
      .values({
        siteId,
        attemptId: randomUUID(),
        status: seed.status,
        opencart: seed.opencart ?? null,
        orderNumber: seed.orderNumber ?? null,
        name: 'Олена',
        surname: 'Іванова',
        phone: '0635818420',
        area: 'Київська',
        city: 'Київ',
        warehouse: 'Відділення 5',
        comment: '',
        premiumSet: false,
        fop: false,
        bottle: 0,
        spray: 0,
        packing: 0,
        fopDiscount: 0,
        total: 100,
        attribution: {},
        pageUrl: 'https://example.test/page',
        gatewayBody: seed.gatewayBody ?? {},
      })
      .returning({ id: orders.id })
  )
}

async function makeSite() {
  const slug = `oc${uid()}`
  const id = firstId(await db.insert(sites).values({ slug, title: slug }).returning({ id: sites.id }))
  return { id, slug }
}

async function ownerToken() {
  const login = `u${uid()}`
  const result = await createAccount({ login, name: 'Влад', password: PASSWORD, isOwner: true })
  if (!result.ok) {
    throw new Error(`createAccount failed: ${JSON.stringify(result.problems)}`)
  }
  const res = await app.request('/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client-IP': uniqueIp() },
    body: JSON.stringify({ login, password: PASSWORD }),
  })
  const line = res.headers.getSetCookie().find(part => part.startsWith('admin_session='))
  if (res.status !== 200 || !line) {
    throw new Error('admin login failed')
  }
  return line.split(';')[0]!.slice('admin_session='.length)
}

function adminGet(path: string, token: string) {
  return app.request(path, { method: 'GET', headers: { Cookie: `admin_session=${token}` } })
}

type ListedOrder = { orderNumber: string | null; status: string; opencart?: string | null }

async function listOrders(token: string, query: string) {
  const res = await adminGet(`/admin/orders?${query}`, token)
  expect(res.status).toBe(200)
  return ((await res.json()) as { orders: ListedOrder[] }).orders
}

// every OpencartState and the "empty column" case, each with its own order number
const FORWARDED_SEEDS: { orderNumber: string; opencart: OpencartState | null }[] = [
  { orderNumber: 'F-CREATED', opencart: 'created' },
  { orderNumber: 'F-TEST', opencart: 'test' },
  { orderNumber: 'F-SKIPPED', opencart: 'skipped' },
  { orderNumber: 'F-FAILED', opencart: 'failed' },
  { orderNumber: 'F-UNKNOWN', opencart: 'unknown' },
  { orderNumber: 'F-EMPTY', opencart: null },
]

async function seedAllStates(siteId: number) {
  await seedOrder(siteId, { status: 'new', orderNumber: 'S-NEW' })
  await seedOrder(siteId, { status: 'failed', orderNumber: 'S-FAILED' })
  for (const seed of FORWARDED_SEEDS) {
    await seedOrder(siteId, { status: 'forwarded', ...seed })
  }
}

test('OC-1 the column is empty for new and failed and a forwarded order gets status, number and one of the five values together', async () => {
  const { siteId } = await orderFixture()
  const states: OpencartState[] = ['created', 'test', 'skipped', 'failed', 'unknown']

  for (const state of states) {
    const id = await seedOrder(siteId, { status: 'new' })
    expect((await db.select().from(orders).where(eq(orders.id, id)))[0]).toMatchObject({
      status: 'new',
      opencart: null,
      orderNumber: null,
    })

    await recordGatewayResult(id, { ok: true, orderNumber: `N-${state}`, tildaNumber: null, opencart: state })

    expect((await db.select().from(orders).where(eq(orders.id, id)))[0]).toMatchObject({
      status: 'forwarded',
      opencart: state,
      orderNumber: `N-${state}`,
    })
  }

  const failedId = await seedOrder(siteId, { status: 'new' })
  await recordGatewayResult(failedId, { ok: false })
  expect((await db.select().from(orders).where(eq(orders.id, failedId)))[0]).toMatchObject({
    status: 'failed',
    opencart: null,
    orderNumber: null,
  })

  const fixture = await orderFixture()
  await setGateway(fixture.project, 'fail')
  const attemptId = randomUUID()
  expect((await postOrder(fixture, attemptId)).status).toBe(502)
  expect(await orderRow(fixture.siteId, attemptId)).toMatchObject({ status: 'failed', opencart: null })
})

test('OC-2 the value comes from the opencart field of the gateway answer', async () => {
  const cases: { name: string; answer: unknown; opencart: OpencartState; orderNumber: string | null }[] = [
    { name: 'created', answer: ANSWERS.created, opencart: 'created', orderNumber: '46700' },
    { name: 'test', answer: ANSWERS.test, opencart: 'test', orderNumber: '10031' },
    { name: 'skipped', answer: ANSWERS.skipped, opencart: 'skipped', orderNumber: '10032' },
    { name: 'failed', answer: ANSWERS.failed, opencart: 'failed', orderNumber: 'T-812' },
    {
      name: 'ok without orderId',
      answer: { ok: true, orderNumber: '1', opencart: { ok: true } },
      opencart: 'failed',
      orderNumber: '1',
    },
    {
      name: 'ok with an empty orderId',
      answer: { ok: true, orderNumber: '1', opencart: { ok: true, orderId: '' } },
      opencart: 'failed',
      orderNumber: '1',
    },
    {
      name: 'skipped with test false at the top',
      answer: { ok: true, orderNumber: '2', opencart: { skipped: true, reason: 'test' }, test: false },
      opencart: 'skipped',
      orderNumber: '2',
    },
    {
      name: 'an empty object',
      answer: { ok: true, orderNumber: '3', opencart: {} },
      opencart: 'failed',
      orderNumber: '3',
    },
  ]
  const { sendToGateway } = await loadGateway('test', 'true')

  for (const item of cases) {
    const project = `OC2-${uid()}`
    await setGateway(project, 'ok', item.answer)

    const result = await sendToGateway({ project, type: 'order', name: 'Олена' })

    expect({ name: item.name, result }).toEqual({
      name: item.name,
      result: { ok: true, orderNumber: item.orderNumber, tildaNumber: null, opencart: item.opencart },
    })
  }
})

test('OC-3 without an opencart object the value is test if the sent body had env test, otherwise unknown, and the number is never read', async () => {
  const live = await loadGateway('test', 'true')
  const liveSend = live.sendToGateway
  const liveCases: {
    name: string
    answer: unknown
    mode: string
    extra: Record<string, unknown>
    number: string | null
    opencart: OpencartState
  }[] = [
    { name: 'duplicate 46700', answer: ANSWERS.duplicate, mode: 'ok', extra: {}, number: '46700', opencart: 'unknown' },
    {
      name: 'duplicate T-812',
      answer: { ok: true, type: 'order', duplicate: true, orderNumber: 'T-812' },
      mode: 'ok',
      extra: {},
      number: 'T-812',
      opencart: 'unknown',
    },
    { name: 'text answer', answer: undefined, mode: 'text', extra: {}, number: null, opencart: 'unknown' },
    {
      name: 'opencart is a string',
      answer: { ok: true, orderNumber: '7', opencart: 'yes' },
      mode: 'ok',
      extra: {},
      number: '7',
      opencart: 'unknown',
    },
    {
      name: 'duplicate and a body with env test',
      answer: { ok: true, type: 'order', duplicate: true, orderNumber: '10031' },
      mode: 'ok',
      extra: { env: 'test' },
      number: '10031',
      opencart: 'test',
    },
  ]

  for (const item of liveCases) {
    const project = `OC3-${uid()}`
    await setGateway(project, item.mode, item.answer)

    const result = await liveSend({ project, type: 'order', name: 'Олена', ...item.extra })

    expect({ name: item.name, result }).toEqual({
      name: item.name,
      result: { ok: true, orderNumber: item.number, tildaNumber: null, opencart: item.opencart },
    })
  }

  const testMode = await loadGateway('test', undefined)
  const project = `OC3-${uid()}`
  await setGateway(project, 'ok', { ok: true, type: 'order', duplicate: true, orderNumber: '10031' })
  const body = { project, type: 'order', name: 'Олена' }
  expect(await testMode.sendToGateway(body)).toEqual({
    ok: true,
    orderNumber: '10031',
    tildaNumber: null,
    opencart: 'test',
  })
  expect(await gatewayBodies(project)).toEqual([{ ...body, env: 'test' }])

  vi.unstubAllEnvs()

  const testHeader = await orderFixture()
  const testAttempt = randomUUID()
  expect((await postOrder(testHeader, testAttempt, 'test')).status).toBe(200)
  expect(await orderRow(testHeader.siteId, testAttempt)).toMatchObject({ status: 'forwarded', opencart: 'test' })

  const prod = await orderFixture()
  await setGateway(prod.project, 'ok', ANSWERS.duplicate)
  const prodAttempt = randomUUID()
  expect((await postOrder(prod, prodAttempt, 'prod')).status).toBe(200)
  expect(await orderRow(prod.siteId, prodAttempt)).toMatchObject({
    status: 'forwarded',
    opencart: 'unknown',
    orderNumber: '46700',
  })
})

test('OC-4 a resend writes the value by the same rules as the first send', async () => {
  const cases: { name: string; answer?: unknown; env?: string; opencart: OpencartState; orderNumber: string | null }[] =
    [
      { name: 'created', answer: ANSWERS.created, opencart: 'created', orderNumber: '46700' },
      { name: 'test', answer: ANSWERS.test, opencart: 'test', orderNumber: '10031' },
      { name: 'skipped', answer: ANSWERS.skipped, opencart: 'skipped', orderNumber: '10032' },
      { name: 'failed', answer: ANSWERS.failed, opencart: 'failed', orderNumber: 'T-812' },
      { name: 'duplicate', answer: ANSWERS.duplicate, opencart: 'unknown', orderNumber: '46700' },
      {
        name: 'a stored body with env test and an answer without opencart',
        answer: { ok: true, type: 'order', orderNumber: '10040' },
        env: 'test',
        opencart: 'test',
        orderNumber: '10040',
      },
      {
        name: 'a stored body without env and an answer without opencart',
        answer: { ok: true, type: 'order', orderNumber: '10041' },
        opencart: 'unknown',
        orderNumber: '10041',
      },
    ]
  const prepared = []
  for (const item of cases) {
    const fixture = await orderFixture()
    await setGateway(fixture.project, 'fail')
    const attemptId = randomUUID()
    expect((await postOrder(fixture, attemptId, item.env)).status).toBe(502)
    const row = await orderRow(fixture.siteId, attemptId)
    expect(row).toMatchObject({ status: 'failed', opencart: null })
    await db
      .update(orders)
      .set({ createdAt: new Date(Date.now() - 60 * MINUTE), sentAt: new Date(Date.now() - 3 * MINUTE) })
      .where(eq(orders.id, row.id))
    await setGateway(fixture.project, 'ok', item.answer)
    prepared.push({ item, fixture, attemptId })
  }

  await resendFailedOrders()

  for (const { item, fixture, attemptId } of prepared) {
    expect({ name: item.name, row: await orderRow(fixture.siteId, attemptId) }).toEqual({
      name: item.name,
      row: expect.objectContaining({ status: 'forwarded', opencart: item.opencart, orderNumber: item.orderNumber }),
    })
  }
})

test('OC-5 the buyer sees the same answer, number and retry result, the body to the gateway is unchanged and a forwarded order is never resent', async () => {
  const fixture = await orderFixture()
  await setGateway(fixture.project, 'ok', ANSWERS.created)
  const attemptId = randomUUID()

  const first = await postOrder(fixture, attemptId)

  expect(first).toEqual({ status: 200, body: { orderNumber: '46700' } })
  expect(await gatewayBodies(fixture.project)).toEqual([
    {
      type: 'order',
      project: fixture.project,
      subject: `${fixture.project} — Замовлення`,
      name: 'Олена',
      surname: 'Коваль',
      phone: '0635818420',
      area: 'Київська',
      city: 'Київ',
      warehouse: 'Відділення №1',
      comment: '',
      items: fixture.sku,
      products: `${fixture.sku} — ${fixture.title} × 1 = 173 грн`,
      premiumSet: 'Ні',
      fees: 'Флакон: 1 × 11 = 11 грн; Спрей: 1 × 11 = 11 грн; Пакування: 23 грн',
      bottleFee: 11,
      sprayFee: 11,
      packingFee: 23,
      fop: 'Оплата на ФОП - Ні',
      fopDiscount: '',
      total: '218 грн',
      value: 218,
      currency: 'UAH',
      source: 'https://shop.example/catalog/women',
      ecommerceItems: [{ item_id: fixture.sku, item_name: fixture.title, price: 173, quantity: 1 }],
      transaction_id: `${fixture.slug}-${attemptId}`,
      attribution: { utm_source: 'fb' },
    },
  ])

  const retry = await postOrder(fixture, attemptId)

  expect(retry).toEqual({ status: 200, body: { orderNumber: '46700' } })
  expect(await gatewayBodies(fixture.project)).toHaveLength(1)

  const placed = [{ fixture, attemptId, state: 'created' as OpencartState, orderNumber: '46700' }]
  const others: { state: OpencartState; answer: unknown; orderNumber: string }[] = [
    { state: 'test', answer: ANSWERS.test, orderNumber: '10031' },
    { state: 'skipped', answer: ANSWERS.skipped, orderNumber: '10032' },
    { state: 'failed', answer: ANSWERS.failed, orderNumber: 'T-812' },
    { state: 'unknown', answer: ANSWERS.duplicate, orderNumber: '46700' },
  ]
  for (const other of others) {
    const next = await orderFixture()
    await setGateway(next.project, 'ok', other.answer)
    const nextAttempt = randomUUID()

    const response = await postOrder(next, nextAttempt)

    expect({ state: other.state, response }).toEqual({
      state: other.state,
      response: { status: 200, body: { orderNumber: other.orderNumber } },
    })
    placed.push({ fixture: next, attemptId: nextAttempt, state: other.state, orderNumber: other.orderNumber })
  }

  for (const item of placed) {
    const row = await orderRow(item.fixture.siteId, item.attemptId)
    expect(row).toMatchObject({ status: 'forwarded', opencart: item.state, orderNumber: item.orderNumber })
    await db
      .update(orders)
      .set({ createdAt: new Date(Date.now() - 60 * MINUTE), sentAt: new Date(Date.now() - 3 * MINUTE) })
      .where(eq(orders.id, row.id))
  }

  await resendFailedOrders()

  for (const item of placed) {
    expect({ state: item.state, bodies: (await gatewayBodies(item.fixture.project)).length }).toEqual({
      state: item.state,
      bodies: 1,
    })
    expect(await orderRow(item.fixture.siteId, item.attemptId)).toMatchObject({
      status: 'forwarded',
      opencart: item.state,
    })
  }
})

test('OC-6 the migration sets the value of every forwarded order from its own row and leaves the others empty', async () => {
  const drizzleDir = join(import.meta.dirname, '..', 'drizzle')
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is missing')
  }
  const dbName = `limans_oc_${randomBytes(4).toString('hex')}`
  const url = new URL(databaseUrl)
  const admin = new pg.Client({ connectionString: new URL('/postgres', url).href })
  await admin.connect()
  await admin.query(`create database "${dbName}" template template0`)
  const client = new pg.Client({ connectionString: new URL(`/${dbName}`, url).href })
  await client.connect()

  try {
    const migrations = readdirSync(drizzleDir).filter(name => name.endsWith('.sql'))
    const target = migrations.filter(name => name.startsWith('0038_'))
    expect(target).toHaveLength(1)
    const runFile = async (name: string) => {
      const text = readFileSync(join(drizzleDir, name), 'utf8')
      for (const chunk of text.split('--> statement-breakpoint')) {
        if (chunk.trim() !== '') {
          await client.query(chunk)
        }
      }
    }
    for (const name of migrations.filter(m => m < target[0]!).sort()) {
      await runFile(name)
    }

    const { rows: siteRows } = await client.query<{ id: number }>('select id from sites order by id limit 1')
    const siteId = siteRows[0]?.id
    if (siteId === undefined) {
      throw new Error('migrations created no site')
    }
    const seeds: {
      key: string
      status: string
      orderNumber: string | null
      gatewayBody: Record<string, unknown>
      expected: string | null
    }[] = [
      { key: 'test-env', status: 'forwarded', orderNumber: '10031', gatewayBody: { env: 'test' }, expected: 'test' },
      {
        key: 'test-env-with-t',
        status: 'forwarded',
        orderNumber: 'T-812',
        gatewayBody: { env: 'test' },
        expected: 'test',
      },
      {
        key: 'test-env-no-number',
        status: 'forwarded',
        orderNumber: null,
        gatewayBody: { env: 'test' },
        expected: 'test',
      },
      { key: 't-number', status: 'forwarded', orderNumber: 'T-812', gatewayBody: {}, expected: 'failed' },
      {
        key: 't-number-prod',
        status: 'forwarded',
        orderNumber: 'T-813',
        gatewayBody: { env: 'prod' },
        expected: 'failed',
      },
      { key: 'no-number', status: 'forwarded', orderNumber: null, gatewayBody: {}, expected: 'unknown' },
      { key: 'created', status: 'forwarded', orderNumber: '46700', gatewayBody: {}, expected: 'created' },
      {
        key: 'created-prod',
        status: 'forwarded',
        orderNumber: '46701',
        gatewayBody: { env: 'prod' },
        expected: 'created',
      },
      { key: 'new', status: 'new', orderNumber: null, gatewayBody: { env: 'test' }, expected: null },
      { key: 'failed', status: 'failed', orderNumber: 'T-900', gatewayBody: { env: 'test' }, expected: null },
      { key: 'failed-number', status: 'failed', orderNumber: '46702', gatewayBody: {}, expected: null },
    ]
    const attempts = new Map<string, string>()
    for (const seed of seeds) {
      const attemptId = randomUUID()
      attempts.set(seed.key, attemptId)
      await client.query(
        `insert into orders (site_id, attempt_id, status, order_number, name, surname, phone, area, city, warehouse,
           comment, premium_set, fop, bottle, spray, packing, fop_discount, total, attribution, page_url, gateway_body)
         values ($1, $2, $3, $4, 'Олена', 'Іванова', '0635818420', 'a', 'c', 'w', '', false, false, 0, 0, 0, 0, 100,
           '{}'::jsonb, 'https://example.test', $5::jsonb)`,
        [siteId, attemptId, seed.status, seed.orderNumber, JSON.stringify(seed.gatewayBody)]
      )
    }

    await runFile(target[0]!)

    const { rows } = await client.query<{ attempt_id: string; opencart: string | null }>(
      'select attempt_id, opencart from orders'
    )
    const byAttempt = new Map(rows.map(row => [row.attempt_id, row.opencart]))
    expect(Object.fromEntries(seeds.map(seed => [seed.key, byAttempt.get(attempts.get(seed.key)!)]))).toEqual(
      Object.fromEntries(seeds.map(seed => [seed.key, seed.expected]))
    )
  } finally {
    await client.end()
    await admin.query(`drop database if exists "${dbName}" with (force)`)
    await admin.end()
  }
})

test('OC-7 an order row carries the stored value, unknown for a forwarded order with an empty column, null for new and failed, and a lead row has no such key', async () => {
  const token = await ownerToken()
  const site = await makeSite()
  await seedAllStates(site.id)
  await db.insert(leads).values({
    siteId: site.id,
    attemptId: randomUUID(),
    kind: 'chat',
    status: 'forwarded',
    name: 'Олена',
    phone: '0635818420',
    message: 'Є питання',
    pageUrl: 'https://example.test/lead',
    gatewayBody: {},
  })

  const rows = await listOrders(token, `sites=${site.slug}`)

  expect(Object.fromEntries(rows.map(row => [row.orderNumber, row.opencart]))).toEqual({
    'S-NEW': null,
    'S-FAILED': null,
    'F-CREATED': 'created',
    'F-TEST': 'test',
    'F-SKIPPED': 'skipped',
    'F-FAILED': 'failed',
    'F-UNKNOWN': 'unknown',
    'F-EMPTY': 'unknown',
  })
  expect(rows.every(row => 'opencart' in row)).toBe(true)

  const leadsRes = await adminGet(`/admin/leads?sites=${site.slug}`, token)
  expect(leadsRes.status).toBe(200)
  const leadRows = ((await leadsRes.json()) as { leads: Record<string, unknown>[] }).leads
  expect(leadRows).toHaveLength(1)
  expect('opencart' in leadRows[0]!).toBe(false)
})

test('OC-8 status=forwarded keeps only created orders, not_forwarded keeps all the rest, the lead filter stays', async () => {
  const token = await ownerToken()
  const site = await makeSite()
  await seedAllStates(site.id)
  for (const status of ['forwarded', 'failed'] as const) {
    await db.insert(leads).values({
      siteId: site.id,
      attemptId: randomUUID(),
      kind: 'chat',
      status,
      name: status,
      phone: '0635818420',
      message: 'Є питання',
      pageUrl: 'https://example.test/lead',
      gatewayBody: {},
    })
  }

  const forwarded = await listOrders(token, `sites=${site.slug}&status=forwarded`)
  const notForwarded = await listOrders(token, `sites=${site.slug}&status=not_forwarded`)

  expect(forwarded.map(row => row.orderNumber)).toEqual(['F-CREATED'])
  expect(notForwarded.map(row => row.orderNumber).sort()).toEqual(
    ['S-NEW', 'S-FAILED', 'F-TEST', 'F-SKIPPED', 'F-FAILED', 'F-UNKNOWN', 'F-EMPTY'].sort()
  )

  const leadsOf = async (status: string) => {
    const res = await adminGet(`/admin/leads?sites=${site.slug}&status=${status}`, token)
    expect(res.status).toBe(200)
    return ((await res.json()) as { leads: { name: string }[] }).leads.map(lead => lead.name)
  }
  expect(await leadsOf('forwarded')).toEqual(['forwarded'])
  expect(await leadsOf('not_forwarded')).toEqual(['failed'])
})

test('OC-9 the export column Опенкарт shows В опенкарте, Пробный, Неизвестно or Не в опенкарте by the value', async () => {
  const token = await ownerToken()
  const site = await makeSite()
  await seedAllStates(site.id)

  const res = await adminGet(`/admin/orders/export?sites=${site.slug}`, token)
  expect(res.status).toBe(200)
  const XLSX = await import('xlsx')
  const wb = XLSX.read(Buffer.from(await res.arrayBuffer()))
  const rows = XLSX.utils.sheet_to_json<Record<string, string>>(wb.Sheets[wb.SheetNames[0]!]!)

  expect(Object.fromEntries(rows.map(row => [row['Номер заказа'], row['Опенкарт']]))).toEqual({
    'S-NEW': 'Не в опенкарте',
    'S-FAILED': 'Не в опенкарте',
    'F-CREATED': 'В опенкарте',
    'F-TEST': 'Пробный',
    'F-SKIPPED': 'Не в опенкарте',
    'F-FAILED': 'Не в опенкарте',
    'F-UNKNOWN': 'Неизвестно',
    'F-EMPTY': 'Неизвестно',
  })
})
