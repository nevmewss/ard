import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { afterAll, expect, test } from 'vitest'
import { kyivMonth } from '@limans/domain/cabinet'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import {
  brands,
  cabinetSessions,
  cabinetWins,
  images,
  orderLines,
  orders,
  products,
  pushDeliveries,
  pushSubscriptions,
  sections,
  siteProducts,
  sites,
  superSaleProducts,
} from '../src/db/schema.ts'
import { seedSiteSettings } from './site-settings-seed.ts'

const GATEWAY_CONTROL_BASE = 'http://127.0.0.1:3191/control'
const PHONE = '+38 (063) 581-84-20'
const PHONE9 = '635818420'

// The common rates of the test database: bottle 11, spray 11, packing 23, FOP discount 7%
const RATES = { bottleFee: 11, sprayFee: 11, packingFee: 23, fopDiscountPercent: 7 }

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

type Shop = Awaited<ReturnType<typeof setupShop>>

// One site with its own section and one product per price, sku `<prefix>-p<index>`
async function setupShop(prices: number[] = [173, 75], settings: Parameters<typeof seedSiteSettings>[1] = {}) {
  const prefix = `po-${uid()}`
  const sectionId = firstId(
    await db
      .insert(sections)
      .values({ slug: `${prefix}-section`, title: `${prefix}-section title` })
      .returning({ id: sections.id })
  )
  const siteId = firstId(
    await db
      .insert(sites)
      .values({ slug: `${prefix}-site`, title: `${prefix}-site` })
      .returning({ id: sites.id })
  )
  await seedSiteSettings(siteId, { 'cart.setPrice': 135, ...settings })
  const skus: string[] = []
  const productIds: number[] = []
  for (const [index, price] of prices.entries()) {
    const sku = `${prefix}-p${index}`
    const brandId = firstId(
      await db
        .insert(brands)
        .values({ title: `Brand ${sku}` })
        .returning({ id: brands.id })
    )
    const productId = firstId(
      await db
        .insert(products)
        .values({ sku, sectionId, title: `Title ${sku}`, brandId, descriptionHtml: `<p>${sku}</p>`, isActive: true })
        .returning({ id: products.id })
    )
    await db.insert(images).values({ productId, siteId: null, path: `${sku}.jpg`, width: 10, height: 10 })
    await db.insert(siteProducts).values({ siteId, productId, price })
    skus.push(sku)
    productIds.push(productId)
  }
  return {
    prefix,
    siteId,
    slug: `${prefix}-site`,
    sections: `${prefix}-section`,
    project: `${prefix}-project`,
    skus,
    productIds,
    titles: skus.map(sku => `Title ${sku}`),
  }
}

type OfferKind = 'gift' | 'discount' | 'delivery' | 'wheel' | 'none'

type DeliveryInput = {
  shop: Shop
  browserId: string
  offerKind: OfferKind
  giftMl?: 5 | 10 | 100
  gifts?: (5 | 10 | 100)[]
  discountPercent?: number
  status?: 'sending' | 'sent' | 'failed' | 'gone' | 'unknown'
  opened?: boolean
  wheelMl?: number | null
  orderId?: number | null
  sentAt?: Date | null
  createdAt?: Date
  body?: string
}

// Every call is the next delivery of the device: a later id means a later push
async function addDelivery(input: DeliveryInput) {
  const subscriptionId = firstId(
    await db
      .insert(pushSubscriptions)
      .values({
        siteId: input.shop.siteId,
        browserId: input.browserId,
        endpoint: `https://push.example/${randomUUID()}`,
        p256dh: 'p256dh',
        auth: 'auth',
        origin: 'https://shop.example',
      })
      .returning({ id: pushSubscriptions.id })
  )
  const token = randomBytes(32).toString('base64url')
  const id = firstId(
    await db
      .insert(pushDeliveries)
      .values({
        templateId: randomInt(1, 2_000_000_000),
        slot: new Date(),
        siteId: input.shop.siteId,
        browserId: input.browserId,
        subscriptionId,
        offerKind: input.offerKind,
        gifts: input.gifts ?? (input.giftMl === undefined ? null : [input.giftMl]),
        discountPercent: input.discountPercent ?? null,
        token,
        status: input.status ?? 'sent',
        sentAt: input.sentAt === undefined ? new Date() : input.sentAt,
        ...(input.createdAt ? { createdAt: input.createdAt } : {}),
        ...(input.body !== undefined ? { body: input.body } : {}),
        openedAt: (input.opened ?? true) ? new Date() : null,
        wheelMl: input.wheelMl ?? null,
        orderId: input.orderId ?? null,
      })
      .returning({ id: pushDeliveries.id })
  )
  return { id, token, browserId: input.browserId }
}

async function deliveryRow(id: number) {
  const [row] = await db.select().from(pushDeliveries).where(eq(pushDeliveries.id, id))
  if (!row) {
    throw new Error(`no delivery ${id}`)
  }
  return row
}

function hoursAgo(hours: number) {
  return new Date(Date.now() - hours * 3_600_000)
}

function giftOffer(token: string, giftMl: 5 | 10 | 100) {
  return { kind: 'gift', token, gifts: [giftMl], giftMl }
}

function discountOffer(token: string, percent: number) {
  return { kind: 'discount', token, percent }
}

