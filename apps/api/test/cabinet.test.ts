import { randomInt, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eq } from 'drizzle-orm'
import { afterAll, expect, test } from 'vitest'
import { kyivMonth } from '@limans/domain/cabinet'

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
}

const ordersByToken = new Map<string, OpenCartOrder[]>()

// A stand-in for the OpenCart account API. The real one is never called.
const openCart = createServer((req, res) => {
  let raw = ''
  req.on('data', (chunk: Buffer) => {
    raw += chunk.toString()
  })
  req.on('end', () => {
    const path = (req.url ?? '').split('?')[0] ?? ''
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
    res.statusCode = 404
    res.end(JSON.stringify({ error: 'not found' }))
  })
})
await new Promise<void>(resolve => openCart.listen(0, '127.0.0.1', resolve))
process.env.OPENCART_ACCOUNT_URL = `http://127.0.0.1:${(openCart.address() as AddressInfo).port}/account`
process.env.OPENCART_ACCOUNT_KEY = 'test-key'

// The env module reads process.env on import, so the app is loaded only after the stand-in is up
const { app } = await import('../src/app.ts')
const { db } = await import('../src/db/client.ts')
const { brands, cabinetWins, images, orders, products, sections, siteProducts, sites } =
  await import('../src/db/schema.ts')

const GATEWAY_CONTROL_BASE = 'http://127.0.0.1:3191/control'
const SITE = 'lux-parfum'
const SERVER_RATE_BOTTLE = 11
const SERVER_RATE_SPRAY = 11
const SERVER_RATE_PACKING = 23

afterAll(async () => {
  await db.$client.end()
  await new Promise<void>(resolve => openCart.close(() => resolve()))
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

function newPhone() {
  const last9 = `63${randomInt(1_000_000, 9_999_999)}`
  const digits = `0${last9}`
  return {
    last9,
    digits,
    formatted: `+38 (${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 8)}-${digits.slice(8)}`,
  }
}

async function siteId(slug: string) {
  const [row] = await db.select({ id: sites.id }).from(sites).where(eq(sites.slug, slug))
  if (!row) {
    throw new Error(`site ${slug} is not seeded`)
  }
  return row.id
}

async function insertProduct(price: number) {
  const sectionSlug = `cb-section-${uid()}`
  const sectionId = firstId(
    await db
      .insert(sections)
      .values({ slug: sectionSlug, title: `${sectionSlug} title` })
      .returning({ id: sections.id })
  )
  const sku = `cb-${uid()}`
  const brandId = firstId(
    await db
      .insert(brands)
      .values({ title: `Brand ${sku}` })
      .returning({ id: brands.id })
  )
  const productId = firstId(
    await db
      .insert(products)
      .values({
        sku,
        sectionId,
        title: `Title ${sku}`,
        brandId,
        descriptionHtml: `<p>${sku}</p>`,
        isActive: true,
      })
      .returning({ id: products.id })
  )
  await db.insert(images).values({ productId, siteId: null, path: `${sku}.jpg`, width: 10, height: 10 })
  await db.insert(siteProducts).values({ siteId: await siteId(SITE), productId, price })
  return { sku, title: `Title ${sku}`, sectionSlug }
}

// The server adds a bottle and a spray per unit and one packing fee per order, and 1 UAH for the gift
function totalOf(goods: number, units: number, gift: boolean) {
  return goods + units * (SERVER_RATE_BOTTLE + SERVER_RATE_SPRAY) + SERVER_RATE_PACKING + (gift ? 1 : 0)
}

async function login(phoneDigits: string, siteSlug = SITE) {
  const res = await app.request('/cabinet/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Site': siteSlug, 'X-Client-IP': uniqueIp() },
    body: JSON.stringify({ phone: phoneDigits, code: '1234' }),
  })
  expect(res.status).toBe(200)
  const cookie = res.headers.getSetCookie()[0]?.split(';')[0]
  if (!cookie) {
    throw new Error('login did not set the cabinet cookie')
  }
  return cookie
}

async function addWin(phone9: string, month: string, volumeMl: 5 | 10 | 100) {
  return firstId(
    await db
      .insert(cabinetWins)
      .values({ phone9, siteId: await siteId(SITE), month, volumeMl })
      .returning({ id: cabinetWins.id })
  )
}

async function winOrderId(winId: number) {
  const [row] = await db.select({ orderId: cabinetWins.orderId }).from(cabinetWins).where(eq(cabinetWins.id, winId))
  return row?.orderId ?? null
}

