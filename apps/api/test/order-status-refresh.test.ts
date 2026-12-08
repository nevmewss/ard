import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eq, inArray } from 'drizzle-orm'
import { afterAll, afterEach, beforeEach, expect, test } from 'vitest'

type Call = { path: string; method: string; body: { source: string; order_external_number: string } }
type Answer = { status: number; body: unknown }

const calls: Call[] = []
const answers = new Map<string, Answer>()

// A stand-in for the OpenCart account API. The real one is never called.
const openCart = createServer((req, res) => {
  let raw = ''
  req.on('data', (chunk: Buffer) => {
    raw += chunk.toString()
  })
  req.on('end', () => {
    const path = (req.url ?? '').split('?')[0] ?? ''
    const body = JSON.parse(raw || '{}') as Call['body']
    calls.push({ path, method: req.method ?? '', body })
    const answer = answers.get(body.order_external_number) ?? { status: 404, body: { error: 'not found' } }
    res.statusCode = answer.status
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(answer.body))
  })
})
await new Promise<void>(resolve => openCart.listen(0, '127.0.0.1', resolve))
process.env.OPENCART_ACCOUNT_URL = `http://127.0.0.1:${(openCart.address() as AddressInfo).port}/account`
process.env.OPENCART_ACCOUNT_KEY = 'test-key'

// The env module reads process.env on import, so the code under test is loaded only after the stand-in is up
const { db } = await import('../src/db/client.ts')
const { orders, sites } = await import('../src/db/schema.ts')
const { refreshAppOrderStatuses } = await import('../src/order-status-refresh.ts')

const SITE = 'lux-parfum'
const SOURCE = 'Lux-Parfum'
const MINUTE = 60_000

const created: number[] = []

beforeEach(() => {
  calls.length = 0
  answers.clear()
})

// A test that leaves an eligible order behind would feed it to the next one
afterEach(async () => {
  const ids = created.splice(0)
  if (ids.length > 0) {
    await db.delete(orders).where(inArray(orders.id, ids))
  }
})

afterAll(async () => {
  await db.$client.end()
  await new Promise<void>(resolve => openCart.close(() => resolve()))
})

function tildaNumber() {
  return `T${randomUUID().replace(/-/g, '').slice(0, 12)}`
}

function ok(statusId: number, total?: number): Answer {
  return {
    status: 200,
    body: { success: true, order: { status_id: statusId, ...(total === undefined ? {} : { total }) } },
  }
}

async function siteId() {
  const [row] = await db.select({ id: sites.id }).from(sites).where(eq(sites.slug, SITE))
  if (!row) {
    throw new Error(`site ${SITE} is not seeded`)
  }
  return row.id
}

type OrderSeed = {
  fromApp?: boolean
  status?: 'new' | 'forwarded' | 'failed'
  opencart?: 'created' | 'test' | 'skipped' | 'failed' | 'unknown' | null
  tildaNumber?: string | null
  statusId?: number | null
  checkedAt?: Date | null
  total?: number | null
}

async function addOrder(seed: OrderSeed = {}) {
  const number = seed.tildaNumber === undefined ? tildaNumber() : seed.tildaNumber
  const [row] = await db
    .insert(orders)
    .values({
      siteId: await siteId(),
      attemptId: randomUUID(),
      status: seed.status ?? 'forwarded',
      opencart: seed.opencart === undefined ? 'created' : seed.opencart,
      orderNumber: null,
      tildaNumber: number,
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
      pageUrl: 'https://shop.example/',
      browserId: randomUUID(),
      fromApp: seed.fromApp ?? true,
      opencartStatusId: seed.statusId ?? null,
      opencartStatusCheckedAt: seed.checkedAt ?? null,
      opencartTotal: seed.total ?? null,
      gatewayBody: {},
    })
    .returning({ id: orders.id })
  if (!row) {
    throw new Error('insert did not return a row')
  }
  created.push(row.id)
  return { id: row.id, tildaNumber: number }
}