async function pwaRequest(path: string, slug: string, init: { method?: string; body?: unknown } = {}) {
  const res = await app.request(path, {
    method: init.method ?? 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Site': slug, 'X-Client-IP': uniqueIp() },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  return { status: res.status, body: (await res.json().catch(() => null)) as Record<string, unknown> | null }
}

function getOffer(slug: string, browserId: string, attemptId?: string) {
  const query = new URLSearchParams({ browserId })
  if (attemptId) {
    query.set('attemptId', attemptId)
  }
  return pwaRequest(`/pwa/offer?${query.toString()}`, slug)
}

function pushOpen(slug: string, browserId: string, token: string) {
  return pwaRequest('/pwa/push-open', slug, { method: 'POST', body: { browserId, token } })
}

function spinWheel(slug: string, browserId: string, token: string) {
  return pwaRequest('/pwa/wheel', slug, { method: 'POST', body: { browserId, token } })
}

async function setGateway(project: string, mode: string) {
  await fetch(`${GATEWAY_CONTROL_BASE}/${encodeURIComponent(project)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode }),
  })
}

async function gatewayBodies(project: string): Promise<Record<string, unknown>[]> {
  const res = await fetch(`${GATEWAY_CONTROL_BASE}/${encodeURIComponent(project)}`)
  return (await res.json()) as Record<string, unknown>[]
}

type OrderInput = {
  lines: { sku: string; quantity: number; sale?: boolean }[]
  expectedTotal: number
  browserId?: string
  pushToken?: string
  fromApp?: boolean
  attemptId?: string
  premiumSet?: boolean
  prize?: '5' | null
  fop?: boolean
  cookie?: string
  project?: string
}

async function postOrder(shop: Shop, input: OrderInput) {
  const attemptId = input.attemptId ?? randomUUID()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Site': shop.slug,
    'X-Site-Sections': shop.sections,
    'X-Gateway-Project': input.project ?? shop.project,
    'X-Client-IP': uniqueIp(),
  }
  if (input.cookie) {
    headers.Cookie = input.cookie
  }
  const body: Record<string, unknown> = {
    attemptId,
    customer: { name: 'Олена', surname: 'Коваль', phone: PHONE },
    delivery: { area: 'Київська', city: 'Київ', warehouse: 'Відділення №1', comment: '' },
    lines: input.lines,
    prize: input.prize ?? null,
    premiumSet: input.premiumSet ?? false,
    fop: input.fop ?? false,
    paymentScreenshot: null,
    expectedTotal: input.expectedTotal,
    pageUrl: 'https://shop.example/catalog/women',
    attribution: { utm_source: 'fb' },
  }
  if (input.browserId !== undefined) {
    body.browserId = input.browserId
  }
  if (input.pushToken !== undefined) {
    body.pushToken = input.pushToken
  }
  if (input.fromApp !== undefined) {
    body.fromApp = input.fromApp
  }
  const res = await app.request('/orders', { method: 'POST', headers, body: JSON.stringify(body) })
  return { status: res.status, body: (await res.json().catch(() => null)) as Record<string, unknown> | null, attemptId }
}

async function findOrder(shop: Shop, attemptId: string) {
  const [row] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.siteId, shop.siteId), eq(orders.attemptId, attemptId)))
  return row ?? null
}

async function savedOrder(shop: Shop, attemptId: string) {
  const order = await findOrder(shop, attemptId)
  if (!order) {
    throw new Error(`order ${attemptId} is not saved`)
  }
  return order
}

async function linesOf(orderId: number) {
  return db.select().from(orderLines).where(eq(orderLines.orderId, orderId))
}

function conflict(total: number, extra: Record<string, unknown> = {}) {
  return { error: 'total_changed', total, premiumSetPrice: 135, ...RATES, ...extra }
}

// A cabinet session of the shop and an unused win of the current Kyiv month for the phone of the order
async function addCabinetGift(shop: Shop, volumeMl: 5 | 10 | 100) {
  const token = randomBytes(32).toString('base64url')
  await db.insert(cabinetSessions).values({
    tokenHash: createHash('sha256').update(token).digest('hex'),
    siteId: shop.siteId,
    phone9: PHONE9,
    opencartToken: 'tok',
    expiresAt: new Date(Date.now() + 3_600_000),
  })
  const winId = firstId(
    await db
      .insert(cabinetWins)
      .values({ phone9: PHONE9, siteId: shop.siteId, month: kyivMonth(new Date()), volumeMl })
      .returning({ id: cabinetWins.id })
  )
  return { cookie: `cabinet_session=${token}`, winId }
}

async function winOrderId(winId: number) {
  const [row] = await db.select({ orderId: cabinetWins.orderId }).from(cabinetWins).where(eq(cabinetWins.id, winId))
  return row?.orderId ?? null
}

test('PO-1 the offer of a device is its last delivery with status sent or unknown that was opened, has an offer and was not taken by an order', async () => {
  const shop = await setupShop()
  const sentBrowser = randomUUID()
  const unknownBrowser = randomUUID()
  const sent = await addDelivery({ shop, browserId: sentBrowser, offerKind: 'gift', giftMl: 10, status: 'sent' })
  const unknown = await addDelivery({
    shop,
    browserId: unknownBrowser,
    offerKind: 'discount',
    discountPercent: 20,
    status: 'unknown',
  })

  const sentAnswer = await getOffer(shop.slug, sentBrowser)
  const unknownAnswer = await getOffer(shop.slug, unknownBrowser)

  expect(sentAnswer.status).toBe(200)
  expect(sentAnswer.body?.offer).toEqual(giftOffer(sent.token, 10))
  expect(unknownAnswer.status).toBe(200)
  expect(unknownAnswer.body?.offer).toEqual(discountOffer(unknown.token, 20))
})

test('PO-1 a delivery that was not opened, has no offer, is taken by an order or has a status other than sent and unknown gives no offer', async () => {
  const shop = await setupShop()
  const notOpened = randomUUID()
  const noOffer = randomUUID()
  const taken = randomUUID()
  const failed = randomUUID()
  await addDelivery({ shop, browserId: notOpened, offerKind: 'gift', giftMl: 5, opened: false })
  await addDelivery({ shop, browserId: noOffer, offerKind: 'none' })
  await addDelivery({ shop, browserId: taken, offerKind: 'gift', giftMl: 5, orderId: 2_000_000_001 })
  await addDelivery({ shop, browserId: failed, offerKind: 'gift', giftMl: 5, status: 'failed' })

  const answers = await Promise.all(
    [notOpened, noOffer, taken, failed].map(browserId => getOffer(shop.slug, browserId))
  )

  expect(answers.map(answer => answer.status)).toEqual([200, 200, 200, 200])
  expect(answers.map(answer => answer.body?.offer)).toEqual([null, null, null, null])
})

test('PO-1 any later delivered push ends the earlier offer, even a push without an offer, and a later failed push does not', async () => {
  const shop = await setupShop()
  const ended = randomUUID()
  const kept = randomUUID()
  await addDelivery({ shop, browserId: ended, offerKind: 'gift', giftMl: 5 })
  await addDelivery({ shop, browserId: ended, offerKind: 'none', opened: false })
  const keptGift = await addDelivery({ shop, browserId: kept, offerKind: 'gift', giftMl: 5 })
  await addDelivery({ shop, browserId: kept, offerKind: 'none', opened: false, status: 'failed' })

  const endedAnswer = await getOffer(shop.slug, ended)
  const keptAnswer = await getOffer(shop.slug, kept)

  expect(endedAnswer.body?.offer).toBeNull()
  expect(keptAnswer.body?.offer).toEqual(giftOffer(keptGift.token, 5))
})

test('PO-1 an offer taken by an order that did not reach the gateway is alive for the same attemptId only', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'gift', giftMl: 5 })
  await setGateway(shop.project, 'fail')
  const attemptId = randomUUID()
  const failed = await postOrder(shop, {
    lines: [{ sku: shop.skus[0]!, quantity: 1 }],
    expectedTotal: 219,
    browserId,
    pushToken: delivery.token,
    attemptId,
  })
  expect(failed.status).toBe(502)
  const order = await savedOrder(shop, attemptId)
  expect((await deliveryRow(delivery.id)).orderId).toBe(order.id)

  const same = await getOffer(shop.slug, browserId, attemptId)
  const other = await getOffer(shop.slug, browserId, randomUUID())
  const without = await getOffer(shop.slug, browserId)

  expect(same.body?.offer).toEqual(giftOffer(delivery.token, 5))
  expect(other.body?.offer).toBeNull()
  expect(without.body?.offer).toBeNull()
})

test('PO-2 a token opens only for the browserId and the site it was sent to, a forwarded link answers 200 with null and marks nothing', async () => {
  const shop = await setupShop()
  const otherShop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'gift', giftMl: 5, opened: false })

  const otherBrowser = await pushOpen(shop.slug, randomUUID(), delivery.token)
  const otherSite = await pushOpen(otherShop.slug, browserId, delivery.token)
  const unknownToken = await pushOpen(shop.slug, browserId, randomBytes(32).toString('base64url'))

  expect([otherBrowser, otherSite, unknownToken].map(answer => answer.status)).toEqual([200, 200, 200])
  expect([otherBrowser, otherSite, unknownToken].map(answer => answer.body)).toEqual([
    { offer: null },
    { offer: null },
    { offer: null },
  ])
  expect((await deliveryRow(delivery.id)).openedAt).toBeNull()
})

test('PO-2 the right token sets opened_at once, a repeated press does not move it, and the answer is the live offer', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'discount', discountPercent: 10, opened: false })

  const first = await pushOpen(shop.slug, browserId, delivery.token)
  const openedAt = (await deliveryRow(delivery.id)).openedAt
  const second = await pushOpen(shop.slug, browserId, delivery.token)

  expect(first.status).toBe(200)
  expect(first.body).toEqual({ offer: discountOffer(delivery.token, 10) })
  expect(openedAt).toBeInstanceOf(Date)
  expect(second.body).toEqual({ offer: discountOffer(delivery.token, 10) })
  expect((await deliveryRow(delivery.id)).openedAt).toEqual(openedAt)
})

test('PO-2 pressing an old push after a newer one came opens the app without an offer', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const old = await addDelivery({ shop, browserId, offerKind: 'gift', giftMl: 5, opened: false })
  const latest = await addDelivery({ shop, browserId, offerKind: 'discount', discountPercent: 20, opened: false })

  const oldAnswer = await pushOpen(shop.slug, browserId, old.token)
  const latestAnswer = await pushOpen(shop.slug, browserId, latest.token)

  expect(oldAnswer.status).toBe(200)
  expect(oldAnswer.body).toEqual({ offer: null })
  expect(latestAnswer.body).toEqual({ offer: discountOffer(latest.token, 20) })
})

test('PO-3 the first spin of a live wheel picks 5 or 10 ml and writes it to wheel_ml, a repeat answers the same, and the offer shows it', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'wheel' })

  const first = await spinWheel(shop.slug, browserId, delivery.token)
  const second = await spinWheel(shop.slug, browserId, delivery.token)

  expect(first.status).toBe(200)
  const picked = first.body?.wheelMl
  expect([5, 10]).toContain(picked)
  expect(second.body).toEqual({ wheelMl: picked })
  expect((await deliveryRow(delivery.id)).wheelMl).toBe(picked)
  expect((await getOffer(shop.slug, browserId)).body?.offer).toEqual({
    kind: 'wheel',
    token: delivery.token,
    wheelMl: picked,
  })
})

test('PO-3 the wheel picks 5 and 10 ml about equally', async () => {
  const shop = await setupShop()
  const picks: unknown[] = []
  for (let i = 0; i < 60; i++) {
    const browserId = randomUUID()
    const delivery = await addDelivery({ shop, browserId, offerKind: 'wheel' })
    picks.push((await spinWheel(shop.slug, browserId, delivery.token)).body?.wheelMl)
  }

  const fives = picks.filter(pick => pick === 5).length
  const tens = picks.filter(pick => pick === 10).length

  expect(fives + tens).toBe(60)
  expect(fives).toBeGreaterThanOrEqual(10)
  expect(tens).toBeGreaterThanOrEqual(10)
})

test('PO-3 a token that is not a live wheel of this device answers 409 offer_gone and spins nothing', async () => {
  const shop = await setupShop()
  const foreignOwner = randomUUID()
  const foreign = await addDelivery({ shop, browserId: foreignOwner, offerKind: 'wheel' })
  const giftBrowser = randomUUID()
  const gift = await addDelivery({ shop, browserId: giftBrowser, offerKind: 'gift', giftMl: 5 })
  const oldBrowser = randomUUID()
  const old = await addDelivery({ shop, browserId: oldBrowser, offerKind: 'wheel' })
  await addDelivery({ shop, browserId: oldBrowser, offerKind: 'none', opened: false })
  const takenBrowser = randomUUID()
  const taken = await addDelivery({ shop, browserId: takenBrowser, offerKind: 'wheel', orderId: 2_000_000_002 })
  const unopenedBrowser = randomUUID()
  const unopened = await addDelivery({ shop, browserId: unopenedBrowser, offerKind: 'wheel', opened: false })

  const answers = [
    await spinWheel(shop.slug, randomUUID(), foreign.token),
    await spinWheel(shop.slug, giftBrowser, gift.token),
    await spinWheel(shop.slug, oldBrowser, old.token),
    await spinWheel(shop.slug, takenBrowser, taken.token),
    await spinWheel(shop.slug, unopenedBrowser, unopened.token),
    await spinWheel(shop.slug, foreignOwner, randomBytes(32).toString('base64url')),
  ]

  expect(answers.map(answer => answer.status)).toEqual([409, 409, 409, 409, 409, 409])
  expect(answers.map(answer => answer.body)).toEqual(Array(6).fill({ error: 'offer_gone' }))
  const rows = await Promise.all([foreign, gift, old, taken, unopened].map(delivery => deliveryRow(delivery.id)))
  expect(rows.map(row => row.wheelMl)).toEqual([null, null, null, null, null])
})

test('PO-4 an order without pushToken is ordinary and leaves the offer free, an order with the token of the live offer of its device is a push order', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'gift', giftMl: 5 })
  const sku = shop.skus[0]!

  const ordinary = await postOrder(shop, { lines: [{ sku, quantity: 1 }], expectedTotal: 218, browserId })

  expect(ordinary.status).toBe(200)
  expect(await gatewayBodies(shop.project)).toHaveLength(1)
  expect(Object.keys((await gatewayBodies(shop.project))[0]!)).not.toContain('push')
  expect((await deliveryRow(delivery.id)).orderId).toBeNull()

  const push = await postOrder(shop, {
    lines: [{ sku, quantity: 1 }],
    expectedTotal: 219,
    browserId,
    pushToken: delivery.token,
  })

  expect(push.status).toBe(200)
  const order = await savedOrder(shop, push.attemptId)
  expect((await deliveryRow(delivery.id)).orderId).toBe(order.id)
  expect((await gatewayBodies(shop.project))[1]?.push).toBe('5 мл подарок')
})

test('PO-4 an order with the token of a wheel that was not spun is an ordinary order, the cabinet gift goes into it and the offer stays free', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'wheel' })
  const gift = await addCabinetGift(shop, 5)

  const result = await postOrder(shop, {
    lines: [{ sku: shop.skus[0]!, quantity: 1 }],
    expectedTotal: 219,
    browserId,
    pushToken: delivery.token,
    cookie: gift.cookie,
  })

  expect(result.status).toBe(200)
  const order = await savedOrder(shop, result.attemptId)
  expect((await linesOf(order.id)).map(line => line.sku).sort()).toEqual([shop.skus[0], 'CABINET-GIFT-5ML'].sort())
  expect(Object.keys((await gatewayBodies(shop.project))[0]!)).not.toContain('push')
  expect((await deliveryRow(delivery.id)).orderId).toBeNull()
  expect(await winOrderId(gift.winId)).toBe(order.id)
})

test('PO-5 a discount order prices every product line by the push price and leaves the fees and the premium set whole', async () => {
  const shop = await setupShop([173, 75])
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'discount', discountPercent: 20 })
  const [skuA, skuB] = shop.skus as [string, string]
  const [titleA, titleB] = shop.titles as [string, string]

  // 138 + 2 * 60 + premium set 135 + bottle 33 + spray 33 + packing 23
  const result = await postOrder(shop, {
    lines: [
      { sku: skuA, quantity: 1 },
      { sku: skuB, quantity: 2 },
    ],
    premiumSet: true,
    expectedTotal: 482,
    browserId,
    pushToken: delivery.token,
  })

  expect(result.status).toBe(200)
  const order = await savedOrder(shop, result.attemptId)
  expect(order).toMatchObject({ bottle: 33, spray: 33, packing: 23, fopDiscount: 0, total: 482 })
  const lines = await linesOf(order.id)
  expect(lines.map(line => [line.kind, line.sku, line.price, line.quantity]).sort()).toEqual(
    [
      ['product', skuA, 138, 1],
      ['product', skuB, 60, 2],
      ['premium_set', 'PREMIUM-SET', 135, 1],
    ].sort()
  )
  const [body] = await gatewayBodies(shop.project)
  expect(body).toMatchObject({
    fees: 'Флакон: 3 × 11 = 33 грн; Спрей: 3 × 11 = 33 грн; Пакування: 23 грн',
    total: '482 грн',
    value: 482,
  })
  expect(body?.products).toContain(`${skuA} — ${titleA} × 1 = 138 грн; ${skuB} — ${titleB} × 2 = 120 грн`)
})

test('PO-5 the push price is taken from the sale price of a super sale line, not from the site price', async () => {
  const shop = await setupShop([199], { 'sale.timerMinutes': 5 })
  await db.insert(superSaleProducts).values({ siteId: shop.siteId, productId: shop.productIds[0]!, salePrice: 149 })
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'discount', discountPercent: 20 })

  // floor((149 * 80 + 50) / 100) = 119, the site price 199 would give 159, plus bottle 11, spray 11, packing 23
  const result = await postOrder(shop, {
    lines: [{ sku: shop.skus[0]!, quantity: 1, sale: true }],
    expectedTotal: 164,
    browserId,
    pushToken: delivery.token,
  })

  expect(result.status).toBe(200)
  const order = await savedOrder(shop, result.attemptId)
  expect(order.total).toBe(164)
  expect(await linesOf(order.id)).toEqual([expect.objectContaining({ sku: shop.skus[0], price: 119, sale: true })])
})

test('PO-6 a gift order carries the line PUSH-GIFT-<n>ML for 1 UAH outside the units and the fees, and the 1 UAH is in the total', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'gift', giftMl: 5 })
  const sku = shop.skus[0]!
  const title = shop.titles[0]!

  // 2 * 173 + bottle 22 + spray 22 + packing 23 + gift 1
  const result = await postOrder(shop, {
    lines: [{ sku, quantity: 2 }],
    expectedTotal: 414,
    browserId,
    pushToken: delivery.token,
  })

  expect(result.status).toBe(200)
  const order = await savedOrder(shop, result.attemptId)
  expect(order).toMatchObject({ bottle: 22, spray: 22, packing: 23, total: 414 })
  expect(
    (await linesOf(order.id)).map(line => [line.kind, line.sku, line.title, line.price, line.quantity, line.productId])
  ).toEqual(
    expect.arrayContaining([
      ['prize', 'PUSH-GIFT-5ML', 'Подарунок з пуша 5 мл', 1, 1, null],
      ['product', sku, title, 173, 2, shop.productIds[0]],
    ])
  )
  const [body] = await gatewayBodies(shop.project)
  expect(body).toMatchObject({
    items: `${sku}, ${sku}`,
    products: `${sku} — ${title} × 2 = 346 грн; PUSH-GIFT-5ML — Подарунок з пуша 5 мл × 1 = 1 грн`,
    fees: 'Флакон: 2 × 11 = 22 грн; Спрей: 2 × 11 = 22 грн; Пакування: 23 грн',
    value: 414,
  })
})

test('PO-6 the prize of the game does not go into an order with a push gift, there is one flask for 1 UAH', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'gift', giftMl: 5 })

  // 173 + bottle 11 + spray 11 + packing 23 + one flask 1
  const result = await postOrder(shop, {
    lines: [{ sku: shop.skus[0]!, quantity: 1 }],
    prize: '5',
    expectedTotal: 219,
    browserId,
    pushToken: delivery.token,
  })

  expect(result.status).toBe(200)
  const order = await savedOrder(shop, result.attemptId)
  expect(order.total).toBe(219)
  expect((await linesOf(order.id)).filter(line => line.kind === 'prize').map(line => line.sku)).toEqual([
    'PUSH-GIFT-5ML',
  ])
})

test('PO-6 a free delivery offer does not change the money: no gift line and the sum of an ordinary order', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'delivery' })

  const result = await postOrder(shop, {
    lines: [{ sku: shop.skus[0]!, quantity: 1 }],
    expectedTotal: 218,
    browserId,
    pushToken: delivery.token,
  })

  expect(result.status).toBe(200)
  const order = await savedOrder(shop, result.attemptId)
  expect(order.total).toBe(218)
  expect((await linesOf(order.id)).map(line => line.kind)).toEqual(['product'])
  expect((await gatewayBodies(shop.project))[0]?.push).toBe('бесплатная доставка')
  expect((await deliveryRow(delivery.id)).orderId).toBe(order.id)
})

test('PO-7 a push order does not take the cabinet gift, the win stays unused', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'gift', giftMl: 10 })
  const gift = await addCabinetGift(shop, 5)

  const result = await postOrder(shop, {
    lines: [{ sku: shop.skus[0]!, quantity: 1 }],
    expectedTotal: 219,
    browserId,
    pushToken: delivery.token,
    cookie: gift.cookie,
  })

  expect(result.status).toBe(200)
  const order = await savedOrder(shop, result.attemptId)
  expect((await linesOf(order.id)).map(line => line.sku).sort()).toEqual([shop.skus[0], 'PUSH-GIFT-10ML'].sort())
  expect(await winOrderId(gift.winId)).toBeNull()
})

test('PO-7 an order without pushToken takes the cabinet gift and leaves the push offer free', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'gift', giftMl: 10 })
  const gift = await addCabinetGift(shop, 5)

  const result = await postOrder(shop, {
    lines: [{ sku: shop.skus[0]!, quantity: 1 }],
    expectedTotal: 219,
    browserId,
    cookie: gift.cookie,
  })

  expect(result.status).toBe(200)
  const order = await savedOrder(shop, result.attemptId)
  expect((await linesOf(order.id)).map(line => line.sku).sort()).toEqual([shop.skus[0], 'CABINET-GIFT-5ML'].sort())
  expect(Object.keys((await gatewayBodies(shop.project))[0]!)).not.toContain('push')
  expect(await winOrderId(gift.winId)).toBe(order.id)
  expect((await deliveryRow(delivery.id)).orderId).toBeNull()
})

test('PO-8 one offer is one order: a second order with the same token is 409 with pushOffer null and the sum of an ordinary order, and it is not saved', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'gift', giftMl: 5 })
  const lines = [{ sku: shop.skus[0]!, quantity: 1 }]
  const first = await postOrder(shop, { lines, expectedTotal: 219, browserId, pushToken: delivery.token })
  expect(first.status).toBe(200)
  const firstOrder = await savedOrder(shop, first.attemptId)

  const second = await postOrder(shop, { lines, expectedTotal: 219, browserId, pushToken: delivery.token })

  expect(second.status).toBe(409)
  expect(second.body).toEqual(conflict(218, { pushOffer: null }))
  expect(await findOrder(shop, second.attemptId)).toBeNull()
  expect(await gatewayBodies(shop.project)).toHaveLength(1)
  expect((await deliveryRow(delivery.id)).orderId).toBe(firstOrder.id)
})

test('PO-8 two orders at once with one token give one 200 and one 409, one saved order and one gateway body', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'gift', giftMl: 5 })
  const lines = [{ sku: shop.skus[0]!, quantity: 1 }]

  const results = await Promise.all([
    postOrder(shop, { lines, expectedTotal: 219, browserId, pushToken: delivery.token }),
    postOrder(shop, { lines, expectedTotal: 219, browserId, pushToken: delivery.token }),
  ])

  expect(results.map(result => result.status).sort()).toEqual([200, 409])
  const saved = await Promise.all(results.map(result => findOrder(shop, result.attemptId)))
  expect(saved.filter(order => order !== null)).toHaveLength(1)
  expect(await gatewayBodies(shop.project)).toHaveLength(1)
  const winner = saved.find(order => order !== null)!
  expect((await deliveryRow(delivery.id)).orderId).toBe(winner.id)
})

test('PO-8 an order that did not reach the gateway keeps its offer: the same attemptId carries it again, another attemptId gets 409', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'gift', giftMl: 5 })
  const lines = [{ sku: shop.skus[0]!, quantity: 1 }]
  await setGateway(shop.project, 'fail')
  const failed = await postOrder(shop, { lines, expectedTotal: 219, browserId, pushToken: delivery.token })
  expect(failed.status).toBe(502)
  const order = await savedOrder(shop, failed.attemptId)

  const other = await postOrder(shop, { lines, expectedTotal: 219, browserId, pushToken: delivery.token })
  await setGateway(shop.project, 'ok')
  const retry = await postOrder(shop, {
    lines,
    expectedTotal: 219,
    browserId,
    pushToken: delivery.token,
    attemptId: failed.attemptId,
  })

  expect(other.status).toBe(409)
  expect(other.body).toEqual(conflict(218, { pushOffer: null }))
  expect(retry.status).toBe(200)
  expect((await deliveryRow(delivery.id)).orderId).toBe(order.id)
  expect((await gatewayBodies(shop.project)).at(-1)?.push).toBe('5 мл подарок')
})

test('PO-8 an order deleted in the admin does not give the offer back', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'gift', giftMl: 5 })
  const lines = [{ sku: shop.skus[0]!, quantity: 1 }]
  const first = await postOrder(shop, { lines, expectedTotal: 219, browserId, pushToken: delivery.token })
  expect(first.status).toBe(200)
  const firstOrder = await savedOrder(shop, first.attemptId)
  await db.delete(orders).where(eq(orders.id, firstOrder.id))

  const offer = await getOffer(shop.slug, browserId)
  const again = await postOrder(shop, { lines, expectedTotal: 219, browserId, pushToken: delivery.token })

  expect(offer.body?.offer).toBeNull()
  expect(again.status).toBe(409)
  expect(again.body).toEqual(conflict(218, { pushOffer: null }))
  expect((await deliveryRow(delivery.id)).orderId).toBe(firstOrder.id)
})

test('PO-9 the FOP discount is a percent of the sum with the push prices, and the total of the order is not changed', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'discount', discountPercent: 20 })
  const sku = shop.skus[0]!
  const title = shop.titles[0]!

  // 138 + 11 + 11 + 23 = 183, the FOP discount is 7% of 183 = 13, not of 218 and not of 218 minus 20%
  const result = await postOrder(shop, {
    lines: [{ sku, quantity: 1 }],
    fop: true,
    expectedTotal: 170,
    browserId,
    pushToken: delivery.token,
  })

  expect(result.status).toBe(200)
  expect(await savedOrder(shop, result.attemptId)).toMatchObject({ fop: true, fopDiscount: 13, total: 170 })
  const [body] = await gatewayBodies(shop.project)
  expect(body).toMatchObject({
    fop: 'Оплата на ФОП - Так',
    fopDiscount: '13 грн',
    total: '170 грн',
    value: 170,
    push: 'скидка 20%',
    products: `${sku} — ${title} × 1 = 138 грн`,
    ecommerceItems: [{ item_id: sku, item_name: title, price: 138, quantity: 1 }],
  })
})

test('PO-10 the minimum of 100 is counted by the push prices: goods that the discount brings under 100 are 422 below_minimum, goods of exactly 100 pass', async () => {
  const shop = await setupShop([120, 125])
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'discount', discountPercent: 20 })
  const [skuLow, skuEdge] = shop.skus as [string, string]

  // 120 at 20% is 96
  const below = await postOrder(shop, {
    lines: [{ sku: skuLow, quantity: 1 }],
    expectedTotal: 141,
    browserId,
    pushToken: delivery.token,
  })

  expect(below.status).toBe(422)
  expect(below.body).toEqual({ error: 'below_minimum', minimum: 100 })
  expect(await findOrder(shop, below.attemptId)).toBeNull()
  expect(await gatewayBodies(shop.project)).toEqual([])
  expect((await deliveryRow(delivery.id)).orderId).toBeNull()

  // 125 at 20% is exactly 100, plus bottle 11, spray 11, packing 23
  const edge = await postOrder(shop, {
    lines: [{ sku: skuEdge, quantity: 1 }],
    expectedTotal: 145,
    browserId,
    pushToken: delivery.token,
  })

  expect(edge.status).toBe(200)
  expect((await savedOrder(shop, edge.attemptId)).total).toBe(145)
})

test('PO-11 a sum that differs from expectedTotal is 409 total_changed with the total of the order with the live offer and the offer itself, and nothing is saved', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'discount', discountPercent: 20 })

  const result = await postOrder(shop, {
    lines: [{ sku: shop.skus[0]!, quantity: 1 }],
    expectedTotal: 218,
    browserId,
    pushToken: delivery.token,
  })

  expect(result.status).toBe(409)
  expect(result.body).toEqual(conflict(183, { pushOffer: discountOffer(delivery.token, 20) }))
  expect(await findOrder(shop, result.attemptId)).toBeNull()
  expect(await gatewayBodies(shop.project)).toEqual([])
  expect((await deliveryRow(delivery.id)).orderId).toBeNull()
})

test('PO-11 a pushToken that no longer has an offer is 409 with pushOffer null even when the sum is the same', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const old = await addDelivery({ shop, browserId, offerKind: 'gift', giftMl: 5 })
  await addDelivery({ shop, browserId, offerKind: 'none', opened: false })

  const result = await postOrder(shop, {
    lines: [{ sku: shop.skus[0]!, quantity: 1 }],
    expectedTotal: 218,
    browserId,
    pushToken: old.token,
  })

  expect(result.status).toBe(409)
  expect(result.body).toEqual(conflict(218, { pushOffer: null }))
  expect(await findOrder(shop, result.attemptId)).toBeNull()
  expect(await gatewayBodies(shop.project)).toEqual([])
})

test('PO-11 the token of another device is 409 even when the sum is right, with the live offer of the device of the order and its total', async () => {
  const shop = await setupShop()
  const ownBrowser = randomUUID()
  const own = await addDelivery({ shop, browserId: ownBrowser, offerKind: 'discount', discountPercent: 20 })
  const foreign = await addDelivery({ shop, browserId: randomUUID(), offerKind: 'gift', giftMl: 5 })

  const result = await postOrder(shop, {
    lines: [{ sku: shop.skus[0]!, quantity: 1 }],
    expectedTotal: 183,
    browserId: ownBrowser,
    pushToken: foreign.token,
  })

  expect(result.status).toBe(409)
  expect(result.body).toEqual(conflict(183, { pushOffer: discountOffer(own.token, 20) }))
  expect(await findOrder(shop, result.attemptId)).toBeNull()
  expect((await deliveryRow(own.id)).orderId).toBeNull()
  expect((await deliveryRow(foreign.id)).orderId).toBeNull()
})

test('PO-11 without pushToken the 409 has no pushOffer field even when the device has a live offer', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  await addDelivery({ shop, browserId, offerKind: 'discount', discountPercent: 20 })

  const result = await postOrder(shop, { lines: [{ sku: shop.skus[0]!, quantity: 1 }], expectedTotal: 999, browserId })

  expect(result.status).toBe(409)
  expect(result.body).toEqual(conflict(218))
})

test('PO-12 the gateway receives the exact body of a push order: push prices in the lines, the gift line before the set, the field push, no from_app', async () => {
  const shop = await setupShop([173, 75])
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'wheel', wheelMl: 10 })
  const [skuA, skuB] = shop.skus as [string, string]
  const [titleA, titleB] = shop.titles as [string, string]

  // 75 + 2 * 173 + gift 1 + premium set 135 + bottle 33 + spray 33 + packing 23
  const result = await postOrder(shop, {
    lines: [
      { sku: skuB, quantity: 1 },
      { sku: skuA, quantity: 2 },
    ],
    premiumSet: true,
    fromApp: true,
    expectedTotal: 646,
    browserId,
    pushToken: delivery.token,
  })

  expect(result.status).toBe(200)
  const order = await savedOrder(shop, result.attemptId)
  const setTitle = (await linesOf(order.id)).find(line => line.kind === 'premium_set')!.title
  expect(await gatewayBodies(shop.project)).toEqual([
    {
      type: 'order',
      project: shop.project,
      subject: `${shop.project} — Замовлення`,
      name: 'Олена',
      surname: 'Коваль',
      phone: '0635818420',
      area: 'Київська',
      city: 'Київ',
      warehouse: 'Відділення №1',
      comment: '',
      items: `${skuB}, ${skuA}, ${skuA}`,
      products:
        `${skuB} — ${titleB} × 1 = 75 грн; ${skuA} — ${titleA} × 2 = 346 грн; ` +
        `PUSH-GIFT-10ML — Подарунок з пуша 10 мл × 1 = 1 грн; PREMIUM-SET — ${setTitle} × 1 = 135 грн`,
      premiumSet: 'Так, 135 грн',
      fees: 'Флакон: 3 × 11 = 33 грн; Спрей: 3 × 11 = 33 грн; Пакування: 23 грн',
      bottleFee: 11,
      sprayFee: 11,
      packingFee: 23,
      fop: 'Оплата на ФОП - Ні',
      fopDiscount: '',
      total: '646 грн',
      value: 646,
      currency: 'UAH',
      source: 'https://shop.example/catalog/women',
      ecommerceItems: [
        { item_id: skuB, item_name: titleB, price: 75, quantity: 1 },
        { item_id: skuA, item_name: titleA, price: 173, quantity: 2 },
        { item_id: 'PUSH-GIFT-10ML', item_name: 'Подарунок з пуша 10 мл', price: 1, quantity: 1 },
        { item_id: 'PREMIUM-SET', item_name: setTitle, price: 135, quantity: 1 },
      ],
      transaction_id: `${shop.slug}-${result.attemptId}`,
      attribution: { utm_source: 'fb' },
      push: 'барабан, 10 мл подарок',
    },
  ])
})

test('PO-12 the gateway body of an ordinary order of a device with a live offer is the body of an ordinary order, without the field push', async () => {
  const shop = await setupShop([173, 75])
  const browserId = randomUUID()
  await addDelivery({ shop, browserId, offerKind: 'wheel', wheelMl: 10 })
  const [skuA, skuB] = shop.skus as [string, string]
  const [titleA, titleB] = shop.titles as [string, string]

  // 75 + 2 * 173 + premium set 135 + bottle 33 + spray 33 + packing 23
  const result = await postOrder(shop, {
    lines: [
      { sku: skuB, quantity: 1 },
      { sku: skuA, quantity: 2 },
    ],
    premiumSet: true,
    expectedTotal: 645,
    browserId,
  })

  expect(result.status).toBe(200)
  const order = await savedOrder(shop, result.attemptId)
  const setTitle = (await linesOf(order.id)).find(line => line.kind === 'premium_set')!.title
  expect(await gatewayBodies(shop.project)).toEqual([
    {
      type: 'order',
      project: shop.project,
      subject: `${shop.project} — Замовлення`,
      name: 'Олена',
      surname: 'Коваль',
      phone: '0635818420',
      area: 'Київська',
      city: 'Київ',
      warehouse: 'Відділення №1',
      comment: '',
      items: `${skuB}, ${skuA}, ${skuA}`,
      products: `${skuB} — ${titleB} × 1 = 75 грн; ${skuA} — ${titleA} × 2 = 346 грн; PREMIUM-SET — ${setTitle} × 1 = 135 грн`,
      premiumSet: 'Так, 135 грн',
      fees: 'Флакон: 3 × 11 = 33 грн; Спрей: 3 × 11 = 33 грн; Пакування: 23 грн',
      bottleFee: 11,
      sprayFee: 11,
      packingFee: 23,
      fop: 'Оплата на ФОП - Ні',
      fopDiscount: '',
      total: '645 грн',
      value: 645,
      currency: 'UAH',
      source: 'https://shop.example/catalog/women',
      ecommerceItems: [
        { item_id: skuB, item_name: titleB, price: 75, quantity: 1 },
        { item_id: skuA, item_name: titleA, price: 173, quantity: 2 },
        { item_id: 'PREMIUM-SET', item_name: setTitle, price: 135, quantity: 1 },
      ],
      transaction_id: `${shop.slug}-${result.attemptId}`,
      attribution: { utm_source: 'fb' },
    },
  ])
})

test('PO-14 from_app is true only for fromApp true, a missing fromApp and false give false, a retry replaces it, and the gateway body has no such key', async () => {
  const shop = await setupShop()
  const lines = [{ sku: shop.skus[0]!, quantity: 1 }]
  const fromApp = await postOrder(shop, { lines, expectedTotal: 218, fromApp: true })
  const notFromApp = await postOrder(shop, { lines, expectedTotal: 218, fromApp: false })
  const absent = await postOrder(shop, { lines, expectedTotal: 218 })

  expect([fromApp.status, notFromApp.status, absent.status]).toEqual([200, 200, 200])
  expect((await savedOrder(shop, fromApp.attemptId)).fromApp).toBe(true)
  expect((await savedOrder(shop, notFromApp.attemptId)).fromApp).toBe(false)
  expect((await savedOrder(shop, absent.attemptId)).fromApp).toBe(false)
  const bodyKeys = (await gatewayBodies(shop.project)).flatMap(body => Object.keys(body))
  expect(bodyKeys.filter(key => /from_?app/i.test(key))).toEqual([])

  const retryProject = `${shop.prefix}-retry`
  await setGateway(retryProject, 'fail')
  const failed = await postOrder(shop, { lines, expectedTotal: 218, fromApp: true, project: retryProject })
  expect(failed.status).toBe(502)
  expect((await savedOrder(shop, failed.attemptId)).fromApp).toBe(true)
  await setGateway(retryProject, 'ok')
  const retry = await postOrder(shop, {
    lines,
    expectedTotal: 218,
    fromApp: false,
    project: retryProject,
    attemptId: failed.attemptId,
  })
  expect(retry.status).toBe(200)
  expect((await savedOrder(shop, failed.attemptId)).fromApp).toBe(false)
})

test('PO-15 an opened offer is over 24 hours after sent_at for a sent delivery and after created_at for an unknown one, and the offer of 23 hours is alive', async () => {
  const shop = await setupShop()
  const liveSent = randomUUID()
  const liveUnknown = randomUUID()
  const oldSent = randomUUID()
  const oldUnknown = randomUUID()
  const sentLastAgo = randomUUID()
  const live = await addDelivery({ shop, browserId: liveSent, offerKind: 'gift', giftMl: 10, sentAt: hoursAgo(23) })
  const liveU = await addDelivery({
    shop,
    browserId: liveUnknown,
    offerKind: 'discount',
    discountPercent: 20,
    status: 'unknown',
    sentAt: null,
    createdAt: hoursAgo(23),
  })
  await addDelivery({ shop, browserId: oldSent, offerKind: 'gift', giftMl: 10, sentAt: hoursAgo(25) })
  await addDelivery({
    shop,
    browserId: oldUnknown,
    offerKind: 'discount',
    discountPercent: 20,
    status: 'unknown',
    sentAt: null,
    createdAt: hoursAgo(25),
  })
  // created long ago but sent 1 hour ago: a sent delivery is counted from sent_at
  const sentRecently = await addDelivery({
    shop,
    browserId: sentLastAgo,
    offerKind: 'gift',
    giftMl: 5,
    sentAt: hoursAgo(1),
    createdAt: hoursAgo(30),
  })

  expect((await getOffer(shop.slug, liveSent)).body?.offer).toEqual(giftOffer(live.token, 10))
  expect((await getOffer(shop.slug, liveUnknown)).body?.offer).toEqual(discountOffer(liveU.token, 20))
  expect((await getOffer(shop.slug, oldSent)).body?.offer).toBeNull()
  expect((await getOffer(shop.slug, oldUnknown)).body?.offer).toBeNull()
  expect((await getOffer(shop.slug, sentLastAgo)).body?.offer).toEqual(giftOffer(sentRecently.token, 5))
})

test('PO-15 the pending offer of an unopened push is gone after 24 hours from sending and present before', async () => {
  const shop = await setupShop()
  const liveBrowser = randomUUID()
  const oldBrowser = randomUUID()
  const live = await addDelivery({
    shop,
    browserId: liveBrowser,
    offerKind: 'gift',
    giftMl: 5,
    opened: false,
    body: 'Подарунок 5 мл',
    sentAt: hoursAgo(23),
  })
  await addDelivery({
    shop,
    browserId: oldBrowser,
    offerKind: 'gift',
    giftMl: 5,
    opened: false,
    body: 'Подарунок 5 мл',
    sentAt: hoursAgo(25),
  })

  const liveAnswer = await getOffer(shop.slug, liveBrowser)
  const oldAnswer = await getOffer(shop.slug, oldBrowser)

  expect(liveAnswer.body?.pending).toMatchObject({ token: live.token, text: 'Подарунок 5 мл' })
  expect(oldAnswer.status).toBe(200)
  expect(oldAnswer.body).toEqual({ offer: null, pending: null })
})

test('PO-15 the offer ends at the earlier of 24 hours and the next delivered push, and an expired latest delivery does not bring back an older offer', async () => {
  const shop = await setupShop()
  const nextPushBrowser = randomUUID()
  const expiredLatestBrowser = randomUUID()
  await addDelivery({ shop, browserId: nextPushBrowser, offerKind: 'gift', giftMl: 5, sentAt: hoursAgo(3) })
  await addDelivery({ shop, browserId: nextPushBrowser, offerKind: 'none', opened: false, sentAt: hoursAgo(2) })
  await addDelivery({ shop, browserId: expiredLatestBrowser, offerKind: 'gift', giftMl: 5, sentAt: hoursAgo(3) })
  await addDelivery({
    shop,
    browserId: expiredLatestBrowser,
    offerKind: 'discount',
    discountPercent: 20,
    sentAt: hoursAgo(25),
  })

  const nextPush = await getOffer(shop.slug, nextPushBrowser)
  const expiredLatest = await getOffer(shop.slug, expiredLatestBrowser)

  expect(nextPush.body).toEqual({ offer: null, pending: null })
  expect(expiredLatest.body).toEqual({ offer: null, pending: null })
})

test('PO-15 pending.secondsLeft is the whole seconds left of the 24 hours by the server clock', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  await addDelivery({
    shop,
    browserId,
    offerKind: 'gift',
    giftMl: 5,
    opened: false,
    body: 'Подарунок 5 мл',
    sentAt: hoursAgo(1),
  })

  const answer = await getOffer(shop.slug, browserId)
  const pending = answer.body?.pending as { secondsLeft: number }

  expect(Number.isInteger(pending.secondsLeft)).toBe(true)
  expect(pending.secondsLeft).toBeGreaterThanOrEqual(82_795)
  expect(pending.secondsLeft).toBeLessThanOrEqual(82_800)
})

test('PO-15 an order with the pushToken of an expired offer is 409 total_changed with pushOffer null and is not saved', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'gift', giftMl: 5, sentAt: hoursAgo(25) })

  const result = await postOrder(shop, {
    lines: [{ sku: shop.skus[0]!, quantity: 1 }],
    expectedTotal: 219,
    browserId,
    pushToken: delivery.token,
  })

  expect(result.status).toBe(409)
  expect(result.body).toEqual(conflict(218, { pushOffer: null }))
  expect(await findOrder(shop, result.attemptId)).toBeNull()
  expect((await deliveryRow(delivery.id)).orderId).toBeNull()
})

test('PO-15 a retry with the same attemptId after 24 hours is 409 total_changed with pushOffer null, and the first order keeps the offer and is not sent again', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'gift', giftMl: 5 })
  const lines = [{ sku: shop.skus[0]!, quantity: 1 }]
  await setGateway(shop.project, 'fail')
  const failed = await postOrder(shop, { lines, expectedTotal: 219, browserId, pushToken: delivery.token })
  expect(failed.status).toBe(502)
  const order = await savedOrder(shop, failed.attemptId)
  await db
    .update(pushDeliveries)
    .set({ sentAt: hoursAgo(25) })
    .where(eq(pushDeliveries.id, delivery.id))
  await setGateway(shop.project, 'ok')
  const bodiesBefore = await gatewayBodies(shop.project)

  const retry = await postOrder(shop, {
    lines,
    expectedTotal: 219,
    browserId,
    pushToken: delivery.token,
    attemptId: failed.attemptId,
  })

  expect(retry.status).toBe(409)
  expect(retry.body).toEqual(conflict(218, { pushOffer: null }))
  expect((await deliveryRow(delivery.id)).orderId).toBe(order.id)
  expect(await gatewayBodies(shop.project)).toEqual(bodiesBefore)
})

test('PO-6 a push with several gifts puts one line per volume, the bottles as the quantity, each 1 UAH in the total', async () => {
  const shop = await setupShop()
  const browserId = randomUUID()
  const delivery = await addDelivery({ shop, browserId, offerKind: 'gift', gifts: [5, 5, 100] })
  const sku = shop.skus[0]!

  expect((await getOffer(shop.slug, browserId)).body?.offer).toEqual({
    kind: 'gift',
    token: delivery.token,
    gifts: [5, 5, 100],
    giftMl: 5,
  })

  // 2 * 173 + bottle 22 + spray 22 + packing 23 + three gifts 3
  const result = await postOrder(shop, {
    lines: [{ sku, quantity: 2 }],
    expectedTotal: 416,
    browserId,
    pushToken: delivery.token,
  })

  expect(result.status).toBe(200)
  const order = await savedOrder(shop, result.attemptId)
  expect(order.total).toBe(416)
  expect(
    (await linesOf(order.id))
      .filter(line => line.kind === 'prize')
      .map(line => [line.sku, line.price, line.quantity])
      .sort()
  ).toEqual([
    ['PUSH-GIFT-100ML', 1, 1],
    ['PUSH-GIFT-5ML', 1, 2],
  ])
  const [body] = await gatewayBodies(shop.project)
  expect(body).toMatchObject({ value: 416 })
})
