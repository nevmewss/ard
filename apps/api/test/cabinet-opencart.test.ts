import { randomInt, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import type { IncomingHttpHeaders } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eq } from 'drizzle-orm'
import { afterAll, beforeEach, expect, test } from 'vitest'

type OpenCartOrder = {
  number: number
  source: string
  order_external_number: string
  date: string
  total: number
  status_id: number
  status: string
  payment_code: string
  payment_method: string
  is_paid: boolean
  fop_discount: number
  items: { model: string; name: string; quantity: number; price: number }[]
  confirmed?: boolean
}

type Call = { path: string; method: string; headers: IncomingHttpHeaders; body: string }
type Answer = { status: number; body: string }

const ordersByToken = new Map<string, OpenCartOrder[]>()
const answers = new Map<string, Answer>()
// an answer for one source only, "status:Stella"; it goes before the answer of the path
const sourceAnswers = new Map<string, Answer>()
const calls: Call[] = []

function json(body: unknown, status = 200): Answer {
  return { status, body: JSON.stringify(body) }
}

// A stand-in for the OpenCart account API. The real one is never called.
const openCart = createServer((req, res) => {
  let raw = ''
  req.on('data', (chunk: Buffer) => {
    raw += chunk.toString()
  })
  req.on('end', () => {
    const path = (req.url ?? '').split('?')[0] ?? ''
    calls.push({ path, method: req.method ?? '', headers: req.headers, body: raw })
    res.setHeader('Content-Type', 'application/json')
    if (path.endsWith('/login')) {
      const { phone } = JSON.parse(raw) as { phone: string }
      res.end(JSON.stringify({ success: true, token: `tok-${phone.replace(/\D/g, '').slice(-9)}` }))
      return
    }
    if (path.endsWith('/orders')) {
      const token = (req.headers.authorization ?? '').replace('Bearer ', '')
      res.end(JSON.stringify({ success: true, orders: ordersByToken.get(token) ?? [] }))
      return
    }
    const source = raw ? (JSON.parse(raw) as { source?: string }).source : undefined
    const name = path.split('/').pop() ?? ''
    const answer = sourceAnswers.get(`${name}:${source}`) ?? answers.get(name) ?? json({ error: 'not found' }, 404)
    res.statusCode = answer.status
    res.end(answer.body)
  })
})
await new Promise<void>(resolve => openCart.listen(0, '127.0.0.1', resolve))
process.env.OPENCART_ACCOUNT_URL = `http://127.0.0.1:${(openCart.address() as AddressInfo).port}/account`
process.env.OPENCART_ACCOUNT_KEY = 'test-key'

// The env module reads process.env on import, so the app is loaded only after the stand-in is up
const { app } = await import('../src/app.ts')
const { db } = await import('../src/db/client.ts')
const { cabinetWins, orders, sites } = await import('../src/db/schema.ts')

const SITE = 'lux-parfum'

beforeEach(() => {
  calls.length = 0
  answers.clear()
  sourceAnswers.clear()
})

afterAll(async () => {
  await db.$client.end()
  await new Promise<void>(resolve => openCart.close(() => resolve()))
})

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

function newPhone() {
  const last9 = `63${randomInt(1_000_000, 9_999_999)}`
  return { last9, digits: `0${last9}` }
}

function orderNumber() {
  return randomInt(1_000_000, 9_999_999)
}

async function siteId(slug: string) {
  const [row] = await db.select({ id: sites.id }).from(sites).where(eq(sites.slug, slug))
  if (!row) {
    throw new Error(`site ${slug} is not seeded`)
  }
  return row.id
}

function openCartOrder(number: number, fields: Partial<Omit<OpenCartOrder, 'number' | 'items'>> = {}): OpenCartOrder {
  return {
    number,
    source: 'Lux-Parfum',
    order_external_number: String(number),
    date: '2026-10-10 12:00:00',
    total: 400,
    status_id: 2,
    status: 'status',
    payment_code: 'cod',
    payment_method: 'cod',
    is_paid: false,
    fop_discount: 0,
    items: [],
    ...fields,
  }
}

