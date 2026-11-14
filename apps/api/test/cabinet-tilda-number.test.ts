import { randomInt, randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, afterEach, expect, test, vi } from 'vitest'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { recordGatewayResult } from '../src/order-store.ts'
import { resendFailedOrders } from '../src/order-resend.ts'
import { seedSiteSettings } from './site-settings-seed.ts'
import { brands, images, orders, products, sections, siteProducts, sites } from '../src/db/schema.ts'

const GATEWAY_CONTROL_BASE = 'http://127.0.0.1:3191/control'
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

async function loadGateway() {
  vi.stubEnv('NODE_ENV', 'test')
  vi.stubEnv('GATEWAY_LIVE', 'true')
  vi.resetModules()
  return import('../src/gateway.ts')
}

async function orderFixture() {
  const prefix = `tn-${uid()}`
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
  const productId = firstId(
    await db
      .insert(products)
      .values({ sku, sectionId, title: `Title ${sku}`, brandId, descriptionHtml: `<p>${sku}</p>`, isActive: true })
      .returning({ id: products.id })
  )
  await db.insert(images).values({ productId, siteId: null, path: `${sku}.jpg`, width: 10, height: 10 })
  await db.insert(siteProducts).values({ siteId, productId, price: 173 })
  return { prefix, slug, siteId, sku, project: `${prefix}-project` }
}

type Fixture = Awaited<ReturnType<typeof orderFixture>>

async function postOrder(fixture: Fixture, attemptId: string) {
  const res = await app.request('/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Site': fixture.slug,
      'X-Site-Sections': `${fixture.prefix}-section`,
      'X-Gateway-Project': fixture.project,
      'X-Client-IP': uniqueIp(),
    },
    body: JSON.stringify({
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
    }),
  })
  return res.status
}

async function orderRow(siteId: number, attemptId: string) {
  const rows = await db.select().from(orders).where(eq(orders.attemptId, attemptId))
  const row = rows.find(r => r.siteId === siteId)
  if (!row) {
    throw new Error('order row not found')
  }
  return row
}

async function seedNewOrder(siteId: number) {
  return firstId(
    await db
      .insert(orders)
      .values({
        siteId,
        attemptId: randomUUID(),
        status: 'new',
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
        gatewayBody: {},
      })
      .returning({ id: orders.id })
  )
}

test('CB-20 sendToGateway returns tildaNumber from the gateway answer, recordGatewayResult and the resend write it to orders.tilda_number', async () => {
  const { sendToGateway } = await loadGateway()
  const created = { ok: true, type: 'order', orderNumber: '46700', opencart: { ok: true, orderId: 46700 } }

  const withString = `CB20-${uid()}`
  await setGateway(withString, 'ok', { ...created, tildaNumber: '1001' })
  expect(await sendToGateway({ project: withString, type: 'order', name: 'Олена' })).toEqual({
    ok: true,
    orderNumber: '46700',
    tildaNumber: '1001',
    opencart: 'created',
  })

  const withNumber = `CB20-${uid()}`
  await setGateway(withNumber, 'ok', { ...created, tildaNumber: 1002 })
  expect(await sendToGateway({ project: withNumber, type: 'order', name: 'Олена' })).toMatchObject({
    tildaNumber: '1002',
  })

  const without = `CB20-${uid()}`
  await setGateway(without, 'ok', created)
  expect(await sendToGateway({ project: without, type: 'order', name: 'Олена' })).toMatchObject({
    tildaNumber: null,
  })

  const { siteId } = await orderFixture()
  const recordedId = await seedNewOrder(siteId)
  await recordGatewayResult(recordedId, { ok: true, orderNumber: '46700', tildaNumber: '1001', opencart: 'created' })
  expect((await db.select().from(orders).where(eq(orders.id, recordedId)))[0]).toMatchObject({
    status: 'forwarded',
    orderNumber: '46700',
    tildaNumber: '1001',
  })

  const fixture = await orderFixture()
  await setGateway(fixture.project, 'fail')
  const attemptId = randomUUID()
  expect(await postOrder(fixture, attemptId)).toBe(502)
  const failed = await orderRow(fixture.siteId, attemptId)
  expect(failed).toMatchObject({ status: 'failed', tildaNumber: null })
  await db
    .update(orders)
    .set({ createdAt: new Date(Date.now() - 60 * MINUTE), sentAt: new Date(Date.now() - 3 * MINUTE) })
    .where(eq(orders.id, failed.id))
  await setGateway(fixture.project, 'ok', { ...created, orderNumber: '888', tildaNumber: '2002' })

  await resendFailedOrders()

  expect(await orderRow(fixture.siteId, attemptId)).toMatchObject({
    status: 'forwarded',
    orderNumber: '888',
    tildaNumber: '2002',
  })
})