async function stored(id: number) {
  const [row] = await db
    .select({
      statusId: orders.opencartStatusId,
      checkedAt: orders.opencartStatusCheckedAt,
      total: orders.opencartTotal,
    })
    .from(orders)
    .where(eq(orders.id, id))
  if (!row) {
    throw new Error(`no order ${id}`)
  }
  return row
}

const asked = () => calls.map(call => call.body.order_external_number)

test('R6 an eligible order is asked with the source of its site and its tilda number, an ok answer stores the status id and the checked time', async () => {
  const fresh = await addOrder()
  const moving = await addOrder({ statusId: 2 })
  answers.set(fresh.tildaNumber!, ok(22))
  answers.set(moving.tildaNumber!, ok(19))
  const before = Date.now()

  const updated = await refreshAppOrderStatuses()

  expect(updated).toBe(2)
  expect(calls.filter(call => call.body.order_external_number === fresh.tildaNumber)).toEqual([
    { path: '/account/status', method: 'POST', body: { source: SOURCE, order_external_number: fresh.tildaNumber } },
  ])
  const freshRow = await stored(fresh.id)
  const movingRow = await stored(moving.id)
  expect(freshRow.statusId).toBe(22)
  expect(movingRow.statusId).toBe(19)
  expect(freshRow.checkedAt?.getTime()).toBeGreaterThanOrEqual(before - 1000)
  expect(movingRow.checkedAt?.getTime()).toBeGreaterThanOrEqual(before - 1000)
})

test('R6 an order that did not come from the app is not asked', async () => {
  const order = await addOrder({ fromApp: false })
  answers.set(order.tildaNumber!, ok(22))

  await refreshAppOrderStatuses()

  expect(asked()).not.toContain(order.tildaNumber)
  expect((await stored(order.id)).statusId).toBeNull()
})

test('R6 an order that is not forwarded is not asked', async () => {
  const unsent = await addOrder({ status: 'new' })
  const failed = await addOrder({ status: 'failed' })
  answers.set(unsent.tildaNumber!, ok(22))
  answers.set(failed.tildaNumber!, ok(22))

  await refreshAppOrderStatuses()

  expect(asked()).not.toContain(unsent.tildaNumber)
  expect(asked()).not.toContain(failed.tildaNumber)
})

test('R6 an order whose opencart state is not "created" is not asked', async () => {
  const testOrder = await addOrder({ opencart: 'test' })
  const skipped = await addOrder({ opencart: 'skipped' })
  const failed = await addOrder({ opencart: 'failed' })
  const unknown = await addOrder({ opencart: 'unknown' })
  const unset = await addOrder({ opencart: null })
  for (const order of [testOrder, skipped, failed, unknown, unset]) {
    answers.set(order.tildaNumber!, ok(22))
  }

  await refreshAppOrderStatuses()

  for (const order of [testOrder, skipped, failed, unknown, unset]) {
    expect(asked()).not.toContain(order.tildaNumber)
  }
})

test('R6 an order without a tilda number is not asked', async () => {
  const order = await addOrder({ tildaNumber: null })
  const eligible = await addOrder()
  answers.set(eligible.tildaNumber!, ok(22))

  const updated = await refreshAppOrderStatuses()

  expect(updated).toBe(1)
  expect(asked()).toEqual([eligible.tildaNumber])
  expect((await stored(order.id)).checkedAt).toBeNull()
})

test('R6 an order with a final status 5, 10 or 13 and a stored total is not asked, 22 is not final', async () => {
  const done = await addOrder({ statusId: 5, total: 100 })
  const failed = await addOrder({ statusId: 10, total: 100 })
  const refunded = await addOrder({ statusId: 13, total: 100 })
  const shipped = await addOrder({ statusId: 22, total: 100 })
  for (const order of [done, failed, refunded, shipped]) {
    answers.set(order.tildaNumber!, ok(5))
  }

  const updated = await refreshAppOrderStatuses()

  expect(updated).toBe(1)
  expect(asked()).toEqual([shipped.tildaNumber])
  expect((await stored(shipped.id)).statusId).toBe(5)
  expect((await stored(done.id)).checkedAt).toBeNull()
  expect((await stored(failed.id)).checkedAt).toBeNull()
  expect((await stored(refunded.id)).checkedAt).toBeNull()
})