async function insertOurOrder(values: {
  attemptId: string
  orderNumber?: string
  tildaNumber?: string
  total: number
  fopDiscount: number
}) {
  return firstId(
    await db
      .insert(orders)
      .values({
        siteId: await siteId(SITE),
        attemptId: values.attemptId,
        status: 'forwarded',
        orderNumber: values.orderNumber ?? null,
        tildaNumber: values.tildaNumber ?? null,
        name: 'Олена',
        surname: 'Іванова',
        phone: '0635818420',
        area: 'Київська',
        city: 'Київ',
        warehouse: 'Відділення 5',
        comment: '',
        premiumSet: false,
        fop: values.fopDiscount > 0,
        bottle: 0,
        spray: 0,
        packing: 0,
        fopDiscount: values.fopDiscount,
        total: values.total,
        attribution: {},
        pageUrl: 'https://example.test/page',
        gatewayBody: {},
      })
      .returning({ id: orders.id })
  )
}

async function login(phoneDigits: string) {
  const res = await app.request('/cabinet/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Site': SITE, 'X-Client-IP': uniqueIp() },
    body: JSON.stringify({ phone: phoneDigits, code: '1234' }),
  })
  expect(res.status).toBe(200)
  const cookie = res.headers.getSetCookie()[0]?.split(';')[0]
  if (!cookie) {
    throw new Error('login did not set the cabinet cookie')
  }
  return cookie
}

async function getConfirmation(token: string) {
  const res = await app.request(`/cabinet/confirmation?token=${encodeURIComponent(token)}`, {
    headers: { 'X-Site': SITE, 'X-Client-IP': uniqueIp() },
  })
  const text = await res.text()
  return { status: res.status, text, body: JSON.parse(text) as Record<string, unknown> }
}

async function postConfirm(token: string) {
  const res = await app.request('/cabinet/confirm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Site': SITE, 'X-Client-IP': uniqueIp() },
    body: JSON.stringify({ token }),
  })
  const text = await res.text()
  return { status: res.status, text, body: JSON.parse(text) as Record<string, unknown> }
}

async function getStatus(attemptId: string, site = SITE) {
  const res = await app.request(`/cabinet/status?attemptId=${attemptId}`, {
    headers: { 'X-Site': site, 'X-Client-IP': uniqueIp() },
  })
  return { status: res.status, body: (await res.json()) as unknown }
}

function callsTo(path: string) {
  return calls.filter(call => call.path === `/account/${path}`)
}

function sentBody(call: Call | undefined) {
  if (!call) {
    throw new Error('OpenCart was not called')
  }
  return JSON.parse(call.body) as unknown
}

test('CB-23 GET /confirmation on lux sends OpenCart exactly source and token with the platform key in the header and keeps the key out of the browser answer', async () => {
  answers.set('confirmation', json({ success: true, order: openCartOrder(orderNumber(), { confirmed: false }) }))

  const result = await getConfirmation('abc')

  const sent = callsTo('confirmation')
  expect(sent).toHaveLength(1)
  expect(sentBody(sent[0])).toEqual({ source: 'Lux-Parfum', token: 'abc' })
  expect(sent[0]?.headers['x-api-key']).toBe('test-key')
  expect(sent[0]?.headers.authorization).toBeUndefined()
  expect(result.status).toBe(200)
  expect(result.body.state).toBe('order')
  expect(result.text).not.toContain('test-key')
})

test('CB-23 POST /confirm on lux sends OpenCart exactly source and token and answers confirmed', async () => {
  const number = orderNumber()
  answers.set('confirmation', json({ success: true, order: openCartOrder(number, { confirmed: false }) }))
  answers.set('confirm', json({ success: true, order: openCartOrder(number, { confirmed: true }) }))

  const result = await postConfirm('abc')

  expect(calls.map(call => call.path)).toEqual(['/account/confirmation', '/account/confirm'])
  expect(sentBody(callsTo('confirmation')[0])).toEqual({ source: 'Lux-Parfum', token: 'abc' })
  const sent = callsTo('confirm')
  expect(sent).toHaveLength(1)
  expect(sentBody(sent[0])).toEqual({ source: 'Lux-Parfum', token: 'abc' })
  expect(sent[0]?.headers['x-api-key']).toBe('test-key')
  expect(sent[0]?.headers.authorization).toBeUndefined()
  expect(result.status).toBe(200)
  expect(result.body).toMatchObject({ state: 'confirmed', order: { number: String(number) } })
  expect(result.text).not.toContain('test-key')
})

