import { randomInt, randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { afterAll, expect, test } from 'vitest'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { brands, images, orders, products, sections, siteProducts, sites, visits } from '../src/db/schema.ts'
import { seedSiteSettings } from './site-settings-seed.ts'

const GATEWAY_CONTROL_BASE = 'http://127.0.0.1:3191/control'

afterAll(async () => {
  await db.$client.end()
})

function firstId(rows: { id: number }[]) {
  const [row] = rows
  if (!row) {
    throw new Error('insert did not return a row')
  }
  return row.id
}

async function gatewayBodies(project: string): Promise<Record<string, unknown>[]> {
  const res = await fetch(`${GATEWAY_CONTROL_BASE}/${encodeURIComponent(project)}`)
  return (await res.json()) as Record<string, unknown>[]
}

async function postOrder(slug: string, project: string, body: unknown) {
  const res = await app.request('/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Site': slug,
      'X-Site-Sections': `${slug}-section`,
      'X-Gateway-Project': project,
      'X-Client-IP': `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`,
    },
    body: JSON.stringify(body),
  })
  return res.status
}

function orderBody(sku: string, overrides: Record<string, unknown>) {
  return {
    attemptId: randomUUID(),
    customer: { name: 'Олена', surname: 'Коваль', phone: '+38 (063) 581-84-20' },
    delivery: { area: 'Київська', city: 'Київ', warehouse: 'Відділення №1', comment: '' },
    lines: [{ sku, quantity: 1 }],
    prize: null,
    premiumSet: false,
    fop: false,
    paymentScreenshot: null,
    expectedTotal: 218,
    pageUrl: 'https://shop.example/catalog/women',
    attribution: { utm_source: 'fb' },
    ...overrides,
  }
}

test('VT-9 an order with the browserId of a fresh visit gets that visit and browser id, the visit stays as it was and the gateway body has no visit data', async () => {
  const prefix = `vt9-${randomUUID().slice(0, 8)}`
  const slug = `${prefix}-site`
  const project = `${prefix}-project`
  const sku = `${prefix}-a`
  const sectionId = firstId(
    await db
      .insert(sections)
      .values({ slug: `${slug}-section`, title: 'Section' })
      .returning({ id: sections.id })
  )
  const siteId = firstId(await db.insert(sites).values({ slug, title: slug }).returning({ id: sites.id }))
  const otherSiteId = firstId(
    await db
      .insert(sites)
      .values({ slug: `${prefix}-other`, title: 'Other' })
      .returning({ id: sites.id })
  )
  await seedSiteSettings(siteId, { 'cart.setPrice': 135 })
  const brandId = firstId(await db.insert(brands).values({ title: `Brand ${prefix}` }).returning({ id: brands.id }))
  const productId = firstId(
    await db
      .insert(products)
      .values({ sku, sectionId, title: `Title ${sku}`, brandId, descriptionHtml: '<p>a</p>', isActive: true })
      .returning({ id: products.id })
  )
  await db.insert(images).values({ productId, siteId: null, path: `${sku}.jpg`, width: 10, height: 10 })
  await db.insert(siteProducts).values({ siteId, productId, price: 173 })

  const browserId = randomUUID()
  const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000)
  // the stale visit of the same browser comes first, the fresh one is the visit the order must take, a fresher visit of another site comes last
  await db.insert(visits).values({
    siteId,
    browserId,
    startedAt: minutesAgo(125),
    lastMarkAt: minutesAgo(120),
    activeSeconds: 40,
  })
  const freshVisitId = firstId(
    await db
      .insert(visits)
      .values({
        siteId,
        browserId,
        startedAt: minutesAgo(12),
        lastMarkAt: minutesAgo(10),
        activeSeconds: 33,
        pauses: [{ at: minutesAgo(11).toISOString(), seconds: 90 }],
      })
      .returning({ id: visits.id })
  )
  await db.insert(visits).values({
    siteId: otherSiteId,
    browserId,
    startedAt: minutesAgo(3),
    lastMarkAt: minutesAgo(1),
    activeSeconds: 5,
  })
  const [freshVisitBefore] = await db.select().from(visits).where(eq(visits.id, freshVisitId))

  const withBrowser = orderBody(sku, { browserId })
  const withoutBrowser = orderBody(sku, {})
  expect(await postOrder(slug, project, withBrowser)).toBe(200)
  expect(await postOrder(slug, project, withoutBrowser)).toBe(200)

  const [orderWith] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.siteId, siteId), eq(orders.attemptId, withBrowser.attemptId)))
  const [orderWithout] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.siteId, siteId), eq(orders.attemptId, withoutBrowser.attemptId)))
  expect(orderWith).toMatchObject({ visitId: freshVisitId, browserId })
  expect(orderWithout).toMatchObject({ visitId: null, browserId: null })

  const [freshVisitAfter] = await db.select().from(visits).where(eq(visits.id, freshVisitId))
  expect(freshVisitAfter).toEqual(freshVisitBefore)

  const [sentWith, sentWithout] = await gatewayBodies(project)
  expect(sentWithout).toMatchObject({ type: 'order', project, transaction_id: `${slug}-${withoutBrowser.attemptId}` })
  expect(sentWith).toEqual({ ...sentWithout, transaction_id: `${slug}-${withBrowser.attemptId}` })
  expect(orderWith!.gatewayBody).toEqual(sentWith)
  expect(orderWithout!.gatewayBody).toEqual(sentWithout)
})
