import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'

const PORT = 3192

type StockResponse = { hidden: string[]; caps: Record<string, number>; updatedAt: string | null }

let server: Server
let currentBody = JSON.stringify({ date: 'd0', products: [] })
let requestCount = 0

beforeAll(async () => {
  process.env.STOCK_TTL_SECONDS = '60'
  process.env.OPENCART_STOCK_URL = `http://127.0.0.1:${PORT}/stock`
  server = createServer((_req, res) => {
    requestCount++
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(currentBody)
  })
  await new Promise<void>(resolve => server.listen(PORT, resolve))
})

afterAll(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()))
  vi.useRealTimers()
  const { db } = await import('../src/db/client.ts')
  await db.$client.end()
})

function uid() {
  return randomUUID().slice(0, 8)
}

test('AS-5 one shared feed serves both sites, and OpenCart sees a single request until ttl elapses', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(0)

  const { app } = await import('../src/app.ts')
  const { db } = await import('../src/db/client.ts')
  const { brands, images, products, sections, siteProducts, sites } = await import('../src/db/schema.ts')

  const prefix = `shared-${uid()}`
  const sectionRows = await db
    .insert(sections)
    .values({ slug: `${prefix}-section`, title: 'T' })
    .returning({ id: sections.id })
  const sectionId = sectionRows[0]!.id
  const siteARows = await db
    .insert(sites)
    .values({ slug: `${prefix}-a`, title: 'A' })
    .returning({ id: sites.id })
  const siteAId = siteARows[0]!.id
  const siteBRows = await db
    .insert(sites)
    .values({ slug: `${prefix}-b`, title: 'B' })
    .returning({ id: sites.id })
  const siteBId = siteBRows[0]!.id
  const brandRows = await db
    .insert(brands)
    .values({ title: `Brand ${prefix}` })
    .returning({ id: brands.id })
  const brandId = brandRows[0]!.id

  async function makeProduct(sku: string) {
    const rows = await db
      .insert(products)
      .values({ sku, sectionId, title: sku, brandId, descriptionHtml: '<p/>' })
      .returning({ id: products.id })
    const productId = rows[0]!.id
    await db.insert(images).values({ productId, path: `${sku}.jpg`, width: 10, height: 10 })
    return productId
  }

  const p1 = `${prefix}-p1`
  const p2 = `${prefix}-p2`
  const aExtra1 = `${prefix}-a-extra-1`
  const aExtra2 = `${prefix}-a-extra-2`
  const bExtra1 = `${prefix}-b-extra-1`
  const bExtra2 = `${prefix}-b-extra-2`

  const p1Id = await makeProduct(p1)
  const p2Id = await makeProduct(p2)
  const aExtra1Id = await makeProduct(aExtra1)
  const aExtra2Id = await makeProduct(aExtra2)
  const bExtra1Id = await makeProduct(bExtra1)
  const bExtra2Id = await makeProduct(bExtra2)

  await db.insert(siteProducts).values([
    { siteId: siteAId, productId: p1Id, price: 100 },
    { siteId: siteAId, productId: aExtra1Id, price: 100 },
    { siteId: siteAId, productId: aExtra2Id, price: 100 },
    { siteId: siteBId, productId: p2Id, price: 100 },
    { siteId: siteBId, productId: bExtra1Id, price: 100 },
    { siteId: siteBId, productId: bExtra2Id, price: 100 },
  ])

  currentBody = JSON.stringify({
    date: 'd1',
    products: [
      { model: p1, available: false },
      { model: p2, available: false },
      { model: aExtra1, quantity: 5, available: true },
      { model: aExtra2, quantity: 5, available: true },
      { model: bExtra1, quantity: 5, available: true },
      { model: bExtra2, quantity: 5, available: true },
    ],
  })

  const resA1 = await app.request('/stock', {
    headers: { 'X-Site': `${prefix}-a`, 'X-Site-Sections': `${prefix}-section` },
  })
  const bodyA1 = (await resA1.json()) as StockResponse
  expect(bodyA1.hidden).toEqual([p1])
  expect(bodyA1.updatedAt).toBe('1970-01-01T00:00:00.000Z')

  currentBody = JSON.stringify({
    date: 'd2',
    products: [
      { model: p1, available: false },
      { model: p2, quantity: 5, available: true },
      { model: aExtra1, quantity: 5, available: true },
      { model: aExtra2, quantity: 5, available: true },
      { model: bExtra1, quantity: 5, available: true },
      { model: bExtra2, quantity: 5, available: true },
    ],
  })
  vi.setSystemTime(30_000)

  const resB1 = await app.request('/stock', {
    headers: { 'X-Site': `${prefix}-b`, 'X-Site-Sections': `${prefix}-section` },
  })
  const bodyB1 = (await resB1.json()) as StockResponse
  expect(bodyB1.hidden).toEqual([p2])
  expect(bodyB1.updatedAt).toBe('1970-01-01T00:00:00.000Z')
  expect(requestCount).toBe(1)

  vi.setSystemTime(61_000)

  const resB2 = await app.request('/stock', {
    headers: { 'X-Site': `${prefix}-b`, 'X-Site-Sections': `${prefix}-section` },
  })
  const bodyB2 = (await resB2.json()) as StockResponse
  expect(bodyB2.hidden).toEqual([])
  expect(bodyB2.updatedAt).toBe('1970-01-01T00:01:01.000Z')
  expect(requestCount).toBe(2)
})
