import { randomInt, randomUUID } from 'node:crypto'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { resendFailedOrders } from '../src/order-resend.ts'
import { brands, images, orders, products, sections, siteProducts, siteSettings, sites } from '../src/db/schema.ts'
import { seedSiteSettings } from './site-settings-seed.ts'

const GATEWAY_CONTROL_BASE = 'http://127.0.0.1:3191/control'
const SCREENSHOT = 'data:image/jpeg;base64,/9j/4AAQ'

type Rates = { bottleFee: number; sprayFee: number; packingFee: number; fopDiscount: number }
const R1: Rates = Object.freeze({ bottleFee: 12, sprayFee: 13, packingFee: 25, fopDiscount: 10 })
const R2: Rates = Object.freeze({ bottleFee: 14, sprayFee: 15, packingFee: 30, fopDiscount: 5 })
const RATE_KEYS = Object.freeze(['cart.bottleFee', 'cart.sprayFee', 'cart.packingFee', 'cart.fopDiscount'])

let remembered: { key: string; value: unknown }[] = []

beforeAll(async () => {
  const rows = await db
    .select({ key: siteSettings.key, value: siteSettings.value })
    .from(siteSettings)
    .where(and(isNull(siteSettings.siteId), inArray(siteSettings.key, [...RATE_KEYS])))
  remembered = rows
})