async function setGateway(project: string, mode: string) {
  await fetch(`${GATEWAY_CONTROL_BASE}/${encodeURIComponent(project)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode }),
  })
}

async function gatewayBodies(project: string) {
  const res = await fetch(`${GATEWAY_CONTROL_BASE}/${encodeURIComponent(project)}`)
  return (await res.json()) as Record<string, unknown>[]
}

function giftItems(body: Record<string, unknown> | undefined) {
  const items = (body?.ecommerceItems ?? []) as { item_id: string }[]
  return items.filter(item => item.item_id.startsWith('CABINET-GIFT'))
}

type OrderInput = {
  project: string
  sectionSlug: string
  sku: string
  quantity: number
  phone: string
  expectedTotal: number
  cookie?: string
  attemptId?: string
  prize?: string | null
}

async function postOrder(input: OrderInput) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Site': SITE,
    'X-Site-Sections': input.sectionSlug,
    'X-Gateway-Project': input.project,
    'X-Client-IP': uniqueIp(),
  }
  if (input.cookie) {
    headers.Cookie = input.cookie
  }
  const res = await app.request('/orders', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      attemptId: input.attemptId ?? randomUUID(),
      customer: { name: 'Олена', surname: 'Коваль', phone: input.phone },
      delivery: { area: 'Київська', city: 'Київ', warehouse: 'Відділення №1', comment: '' },
      lines: [{ sku: input.sku, quantity: input.quantity }],
      prize: input.prize ?? null,
      premiumSet: false,
      fop: false,
      paymentScreenshot: null,
      expectedTotal: input.expectedTotal,
      pageUrl: 'https://shop.example/catalog/women',
      attribution: { utm_source: 'fb' },
    }),
  })
  return { status: res.status, body: (await res.json().catch(() => null)) as Record<string, unknown> | null }
}

function openCartOrder(number: number, source: string, total: number, statusId: number): OpenCartOrder {
  return {
    number,
    source,
    order_external_number: String(number),
    date: '2026-10-10 12:00:00',
    total,
    status_id: statusId,
    status: 'status',
    payment_code: 'cod',
    payment_method: 'cod',
    is_paid: false,
    fop_discount: 0,
    items: [],
  }
}

async function me(cookie: string, siteSlug: string) {
  const res = await app.request('/cabinet/me', {
    headers: { 'X-Site': siteSlug, 'X-Client-IP': uniqueIp(), Cookie: cookie },
  })
  return { status: res.status, body: (await res.json()) as { averageCheck: number | null } }
}

test("CB-8 the average check is the mean total of this site's orders with status 5 only", async () => {
  const phone = newPhone()
  ordersByToken.set(`tok-${phone.last9}`, [
    openCartOrder(1, 'Lux-Parfum', 400, 5),
    openCartOrder(2, 'Lux-Parfum', 1200, 5),
    openCartOrder(3, 'Lux-Parfum', 900, 13),
    openCartOrder(4, 'Top-Parfum', 2000, 5),
  ])

  const lux = await me(await login(phone.digits, 'lux-parfum'), 'lux-parfum')
  const top = await me(await login(phone.digits, 'top-parfum'), 'top-parfum')

  expect(lux.status).toBe(200)
  expect(lux.body.averageCheck).toBe(800)
  expect(top.status).toBe(200)
  expect(top.body.averageCheck).toBe(2000)
})

test('CB-13 only the unused win of the current Kyiv month goes into an order', async () => {
  const phone = newPhone()
  const cookie = await login(phone.digits)
  const product = await insertProduct(150)
  const month = kyivMonth(new Date())
  const [year, monthNumber] = month.split('-').map(Number) as [number, number]
  const lastMonth = monthNumber === 1 ? `${year - 1}-12` : `${year}-${String(monthNumber - 1).padStart(2, '0')}`
  const lastMonthWin = await addWin(phone.last9, lastMonth, 100)
  const project = `cb13-${uid()}`

  const withoutCurrentWin = await postOrder({
    project,
    sectionSlug: product.sectionSlug,
    sku: product.sku,
    quantity: 2,
    phone: phone.formatted,
    expectedTotal: totalOf(300, 2, false),
    cookie,
  })

  expect(withoutCurrentWin.status).toBe(200)
  expect(giftItems((await gatewayBodies(project))[0])).toEqual([])
  expect(await winOrderId(lastMonthWin)).toBeNull()

  const currentWin = await addWin(phone.last9, month, 5)
  const withCurrentWin = await postOrder({
    project,
    sectionSlug: product.sectionSlug,
    sku: product.sku,
    quantity: 2,
    phone: phone.formatted,
    expectedTotal: totalOf(300, 2, true),
    cookie,
  })

  expect(withCurrentWin.status).toBe(200)
  expect(giftItems((await gatewayBodies(project))[1])).toEqual([
    { item_id: 'CABINET-GIFT-5ML', item_name: 'Подарунок з кабінету 5 мл', price: 1, quantity: 1 },
  ])
  expect(await winOrderId(lastMonthWin)).toBeNull()
  expect(await winOrderId(currentWin)).not.toBeNull()
})

test('CB-13а a win is claimed by one order, a retry with the same attemptId carries it again, a failed send keeps it with that order', async () => {
  const product = await insertProduct(150)
  const month = kyivMonth(new Date())
  const withGift = totalOf(300, 2, true)
  const withoutGift = totalOf(300, 2, false)

  // two orders at once from one number, different attemptId
  const racer = newPhone()
  const racerCookie = await login(racer.digits)
  const racerWin = await addWin(racer.last9, month, 10)
  const raceProject = `cb13a-race-${uid()}`
  const raceAttempts = [randomUUID(), randomUUID()]
  const race = await Promise.all(
    raceAttempts.map(attemptId =>
      postOrder({
        project: raceProject,
        sectionSlug: product.sectionSlug,
        sku: product.sku,
        quantity: 2,
        phone: racer.formatted,
        expectedTotal: withGift,
        cookie: racerCookie,
        attemptId,
      })
    )
  )

  expect(race.map(result => result.status).sort()).toEqual([200, 409])
  const raceBodies = await gatewayBodies(raceProject)
  expect(raceBodies).toHaveLength(1)
  expect(giftItems(raceBodies[0])).toHaveLength(1)
  const winnerAttempt = raceAttempts[race.findIndex(result => result.status === 200)]
  if (!winnerAttempt) {
    throw new Error('no winner')
  }
  const [winnerOrder] = await db.select({ id: orders.id }).from(orders).where(eq(orders.attemptId, winnerAttempt))
  expect(await winOrderId(racerWin)).toBe(winnerOrder?.id)

  // the gateway refuses the first send, a different order must not get the gift, the retry of the first one does
  const owner = newPhone()
  const ownerCookie = await login(owner.digits)
  const ownerWin = await addWin(owner.last9, month, 10)
  const failingProject = `cb13a-fail-${uid()}`
  const otherProject = `cb13a-other-${uid()}`
  const firstAttempt = randomUUID()
  await setGateway(failingProject, 'fail')

  const failed = await postOrder({
    project: failingProject,
    sectionSlug: product.sectionSlug,
    sku: product.sku,
    quantity: 2,
    phone: owner.formatted,
    expectedTotal: withGift,
    cookie: ownerCookie,
    attemptId: firstAttempt,
  })
  expect(failed.status).toBe(502)
  const [firstOrder] = await db.select({ id: orders.id }).from(orders).where(eq(orders.attemptId, firstAttempt))
  expect(await winOrderId(ownerWin)).toBe(firstOrder?.id)

  const otherWithGift = await postOrder({
    project: otherProject,
    sectionSlug: product.sectionSlug,
    sku: product.sku,
    quantity: 2,
    phone: owner.formatted,
    expectedTotal: withGift,
    cookie: ownerCookie,
  })
  expect(otherWithGift.status).toBe(409)
  expect(otherWithGift.body).toMatchObject({ error: 'total_changed', total: withoutGift })

  const otherWithoutGift = await postOrder({
    project: otherProject,
    sectionSlug: product.sectionSlug,
    sku: product.sku,
    quantity: 2,
    phone: owner.formatted,
    expectedTotal: withoutGift,
    cookie: ownerCookie,
  })
  expect(otherWithoutGift.status).toBe(200)
  expect(giftItems((await gatewayBodies(otherProject))[0])).toEqual([])
  expect(await winOrderId(ownerWin)).toBe(firstOrder?.id)

  await setGateway(failingProject, 'ok')
  const retry = await postOrder({
    project: failingProject,
    sectionSlug: product.sectionSlug,
    sku: product.sku,
    quantity: 2,
    phone: owner.formatted,
    expectedTotal: withGift,
    cookie: ownerCookie,
    attemptId: firstAttempt,
  })
  expect(retry.status).toBe(200)
  const retryBody = (await gatewayBodies(failingProject)).at(-1)
  expect(giftItems(retryBody)).toEqual([
    { item_id: 'CABINET-GIFT-10ML', item_name: 'Подарунок з кабінету 10 мл', price: 1, quantity: 1 },
  ])
  expect(retryBody?.value).toBe(withGift)
  expect(await winOrderId(ownerWin)).toBe(firstOrder?.id)
})

test('CB-13б an order with a phone other than the cabinet session gets no gift and its total without the 1 UAH is accepted', async () => {
  const sessionPhone = newPhone()
  const otherPhone = newPhone()
  const cookie = await login(sessionPhone.digits)
  const win = await addWin(sessionPhone.last9, kyivMonth(new Date()), 10)
  const product = await insertProduct(150)
  const project = `cb13b-${uid()}`

  const result = await postOrder({
    project,
    sectionSlug: product.sectionSlug,
    sku: product.sku,
    quantity: 2,
    phone: otherPhone.formatted,
    expectedTotal: totalOf(300, 2, false),
    cookie,
  })

  expect(result.status).toBe(200)
  const [body] = await gatewayBodies(project)
  expect(giftItems(body)).toEqual([])
  expect(body?.value).toBe(totalOf(300, 2, false))
  expect(await winOrderId(win)).toBeNull()
})

test('CB-14 the gift does not count toward the 100 UAH product minimum', async () => {
  const phone = newPhone()
  const cookie = await login(phone.digits)
  const win = await addWin(phone.last9, kyivMonth(new Date()), 10)
  const below = await insertProduct(99)
  const exact = await insertProduct(50)
  const project = `cb14-${uid()}`

  // goods 99, with the 1 UAH gift the sum would be exactly 100
  const rejected = await postOrder({
    project,
    sectionSlug: below.sectionSlug,
    sku: below.sku,
    quantity: 1,
    phone: phone.formatted,
    expectedTotal: totalOf(99, 1, true),
    cookie,
  })

  expect(rejected.status).toBe(422)
  expect(rejected.body).toEqual({ error: 'below_minimum', minimum: 100 })
  expect(await gatewayBodies(project)).toEqual([])
  expect(await winOrderId(win)).toBeNull()

  const accepted = await postOrder({
    project,
    sectionSlug: exact.sectionSlug,
    sku: exact.sku,
    quantity: 2,
    phone: phone.formatted,
    expectedTotal: totalOf(100, 2, true),
    cookie,
  })

  expect(accepted.status).toBe(200)
  expect(giftItems((await gatewayBodies(project))[0])).toHaveLength(1)
})

test('CB-15 CB-17 the gateway receives the cabinet gift as CABINET-GIFT-10ML and no game prize', async () => {
  const phone = newPhone()
  const cookie = await login(phone.digits)
  await addWin(phone.last9, kyivMonth(new Date()), 10)
  const product = await insertProduct(150)
  const project = `cb15-${uid()}`
  const attemptId = randomUUID()

  const result = await postOrder({
    project,
    sectionSlug: product.sectionSlug,
    sku: product.sku,
    quantity: 2,
    phone: phone.formatted,
    expectedTotal: 368,
    cookie,
    attemptId,
    prize: '5',
  })

  expect(result.status).toBe(200)
  expect(await gatewayBodies(project)).toEqual([
    {
      type: 'order',
      project,
      subject: `${project} — Замовлення`,
      name: 'Олена',
      surname: 'Коваль',
      phone: phone.digits,
      area: 'Київська',
      city: 'Київ',
      warehouse: 'Відділення №1',
      comment: '',
      items: `${product.sku}, ${product.sku}`,
      products: `${product.sku} — ${product.title} × 2 = 300 грн; CABINET-GIFT-10ML — Подарунок з кабінету 10 мл × 1 = 1 грн`,
      premiumSet: 'Ні',
      fees: 'Флакон: 2 × 11 = 22 грн; Спрей: 2 × 11 = 22 грн; Пакування: 23 грн',
      bottleFee: 11,
      sprayFee: 11,
      packingFee: 23,
      fop: 'Оплата на ФОП - Ні',
      fopDiscount: '',
      total: '368 грн',
      value: 368,
      currency: 'UAH',
      source: 'https://shop.example/catalog/women',
      ecommerceItems: [
        { item_id: product.sku, item_name: product.title, price: 150, quantity: 2 },
        { item_id: 'CABINET-GIFT-10ML', item_name: 'Подарунок з кабінету 10 мл', price: 1, quantity: 1 },
      ],
      transaction_id: `${SITE}-${attemptId}`,
      attribution: { utm_source: 'fb' },
    },
  ])
})