test('R6 an order checked 2 minutes ago is not asked, one checked 4 minutes ago is', async () => {
  const recent = await addOrder({ statusId: 2, checkedAt: new Date(Date.now() - 2 * MINUTE) })
  const due = await addOrder({ statusId: 2, checkedAt: new Date(Date.now() - 4 * MINUTE) })
  answers.set(recent.tildaNumber!, ok(22))
  answers.set(due.tildaNumber!, ok(22))

  const updated = await refreshAppOrderStatuses()

  expect(updated).toBe(1)
  expect(asked()).toEqual([due.tildaNumber])
  expect((await stored(recent.id)).statusId).toBe(2)
  expect((await stored(due.id)).statusId).toBe(22)
})

test('R6 at most 100 orders are asked per call and the return value is 100', async () => {
  for (let index = 0; index < 105; index++) {
    const order = await addOrder()
    answers.set(order.tildaNumber!, ok(2))
  }

  const updated = await refreshAppOrderStatuses()

  expect(updated).toBe(100)
  expect(calls).toHaveLength(100)
  expect(new Set(asked()).size).toBe(100)
})

test('R6 a refused answer keeps the previous status id, sets the checked time and is not counted', async () => {
  const refused = await addOrder({ statusId: 2 })
  const fresh = await addOrder({ statusId: null })
  answers.set(refused.tildaNumber!, { status: 404, body: { error: 'order not found' } })
  answers.set(fresh.tildaNumber!, ok(22))
  const before = Date.now()

  const updated = await refreshAppOrderStatuses()

  const refusedRow = await stored(refused.id)
  expect(updated).toBe(1)
  expect(refusedRow.statusId).toBe(2)
  expect(refusedRow.checkedAt?.getTime()).toBeGreaterThanOrEqual(before - 1000)
  expect((await stored(fresh.id)).statusId).toBe(22)
})

test('R6 a refused answer for an order that had no status leaves it null and sets the checked time', async () => {
  const order = await addOrder({ statusId: null })
  answers.set(order.tildaNumber!, { status: 404, body: { error: 'order not found' } })
  const before = Date.now()

  const updated = await refreshAppOrderStatuses()

  const row = await stored(order.id)
  expect(updated).toBe(0)
  expect(row.statusId).toBeNull()
  expect(row.checkedAt?.getTime()).toBeGreaterThanOrEqual(before - 1000)
})

test('R6 an answer from a down OpenCart keeps the previous status id, sets the checked time and is not counted', async () => {
  const order = await addOrder({ statusId: 2 })
  answers.set(order.tildaNumber!, { status: 500, body: { error: 'down' } })
  const before = Date.now()

  const updated = await refreshAppOrderStatuses()

  const row = await stored(order.id)
  expect(updated).toBe(0)
  expect(row.statusId).toBe(2)
  expect(row.checkedAt?.getTime()).toBeGreaterThanOrEqual(before - 1000)
})

test('R6 the total OpenCart holds is stored, rounded; an answer without a total keeps the stored one', async () => {
  const changed = await addOrder({ statusId: 2 })
  const silent = await addOrder({ statusId: 2, total: 250 })
  answers.set(changed.tildaNumber!, ok(22, 367.4))
  answers.set(silent.tildaNumber!, ok(22))

  await refreshAppOrderStatuses()

  expect((await stored(changed.id)).total).toBe(367)
  expect((await stored(silent.id)).total).toBe(250)
})

test('R6 a final order without a stored total is asked once for it, then never again', async () => {
  const done = await addOrder({ statusId: 5, checkedAt: new Date(Date.now() - 20 * MINUTE) })
  answers.set(done.tildaNumber!, ok(5, 410))

  await refreshAppOrderStatuses()
  expect((await stored(done.id)).total).toBe(410)

  await db
    .update(orders)
    .set({ opencartStatusCheckedAt: new Date(Date.now() - 20 * MINUTE) })
    .where(eq(orders.id, done.id))
  calls.length = 0
  await refreshAppOrderStatuses()
  expect(asked()).not.toContain(done.tildaNumber)
})
