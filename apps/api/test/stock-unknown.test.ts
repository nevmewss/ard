import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, expect, test } from 'vitest'

beforeAll(() => {
  process.env.OPENCART_STOCK_URL = 'http://127.0.0.1:9/stock'
})

afterAll(async () => {
  const { db } = await import('../src/db/client.ts')
  await db.$client.end()
})

function uid() {
  return randomUUID().slice(0, 8)
}

test('AS-6 OpenCart unreachable answers hidden empty, caps empty and updatedAt null', async () => {
  const { app } = await import('../src/app.ts')
  const { db } = await import('../src/db/client.ts')
  const { brands, images, products, sections, siteProducts, sites } = await import('../src/db/schema.ts')

  const prefix = `unknown-${uid()}`
  const sectionRows = await db
    .insert(sections)
    .values({ slug: `${prefix}-section`, title: 'T' })
    .returning({ id: sections.id })
  const sectionId = sectionRows[0]!.id
  const siteRows = await db
    .insert(sites)
    .values({ slug: `${prefix}-site`, title: 'S' })
    .returning({ id: sites.id })
  const siteId = siteRows[0]!.id
  const brandRows = await db
    .insert(brands)
    .values({ title: `Brand ${prefix}` })
    .returning({ id: brands.id })
  const brandId = brandRows[0]!.id
  const productRows = await db
    .insert(products)
    .values({ sku: `${prefix}-sku`, sectionId, title: 'T', brandId, descriptionHtml: '<p/>' })
    .returning({ id: products.id })
  const productId = productRows[0]!.id
  await db.insert(siteProducts).values({ siteId, productId, price: 100 })
  await db.insert(images).values({ productId, path: `${prefix}-sku.jpg`, width: 10, height: 10 })

  const res = await app.request('/stock', {
    headers: { 'X-Site': `${prefix}-site`, 'X-Site-Sections': `${prefix}-section` },
  })
  const body = await res.json()

  expect(res.status).toBe(200)
  expect(body).toEqual({ hidden: [], caps: {}, updatedAt: null })
})