test('CB-24 an OpenCart refusal gives dead, a failure gives down, confirmed true gives already_confirmed', async () => {
  answers.set('confirmation', json({ error: 'Token not found' }))
  expect((await getConfirmation('refused-in-body')).body).toEqual({ state: 'dead' })

  answers.set('confirmation', json({ error: 'Token not found' }, 404))
  expect((await getConfirmation('refused-by-status')).body).toEqual({ state: 'dead' })

  answers.set('confirmation', { status: 500, body: 'Internal Server Error' })
  expect((await getConfirmation('failed')).body).toEqual({ state: 'down' })

  const number = orderNumber()
  answers.set('confirmation', json({ success: true, order: openCartOrder(number, { confirmed: true }) }))
  const confirmed = await getConfirmation('done')

  expect(confirmed.status).toBe(200)
  expect(confirmed.body).toMatchObject({ state: 'already_confirmed', order: { number: String(number) } })
})

test('CB-24а confirmed false with status 10 gives dead, confirmed true with status 5 gives already_confirmed', async () => {
  answers.set(
    'confirmation',
    json({ success: true, order: openCartOrder(orderNumber(), { status_id: 10, confirmed: false }) })
  )
  expect((await getConfirmation('cancelled-unconfirmed')).body).toEqual({ state: 'dead' })

  const number = orderNumber()
  answers.set('confirmation', json({ success: true, order: openCartOrder(number, { status_id: 5, confirmed: true }) }))
  expect((await getConfirmation('completed-confirmed')).body).toMatchObject({
    state: 'already_confirmed',
    order: { number: String(number) },
  })
})

test('CB-24а POST /confirm with confirmed false and status 10 answers dead and OpenCart /confirm is not called', async () => {
  answers.set(
    'confirmation',
    json({ success: true, order: openCartOrder(orderNumber(), { status_id: 10, confirmed: false }) })
  )
  answers.set('confirm', json({ success: true, order: openCartOrder(orderNumber(), { confirmed: true }) }))

  const result = await postConfirm('abc')

  expect(result.status).toBe(200)
  expect(result.body).toEqual({ state: 'dead' })
  expect(callsTo('confirmation')).toHaveLength(1)
  expect(callsTo('confirm')).toHaveLength(0)
})

test('CB-24 OpenCart answers 401, 403 and 429 on /confirmation give down, and 404 gives dead', async () => {
  for (const status of [401, 403, 429]) {
    answers.set('confirmation', json({ error: 'denied' }, status))
    expect({ status, body: (await getConfirmation(`denied-${status}`)).body }).toEqual({
      status,
      body: { state: 'down' },
    })
  }

  answers.set('confirmation', json({ error: 'Token not found' }, 404))
  expect((await getConfirmation('missing')).body).toEqual({ state: 'dead' })
})

test('CB-21а an EVELIN order made before 09.12 sits in OpenCart under "Stella": refused under EVELIN, it is asked under Stella', async () => {
  const attemptId = randomUUID()
  const tildaNumber = String(orderNumber())
  await db
    .update(orders)
    .set({ siteId: await siteId('stella') })
    .where(eq(orders.id, await insertOurOrder({ attemptId, tildaNumber, total: 400, fopDiscount: 0 })))
  sourceAnswers.set('status:EVELIN', json({ success: false, error: 'Order not found' }))
  sourceAnswers.set('status:Stella', json({ success: true, order: openCartOrder(orderNumber(), { status_id: 5 }) }))

  expect(await getStatus(attemptId, 'stella')).toEqual({ status: 200, body: { statusGroup: 'done' } })
  expect(callsTo('status').map(sentBody)).toEqual([
    { source: 'EVELIN', order_external_number: tildaNumber },
    { source: 'Stella', order_external_number: tildaNumber },
  ])

  // a new order is found under EVELIN at once, Stella is not asked
  calls.length = 0
  sourceAnswers.set('status:EVELIN', json({ success: true, order: openCartOrder(orderNumber(), { status_id: 22 }) }))
  expect(await getStatus(attemptId, 'stella')).toEqual({ status: 200, body: { statusGroup: 'shipped' } })
  expect(callsTo('status')).toHaveLength(1)
})

