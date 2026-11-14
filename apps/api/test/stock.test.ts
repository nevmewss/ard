import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { brands, images, products, sections, siteProducts, sites } from '../src/db/schema.ts'

const PORT = 3190

type StockResponse = { hidden: string[]; caps: Record<string, number>; updatedAt: string | null }

let server: Server
let currentBody = JSON.stringify({ date: 'd0', products: [] })

beforeAll(async () => {
  server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(currentBody)
  })
  await new Promise<void>(resolve => server.listen(PORT, resolve))
})

afterAll(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()))
  await db.$client.end()
})

function uid() {
  return randomUUID().slice(0, 8)
}

function firstId(rows: { id: number }[]) {
  const [row] = rows
  if (!row) {
    throw new Error('insert did not return a row')
  }
  return row.id
}

async function insertSite(slug: string) {
  const rows = await db.insert(sites).values({ slug, title: slug }).returning({ id: sites.id })
  return firstId(rows)
}

async function insertSection(slug: string) {
  const rows = await db
    .insert(sections)
    .values({ slug, title: `${slug} title` })
    .returning({ id: sections.id })
  return firstId(rows)
}

async function insertBrand(title: string) {
  const rows = await db.insert(brands).values({ title }).returning({ id: brands.id })
  return firstId(rows)
}

// image: 'common' by default, 'none' for no image, or the id of the site that owns the only image
async function insertProduct(input: {
  sku: string
  sectionId: number
  isActive?: boolean
  image?: 'common' | 'none' | number
}) {
  const brandId = await insertBrand(`Brand ${input.sku}`)
  const rows = await db
    .insert(products)
    .values({
      sku: input.sku,
      sectionId: input.sectionId,
      title: `Title ${input.sku}`,
      brandId,
      descriptionHtml: `<p>${input.sku}</p>`,
      isActive: input.isActive ?? true,
    })
    .returning({ id: products.id })
  const productId = firstId(rows)
  const image = input.image ?? 'common'
  if (image !== 'none') {
    await db.insert(images).values({
      productId,
      siteId: image === 'common' ? null : image,
      path: `${input.sku}-${uid()}.jpg`,
      width: 10,
      height: 10,
    })
  }
  return productId
}

async function insertSiteProduct(input: { siteId: number; productId: number }) {
  await db.insert(siteProducts).values({ siteId: input.siteId, productId: input.productId, price: 100 })
}

async function fetchStock(slug: string, sections?: string) {
  const headers: Record<string, string> = { 'X-Site': slug }
  if (sections !== undefined) {
    headers['X-Site-Sections'] = sections
  }
  const res = await app.request('/stock', { headers })
  const body = (await res.json()) as unknown
  return { status: res.status, body: body as StockResponse }
}

function recentIso(value: string | null) {
  if (value === null) {
    return false
  }
  const parsed = new Date(value)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString() === value && Date.now() - parsed.getTime() < 10000
}

test('AS-5 hidden and caps are built only from skus this site shows in the catalog', async () => {
  const prefix = `as5-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const unnamedSectionId = await insertSection(`${prefix}-unnamed-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const otherSiteId = await insertSite(`${prefix}-other-site`)

  const s1 = `${prefix}-s1`
  const s2 = `${prefix}-s2`
  const s3 = `${prefix}-s3`
  const s4 = `${prefix}-s4`
  const s5 = `${prefix}-s5`
  const s6 = `${prefix}-s6`
  const s7 = `${prefix}-s7`
  const s8 = `${prefix}-s8`

  const s1Id = await insertProduct({ sku: s1, sectionId })
  const s2Id = await insertProduct({ sku: s2, sectionId })
  const s3Id = await insertProduct({ sku: s3, sectionId })
  const s4Id = await insertProduct({ sku: s4, sectionId: unnamedSectionId })
  const s5Id = await insertProduct({ sku: s5, sectionId, image: otherSiteId })
  const s6Id = await insertProduct({ sku: s6, sectionId, image: 'none' })
  const s7Id = await insertProduct({ sku: s7, sectionId, isActive: false })

  await insertSiteProduct({ siteId, productId: s1Id })
  await insertSiteProduct({ siteId, productId: s2Id })
  await insertSiteProduct({ siteId, productId: s3Id })
  await insertSiteProduct({ siteId, productId: s4Id })
  await insertSiteProduct({ siteId: otherSiteId, productId: s5Id })
  await insertSiteProduct({ siteId, productId: s6Id })
  await insertSiteProduct({ siteId, productId: s7Id })
  const s8Id = await insertProduct({ sku: s8, sectionId, image: siteId })
  await insertSiteProduct({ siteId, productId: s8Id })

  currentBody = JSON.stringify({
    date: 'd',
    products: [
      { model: s1, available: false },
      { model: s2, quantity: 7, available: true },
      { model: s3, quantity: 5, available: true },
      { model: s4, available: false },
      { model: s5, available: false },
      { model: s6, available: false },
      { model: s7, available: false },
      { model: s8, available: false },
    ],
  })

  const { status, body } = await fetchStock(`${prefix}-site`, `${prefix}-section`)

  expect(status).toBe(200)
  expect(body.hidden).toHaveLength(2)
  expect(body.hidden).toEqual(expect.arrayContaining([s1, s8]))
  expect(body.caps).toEqual({ [s2]: 7, [s3]: 5 })
  expect(recentIso(body.updatedAt)).toBe(true)
})

test('AS-3 on the route an answer without skus keeps the view and updatedAt of the last good answer', async () => {
  const prefix = `as3-nomodel-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)

  const s1 = `${prefix}-s1`
  const s1Id = await insertProduct({ sku: s1, sectionId })
  await insertSiteProduct({ siteId, productId: s1Id })

  currentBody = JSON.stringify({ date: 'd', products: [{ model: s1, available: false }] })
  const first = await fetchStock(`${prefix}-site`, `${prefix}-section`)

  currentBody = JSON.stringify({ date: 'd', products: [{ quantity: 3 }] })
  const second = await fetchStock(`${prefix}-site`, `${prefix}-section`)

  expect(first.status).toBe(200)
  expect(first.body.hidden).toEqual([s1])
  expect(recentIso(first.body.updatedAt)).toBe(true)
  expect(second.status).toBe(200)
  expect(second.body).toEqual(first.body)
})

test('AS-7 an unknown site slug is rejected with 404', async () => {
  const slug = `as7-unknown-${uid()}`

  const { status, body } = await fetchStock(slug)

  expect(status).toBe(404)
  expect(body).toEqual({ error: `Unknown site ${slug}` })
})

test('AS-7 a request without X-Site is rejected with 400', async () => {
  const res = await app.request('/stock')

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'X-Site header is missing' })
})

test('AS-8 a request without X-Site-Sections is rejected with 400', async () => {
  const prefix = `as8-missing-${uid()}`
  await insertSite(`${prefix}-site`)

  const { status, body } = await fetchStock(`${prefix}-site`)

  expect(status).toBe(400)
  expect(body).toEqual({ error: 'X-Site-Sections header is missing' })
})

test('AS-8 a section slug that is not in the base is rejected with 400', async () => {
  const prefix = `as8-unknown-${uid()}`
  await insertSite(`${prefix}-site`)

  const { status, body } = await fetchStock(`${prefix}-site`, `${prefix}-nope`)

  expect(status).toBe(400)
  expect(body).toEqual({ error: `Unknown section ${prefix}-nope` })
})