afterAll(async () => {
  for (const row of remembered) {
    await db
      .update(siteSettings)
      .set({ value: row.value as number })
      .where(and(isNull(siteSettings.siteId), eq(siteSettings.key, row.key)))
  }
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

async function setCommonRates(rates: Rates) {
  const values: Record<string, number> = {
    'cart.bottleFee': rates.bottleFee,
    'cart.sprayFee': rates.sprayFee,
    'cart.packingFee': rates.packingFee,
    'cart.fopDiscount': rates.fopDiscount,
  }
  for (const [key, value] of Object.entries(values)) {
    await db
      .update(siteSettings)
      .set({ value })
      .where(and(isNull(siteSettings.siteId), eq(siteSettings.key, key)))
  }
}

function conflict(total: number, rates: Rates) {
  return {
    error: 'total_changed',
    total,
    premiumSetPrice: 135,
    bottleFee: rates.bottleFee,
    sprayFee: rates.sprayFee,
    packingFee: rates.packingFee,
    fopDiscountPercent: rates.fopDiscount,
  }
}

async function setupSite() {
  const prefix = `ao19-${uid()}`
  const sectionRows = await db
    .insert(sections)
    .values({ slug: `${prefix}-section`, title: `${prefix}-section title` })
    .returning({ id: sections.id })
  const siteRows = await db
    .insert(sites)
    .values({ slug: `${prefix}-site`, title: `${prefix}-site` })
    .returning({ id: sites.id })
  const siteId = firstId(siteRows)
  await seedSiteSettings(siteId, { 'cart.setPrice': 135 })
  const brandRows = await db
    .insert(brands)
    .values({ title: `Brand ${prefix}` })
    .returning({ id: brands.id })
  const sku = `${prefix}-a`
  const productRows = await db
    .insert(products)
    .values({
      sku,
      sectionId: firstId(sectionRows),
      title: `Title ${sku}`,
      brandId: firstId(brandRows),
      descriptionHtml: `<p>${sku}</p>`,
    })
    .returning({ id: products.id })
  const productId = firstId(productRows)
  await db.insert(siteProducts).values({ siteId, productId, price: 173 })
  await db.insert(images).values({ productId, path: `${sku}.jpg`, width: 10, height: 10 })
  return { siteId, slug: `${prefix}-site`, sections: `${prefix}-section`, project: `${prefix}-project`, sku }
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

async function postOrder(input: { site: string; sections: string; project: string; body: unknown }) {
  const res = await app.request('/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Site': input.site,
      'X-Site-Sections': input.sections,
      'X-Gateway-Project': input.project,
      'X-Client-IP': uniqueIp(),
    },
    body: JSON.stringify(input.body),
  })
  const body = (await res.json().catch(() => null)) as unknown
  return { status: res.status, body }
}

function orderBody(sku: string, attemptId: string, expectedTotal: number, extra: Record<string, unknown> = {}) {
  return {
    attemptId,
    customer: { name: 'Олена', surname: 'Коваль', phone: '+38 (063) 581-84-20' },
    delivery: { area: 'Київська', city: 'Київ', warehouse: 'Відділення №1', comment: '' },
    lines: [{ sku, quantity: 1 }],
    prize: null,
    premiumSet: false,
    fop: false,
    paymentScreenshot: null,
    expectedTotal,
    pageUrl: 'https://shop.example/catalog/women',
    attribution: { utm_source: 'fb' },
    ...extra,
  }
}

async function findOrder(siteId: number, attemptId: string) {
  const rows = await db
    .select()
    .from(orders)
    .where(and(eq(orders.siteId, siteId), eq(orders.attemptId, attemptId)))
  return rows[0] ?? null
}

async function ordersByAttempt(attemptId: string) {
  return db.select().from(orders).where(eq(orders.attemptId, attemptId))
}

function itemsSum(gatewayBody: Record<string, unknown> | undefined) {
  const items = gatewayBody!.ecommerceItems as { price: number; quantity: number }[]
  return items.reduce((sum, item) => sum + item.price * item.quantity, 0)
}

test('AO-19 the common rates go into the fees line, the body fields and the stored sums', async () => {
  await setCommonRates(R1)
  const f = await setupSite()
  const attemptId = randomUUID()

  const { status } = await postOrder({
    site: f.slug,
    sections: f.sections,
    project: f.project,
    body: orderBody(f.sku, attemptId, 421, { lines: [{ sku: f.sku, quantity: 2 }] }),
  })

  expect(status).toBe(200)
  const [gatewayBody] = await gatewayBodies(f.project)
  expect(gatewayBody).toMatchObject({
    fees: 'Флакон: 2 × 12 = 24 грн; Спрей: 2 × 13 = 26 грн; Пакування: 25 грн',
    bottleFee: 12,
    sprayFee: 13,
    packingFee: 25,
    value: 421,
  })
  expect(itemsSum(gatewayBody) + 24 + 26 + 25).toBe(421)
  expect(await findOrder(f.siteId, attemptId)).toMatchObject({
    bottle: 24,
    spray: 26,
    packing: 25,
    fopDiscount: 0,
    total: 421,
  })
})

test('AO-19 rates sent in the request body are ignored and the 409 carries the common rates', async () => {
  await setCommonRates(R1)
  const f = await setupSite()
  const attemptId = randomUUID()
  const forged = { bottleFee: 1, sprayFee: 1, packingFee: 1, fopDiscountPercent: 99 }

  const { status, body } = await postOrder({
    site: f.slug,
    sections: f.sections,
    project: f.project,
    body: orderBody(f.sku, attemptId, 2, { fop: true, paymentScreenshot: SCREENSHOT, ...forged }),
  })

  expect(status).toBe(409)
  expect(body).toEqual(conflict(201, R1))
  expect(await ordersByAttempt(attemptId)).toEqual([])
  expect(await gatewayBodies(f.project)).toEqual([])
})

test('AO-19 the same forged body with the computed total is accepted, the discount is rounded down and the body rates are not used', async () => {
  await setCommonRates(R1)
  const f = await setupSite()
  const attemptId = randomUUID()
  const forged = { bottleFee: 1, sprayFee: 1, packingFee: 1, fopDiscountPercent: 99 }

  const { status } = await postOrder({
    site: f.slug,
    sections: f.sections,
    project: f.project,
    body: orderBody(f.sku, attemptId, 201, { fop: true, paymentScreenshot: SCREENSHOT, ...forged }),
  })

  expect(status).toBe(200)
  const [gatewayBody] = await gatewayBodies(f.project)
  expect(gatewayBody).toMatchObject({ bottleFee: 12, sprayFee: 13, packingFee: 25, fopDiscount: '22 грн', value: 201 })
  expect(await findOrder(f.siteId, attemptId)).toMatchObject({ fopDiscount: 22, total: 201 })
})

test('AO-19 own rows of the site for the four rate keys do not act on the order', async () => {
  await setCommonRates(R1)
  const f = await setupSite()
  const attemptId = randomUUID()
  await db.insert(siteSettings).values([
    { key: 'cart.bottleFee', siteId: f.siteId, value: 1 },
    { key: 'cart.sprayFee', siteId: f.siteId, value: 20 },
    { key: 'cart.packingFee', siteId: f.siteId, value: 1 },
    { key: 'cart.fopDiscount', siteId: f.siteId, value: 50 },
  ])

  try {
    const { status } = await postOrder({
      site: f.slug,
      sections: f.sections,
      project: f.project,
      body: orderBody(f.sku, attemptId, 201, { fop: true, paymentScreenshot: SCREENSHOT }),
    })

    expect(status).toBe(200)
    const [gatewayBody] = await gatewayBodies(f.project)
    expect(gatewayBody).toMatchObject({
      bottleFee: 12,
      sprayFee: 13,
      packingFee: 25,
      fopDiscount: '22 грн',
      value: 201,
    })
  } finally {
    await db
      .delete(siteSettings)
      .where(and(eq(siteSettings.siteId, f.siteId), inArray(siteSettings.key, [...RATE_KEYS])))
  }
})

test('AO-19 a missing common rate answers 500 and no number from the code stands in', async () => {
  await setCommonRates(R1)
  const f = await setupSite()
  const attemptId = randomUUID()
  await db.delete(siteSettings).where(and(isNull(siteSettings.siteId), eq(siteSettings.key, 'cart.packingFee')))

  try {
    const { status } = await postOrder({
      site: f.slug,
      sections: f.sections,
      project: f.project,
      body: orderBody(f.sku, attemptId, 218),
    })

    expect(status).toBe(500)
    expect(await ordersByAttempt(attemptId)).toEqual([])
    expect(await gatewayBodies(f.project)).toEqual([])
  } finally {
    await db.insert(siteSettings).values({ key: 'cart.packingFee', siteId: null, value: R1.packingFee })
  }
})

test('AO-22 a resend after a change of the common rates sends the stored body and leaves the sums alone', async () => {
  await setCommonRates(R1)
  const f = await setupSite()
  const attemptId = randomUUID()
  await setGateway(f.project, 'fail')
  const created = await postOrder({
    site: f.slug,
    sections: f.sections,
    project: f.project,
    body: orderBody(f.sku, attemptId, 223),
  })
  expect(created.status).toBe(502)
  const order = (await findOrder(f.siteId, attemptId))!
  await setCommonRates(R2)
  await setGateway(f.project, 'ok')
  await db
    .update(orders)
    .set({ sentAt: new Date(Date.now() - 3 * 60_000) })
    .where(eq(orders.id, order.id))

  await resendFailedOrders()

  const bodies = await gatewayBodies(f.project)
  expect(bodies).toHaveLength(2)
  expect(bodies[1]).toMatchObject({ bottleFee: 12, sprayFee: 13, packingFee: 25, value: 223 })
  expect(bodies[1]!.fees).toBe('Флакон: 1 × 12 = 12 грн; Спрей: 1 × 13 = 13 грн; Пакування: 25 грн')
  expect(await findOrder(f.siteId, attemptId)).toMatchObject({ bottle: 12, spray: 13, packing: 25, total: 223 })
})

test('AO-22 a retry of a failed order after a change of the common rates is a 409 with the new rates and the stored order stays', async () => {
  await setCommonRates(R1)
  const f = await setupSite()
  const attemptId = randomUUID()
  await setGateway(f.project, 'fail')
  const created = await postOrder({
    site: f.slug,
    sections: f.sections,
    project: f.project,
    body: orderBody(f.sku, attemptId, 223),
  })
  expect(created.status).toBe(502)
  await setCommonRates(R2)

  const retry = await postOrder({
    site: f.slug,
    sections: f.sections,
    project: f.project,
    body: orderBody(f.sku, attemptId, 223),
  })

  expect(retry.status).toBe(409)
  expect(retry.body).toEqual(conflict(232, R2))
  expect(await findOrder(f.siteId, attemptId)).toMatchObject({ status: 'failed', total: 223 })
})

test('AO-22 a confirmed retry replaces the sums and the body with the rates of the retry', async () => {
  await setCommonRates(R1)
  const f = await setupSite()
  const attemptId = randomUUID()
  await setGateway(f.project, 'fail')
  const created = await postOrder({
    site: f.slug,
    sections: f.sections,
    project: f.project,
    body: orderBody(f.sku, attemptId, 223),
  })
  expect(created.status).toBe(502)
  const order = (await findOrder(f.siteId, attemptId))!
  await setCommonRates(R2)
  await setGateway(f.project, 'ok')

  const retry = await postOrder({
    site: f.slug,
    sections: f.sections,
    project: f.project,
    body: orderBody(f.sku, attemptId, 232),
  })

  expect(retry.status).toBe(200)
  expect(await findOrder(f.siteId, attemptId)).toMatchObject({
    id: order.id,
    bottle: 14,
    spray: 15,
    packing: 30,
    total: 232,
  })
  expect((await gatewayBodies(f.project)).at(-1)).toMatchObject({
    bottleFee: 14,
    sprayFee: 15,
    packingFee: 30,
    value: 232,
  })
})

test('AO-22 a stored body from before the rate fields is resent without them', async () => {
  await setCommonRates(R1)
  const f = await setupSite()
  const attemptId = randomUUID()
  await setGateway(f.project, 'fail')
  const created = await postOrder({
    site: f.slug,
    sections: f.sections,
    project: f.project,
    body: orderBody(f.sku, attemptId, 223),
  })
  expect(created.status).toBe(502)
  const order = (await findOrder(f.siteId, attemptId))!
  const { bottleFee, sprayFee, packingFee, ...oldBody } = order.gatewayBody as Record<string, unknown>
  expect([bottleFee, sprayFee, packingFee]).toEqual([12, 13, 25])
  await db
    .update(orders)
    .set({ gatewayBody: oldBody, sentAt: new Date(Date.now() - 3 * 60_000) })
    .where(eq(orders.id, order.id))
  await setGateway(f.project, 'ok')
  const before = (await gatewayBodies(f.project)).length

  await resendFailedOrders()

  const bodies = await gatewayBodies(f.project)
  expect(bodies).toHaveLength(before + 1)
  expect(bodies[before]).toEqual(oldBody)
})