test('CB-21 /status sends OpenCart exactly source and order_external_number of the order, and without an order or a number OpenCart is not called and statusGroup is null', async () => {
  const attemptId = randomUUID()
  await insertOurOrder({ attemptId, tildaNumber: '1001', total: 400, fopDiscount: 0 })
  answers.set('status', json({ success: true, order: openCartOrder(orderNumber(), { status_id: 22 }) }))

  const known = await getStatus(attemptId)

  const sent = callsTo('status')
  expect(sent).toHaveLength(1)
  expect(sentBody(sent[0])).toEqual({ source: 'Lux-Parfum', order_external_number: '1001' })
  expect(sent[0]?.headers['x-api-key']).toBe('test-key')
  expect(sent[0]?.headers.authorization).toBeUndefined()
  expect(known).toEqual({ status: 200, body: { statusGroup: 'shipped' } })

  calls.length = 0
  const withoutNumber = randomUUID()
  await insertOurOrder({ attemptId: withoutNumber, total: 400, fopDiscount: 0 })

  const noOrder = await getStatus(randomUUID())
  const noNumber = await getStatus(withoutNumber)

  expect(noOrder).toEqual({ status: 200, body: { statusGroup: null } })
  expect(noNumber).toEqual({ status: 200, body: { statusGroup: null } })
  expect(callsTo('status')).toHaveLength(0)
})

test('CB-4 CB-6 /me on lux returns no order of another site, the plates count lux only, and "Куплено" of 338 with discount 24 is 314', async () => {
  const phone = newPhone()
  const luxNumber = orderNumber()
  ordersByToken.set(`tok-${phone.last9}`, [
    openCartOrder(luxNumber, {
      source: 'Lux-Parfum',
      total: 338,
      status_id: 2,
      payment_code: 'card_pay',
      payment_method: 'card',
    }),
    openCartOrder(orderNumber(), { source: 'Top-Parfum', total: 2000, status_id: 5 }),
    openCartOrder(orderNumber(), { source: 'Gandella', total: 700, status_id: 2 }),
  ])
  await insertOurOrder({ attemptId: randomUUID(), orderNumber: String(luxNumber), total: 314, fopDiscount: 24 })
  const luxId = await siteId('lux-parfum')
  const topId = await siteId('top-parfum')
  await db.insert(cabinetWins).values([
    { phone9: phone.last9, siteId: luxId, month: '2026-09', volumeMl: 5 },
    { phone9: phone.last9, siteId: luxId, month: '2026-10', volumeMl: 10 },
    { phone9: phone.last9, siteId: topId, month: '2026-10', volumeMl: 10 },
  ])
  const cookie = await login(phone.digits)

  const res = await app.request('/cabinet/me', {
    headers: { 'X-Site': SITE, 'X-Client-IP': uniqueIp(), Cookie: cookie },
  })
  const body = (await res.json()) as {
    orders: { number: string; source: string; total: number; shownFopDiscount: number }[]
    plates: Record<string, number>
  }

  expect(res.status).toBe(200)
  expect(body.orders).toHaveLength(1)
  expect(body.orders[0]).toMatchObject({
    number: String(luxNumber),
    source: 'Lux-Parfum',
    total: 338,
    shownFopDiscount: 24,
  })
  expect(body.plates).toMatchObject({ ordersCount: 1, spent: 314, gifts: 2, totalDiscount: 0 })
})
