import { randomInt, randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, expect, test } from 'vitest'
import { MIN_ORDER_PRODUCTS } from '@limans/domain/order-total'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { images, orders, brands, products, sections, siteProducts, sites } from '../src/db/schema.ts'
import { seedSiteSettings } from './site-settings-seed.ts'

const GATEWAY_CONTROL_BASE = 'http://127.0.0.1:3191/control'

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

async function insertProduct(sectionId: number, siteId: number, sku: string, price: number) {
  const brandRows = await db.insert(brands).values({ title: `Brand ${sku}` }).returning({ id: brands.id })
  const rows = await db
    .insert(products)
    .values({
      sku,
      sectionId,
      title: `Title ${sku}`,
      brandId: firstId(brandRows),
      descriptionHtml: `<p>${sku}</p>`,
      isActive: true,
    })
    .returning({ id: products.id })
  const productId = firstId(rows)
  await db.insert(images).values({ productId, siteId: null, path: `${sku}.jpg`, width: 10, height: 10 })
  await db.insert(siteProducts).values({ siteId, productId, price })
}

async function postOrder(prefix: string, project: string, body: Record<string, unknown>) {
  const res = await app.request('/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Site': `${prefix}-site`,
      'X-Site-Sections': `${prefix}-section`,
      'X-Gateway-Project': project,
      'X-Client-IP': uniqueIp(),
    },
    body: JSON.stringify(body),
  })
  return { status: res.status, body: (await res.json().catch(() => null)) as unknown }
}

async function gatewayBodies(project: string) {
  const res = await fetch(`${GATEWAY_CONTROL_BASE}/${encodeURIComponent(project)}`)
  return (await res.json()) as Record<string, unknown>[]
}

function orderBody(overrides: Record<string, unknown>) {
  return {
    attemptId: randomUUID(),
    customer: { name: 'Олена', surname: 'Коваль', phone: '+38 (063) 581-84-20' },
    delivery: { area: 'Київська', city: 'Київ', warehouse: 'Відділення №1', comment: '' },
    prize: null,
    premiumSet: false,
    fop: false,
    paymentScreenshot: null,
    pageUrl: 'https://shop.example/catalog/women',
    attribution: { utm_source: 'fb' },
    ...overrides,
  }
}

test('MO-1 MO-3 goods below 100 are rejected with below_minimum even with a prize and a premium set, goods of exactly 100 are accepted', async () => {
  expect(MIN_ORDER_PRODUCTS).toBe(100)
  const prefix = `mo3-${uid()}`
  const project = `${prefix}-project`
  const sectionRows = await db
    .insert(sections)
    .values({ slug: `${prefix}-section`, title: `${prefix} title` })
    .returning({ id: sections.id })
  const sectionId = firstId(sectionRows)
  const siteRows = await db
    .insert(sites)
    .values({ slug: `${prefix}-site`, title: `${prefix}-site` })
    .returning({ id: sites.id })
  const siteId = firstId(siteRows)
  await seedSiteSettings(siteId, { 'cart.setPrice': 135 })
  const skuA = `${prefix}-a`
  const skuB = `${prefix}-b`
  await insertProduct(sectionId, siteId, skuA, 50)
  await insertProduct(sectionId, siteId, skuB, 49)

  // goods 50 + 49 = 99, prize 1 and premium set 135 would lift the sum over 100 if they counted
  const belowAttemptId = randomUUID()
  const below = await postOrder(
    prefix,
    project,
    orderBody({
      attemptId: belowAttemptId,
      lines: [
        { sku: skuA, quantity: 1 },
        { sku: skuB, quantity: 1 },
      ],
      prize: '5',
      premiumSet: true,
      // 99 + 1 + 135 + bottle 22 + spray 22 + packing 23
      expectedTotal: 302,
    })
  )

  expect(below.status).toBe(422)
  expect(below.body).toEqual({ error: 'below_minimum', minimum: 100 })
  expect(await db.select().from(orders).where(eq(orders.attemptId, belowAttemptId))).toEqual([])
  expect(await gatewayBodies(project)).toEqual([])

  // goods 50 + 50 = 100
  const exactAttemptId = randomUUID()
  const exact = await postOrder(
    prefix,
    project,
    orderBody({
      attemptId: exactAttemptId,
      lines: [{ sku: skuA, quantity: 2 }],
      // 100 + bottle 22 + spray 22 + packing 23
      expectedTotal: 167,
    })
  )

  expect(exact.status).toBe(200)
  expect(exact.body).toEqual({ orderNumber: expect.any(String) })
  const saved = await db.select().from(orders).where(eq(orders.attemptId, exactAttemptId))
  expect(saved).toHaveLength(1)
  expect(saved[0]).toMatchObject({ siteId, total: 167 })
  expect(await gatewayBodies(project)).toHaveLength(1)
})
