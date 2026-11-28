import { randomInt, randomUUID } from 'node:crypto'
import { and, eq, isNull } from 'drizzle-orm'
import { afterAll, expect, test } from 'vitest'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { resendFailedOrders } from '../src/order-resend.ts'
import { seedSiteSettings } from './site-settings-seed.ts'
import {
  brands,
  images,
  orderLines,
  orders,
  products,
  sections,
  siteProducts,
  siteSettings,
  sites,
  superSaleProducts,
} from '../src/db/schema.ts'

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

type Rates = { bottleFee: number; sprayFee: number; packingFee: number; fopDiscount: number }
const R0: Rates = Object.freeze({ bottleFee: 11, sprayFee: 11, packingFee: 23, fopDiscount: 7 })

async function insertSite(slug: string, setPrice = 135) {
  const rows = await db.insert(sites).values({ slug, title: slug }).returning({ id: sites.id })
  const siteId = firstId(rows)
  await seedSiteSettings(siteId, { 'cart.setPrice': setPrice })
  return siteId
}

function conflict(total: number, premiumSetPrice = 135) {
  return {
    error: 'total_changed',
    total,
    premiumSetPrice,
    bottleFee: R0.bottleFee,
    sprayFee: R0.sprayFee,
    packingFee: R0.packingFee,
    fopDiscountPercent: R0.fopDiscount,
  }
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

async function makeProduct(input: {
  sku: string
  sectionId: number
  price?: number
  title?: string
  isActive?: boolean
  brandId?: number
  // 'common' by default, 'none' for no image, or the id of the site that owns the only image
  image?: 'common' | 'none' | number
}) {
  const brandId = input.brandId ?? (await insertBrand(`Brand ${input.sku}`))
  const rows = await db
    .insert(products)
    .values({
      sku: input.sku,
      sectionId: input.sectionId,
      title: input.title ?? `Title ${input.sku}`,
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

async function showOnSite(siteId: number, productId: number, opts: { price: number }) {
  await db.insert(siteProducts).values({ siteId, productId, price: opts.price })
}

// every test names its site `<prefix>-<suffix>` and its section `<prefix>-section`, the prefix ends with an 8 hex uid
function sectionsOfSite(site: string) {
  const match = /^(.*?-[0-9a-f]{8})-/.exec(site)
  return match ? `${match[1]}-section` : `${site}-section`
}

async function setGateway(project: string, mode: string, answer?: unknown) {
  await fetch(`${GATEWAY_CONTROL_BASE}/${encodeURIComponent(project)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(answer === undefined ? { mode } : { mode, answer }),
  })
}

async function gatewayBodies(project: string): Promise<Record<string, unknown>[]> {
  const res = await fetch(`${GATEWAY_CONTROL_BASE}/${encodeURIComponent(project)}`)
  return (await res.json()) as Record<string, unknown>[]
}

type PostOrderInput = {
  site?: string
  // undefined takes the section of the test prefix, null sends no X-Site-Sections header
  sections?: string | null
  project?: string
  env?: string
  ip?: string
  body?: unknown
  rawBody?: string
}

async function postOrder(input: PostOrderInput) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (input.site !== undefined) {
    headers['X-Site'] = input.site
  }
  if (input.sections !== null) {
    const sections = input.sections ?? (input.site === undefined ? undefined : sectionsOfSite(input.site))
    if (sections !== undefined) {
      headers['X-Site-Sections'] = sections
    }
  }
  if (input.project !== undefined) {
    headers['X-Gateway-Project'] = input.project
  }
  if (input.env !== undefined) {
    headers['X-Gateway-Env'] = input.env
  }
  headers['X-Client-IP'] = input.ip ?? uniqueIp()
  const payload = input.rawBody !== undefined ? input.rawBody : JSON.stringify(input.body)
  const res = await app.request('/orders', { method: 'POST', headers, body: payload })
  const body = (await res.json().catch(() => null)) as unknown
  return { status: res.status, body }
}

async function orderRowsByAttempt(attemptId: string) {
  return db.select().from(orders).where(eq(orders.attemptId, attemptId))
}

async function findOrder(siteId: number, attemptId: string) {
  const rows = await db
    .select()
    .from(orders)
    .where(and(eq(orders.siteId, siteId), eq(orders.attemptId, attemptId)))
  return rows[0] ?? null
}

async function findOrderLines(orderId: number) {
  return db.select().from(orderLines).where(eq(orderLines.orderId, orderId))
}

function baseOrderBody(overrides: Record<string, unknown> = {}) {
  return {
    attemptId: randomUUID(),
    customer: { name: 'Олена', surname: 'Коваль', phone: '+38 (063) 581-84-20' },
    delivery: { area: 'Київська', city: 'Київ', warehouse: 'Відділення №1', comment: '' },
    lines: [{ sku: '210', quantity: 1 }],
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

test('AO-1 a request without X-Site is rejected with 400 and nothing is saved or forwarded', async () => {
  const project = `ao1-no-site-${uid()}`
  const attemptId = randomUUID()

  const { status, body } = await postOrder({ project, body: baseOrderBody({ attemptId }) })

  expect(status).toBe(400)
  expect(body).toEqual({ error: 'X-Site header is missing' })
  expect(await orderRowsByAttempt(attemptId)).toEqual([])
  expect(await gatewayBodies(project)).toEqual([])
})

type RejectionCase = { name: string; run: () => Promise<void> }

const rejectionCases: RejectionCase[] = [
  {
    name: 'AO-1 an unknown site slug is rejected with 404 and nothing is saved or forwarded',
    run: async () => {
      const prefix = `ao-reject-site-${uid()}`
      const project = `${prefix}-project`
      const slug = `${prefix}-unknown-site`
      const attemptId = randomUUID()

      const { status, body } = await postOrder({
        site: slug,
        project,
        body: baseOrderBody({ attemptId, lines: [{ sku: 'x', quantity: 1 }] }),
      })

      expect(status).toBe(404)
      expect(body).toEqual({ error: `Unknown site ${slug}` })
      expect(await orderRowsByAttempt(attemptId)).toEqual([])
      expect(await gatewayBodies(project)).toEqual([])
    },
  },
  {
    name: 'AO-1 a request without X-Gateway-Project is rejected with 400 and nothing is saved or forwarded',
    run: async () => {
      const prefix = `ao-reject-project-${uid()}`
      const sectionId = await insertSection(`${prefix}-section`)
      const siteId = await insertSite(`${prefix}-site`)
      const sku = `${prefix}-a`
      const productId = await makeProduct({ sku, sectionId })
      await showOnSite(siteId, productId, { price: 218 })
      const attemptId = randomUUID()

      const { status, body } = await postOrder({
        site: `${prefix}-site`,
        body: baseOrderBody({ attemptId, lines: [{ sku, quantity: 1 }] }),
      })

      expect(status).toBe(400)
      expect(body).toEqual({ error: 'X-Gateway-Project header is missing' })
      expect(await orderRowsByAttempt(attemptId)).toEqual([])
    },
  },
  {
    name: 'AO-2 an invalid customer.phone is rejected with 400 and the field path is reported',
    run: async () => {
      const prefix = `ao-reject-phone-${uid()}`
      const sectionId = await insertSection(`${prefix}-section`)
      const siteId = await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`
      const sku = `${prefix}-a`
      const productId = await makeProduct({ sku, sectionId })
      await showOnSite(siteId, productId, { price: 218 })
      const attemptId = randomUUID()

      const { status, body } = await postOrder({
        site: `${prefix}-site`,
        project,
        body: baseOrderBody({
          attemptId,
          lines: [{ sku, quantity: 1 }],
          customer: { name: 'Олена', surname: 'Коваль', phone: '123' },
        }),
      })

      expect(status).toBe(400)
      const parsed = body as { error: string; fields: string[] }
      expect(parsed.error).toBe('invalid_order')
      expect(parsed.fields).toContain('customer.phone')
      expect(await orderRowsByAttempt(attemptId)).toEqual([])
      expect(await gatewayBodies(project)).toEqual([])
    },
  },
  {
    name: 'AO-2 a body that is not JSON is rejected with 400 and an empty fields list',
    run: async () => {
      const prefix = `ao-reject-notjson-${uid()}`
      await insertSite(`${prefix}-site`)
      await insertSection(`${prefix}-section`)
      const project = `${prefix}-project`

      const { status, body } = await postOrder({ site: `${prefix}-site`, project, rawBody: 'not json' })

      expect(status).toBe(400)
      expect(body).toEqual({ error: 'invalid_order', fields: [] })
      expect(await gatewayBodies(project)).toEqual([])
    },
  },
  {
    name: 'AO-28 unknown, deleted, unnamed-section and imageless skus are all reported together in request order',
    run: async () => {
      const prefix = `ao-reject-unknown-${uid()}`
      const sectionId = await insertSection(`${prefix}-section`)
      const unnamedSectionId = await insertSection(`${prefix}-unnamed-section`)
      const siteId = await insertSite(`${prefix}-site`)
      const otherSiteId = await insertSite(`${prefix}-other-site`)
      const project = `${prefix}-project`

      const skuA = `${prefix}-a`
      const skuU = `${prefix}-u`
      const skuZ = `${prefix}-z`
      const skuR = `${prefix}-r`
      const skuN = `${prefix}-n`

      const productA = await makeProduct({ sku: skuA, sectionId })
      await showOnSite(siteId, productA, { price: 100 })

      const productU = await makeProduct({ sku: skuU, sectionId: unnamedSectionId })
      await showOnSite(siteId, productU, { price: 100 })

      const productR = await makeProduct({ sku: skuR, sectionId, isActive: false })
      await showOnSite(siteId, productR, { price: 100 })

      const productN = await makeProduct({ sku: skuN, sectionId, image: otherSiteId })
      await showOnSite(siteId, productN, { price: 100 })

      const attemptId = randomUUID()
      const { status, body } = await postOrder({
        site: `${prefix}-site`,
        project,
        body: baseOrderBody({
          attemptId,
          lines: [
            { sku: skuZ, quantity: 1 },
            { sku: skuA, quantity: 1 },
            { sku: skuU, quantity: 1 },
            { sku: skuR, quantity: 1 },
            { sku: skuN, quantity: 1 },
          ],
        }),
      })

      expect(status).toBe(422)
      expect(body).toEqual({ error: 'unknown_products', skus: [skuZ, skuU, skuR, skuN] })
      expect(await orderRowsByAttempt(attemptId)).toEqual([])
      expect(await gatewayBodies(project)).toEqual([])
    },
  },
  {
    name: 'AO-28 a product without a site_products row of this site is unknown although another site shows it',
    run: async () => {
      const prefix = `ao-reject-norow-${uid()}`
      const sectionId = await insertSection(`${prefix}-section`)
      const siteId = await insertSite(`${prefix}-site`)
      const otherSiteId = await insertSite(`${prefix}-other-site`)
      const project = `${prefix}-project`
      const skuA = `${prefix}-a`
      const skuQ = `${prefix}-q`

      const productA = await makeProduct({ sku: skuA, sectionId })
      await showOnSite(siteId, productA, { price: 100 })
      const productQ = await makeProduct({ sku: skuQ, sectionId })
      await showOnSite(otherSiteId, productQ, { price: 100 })

      const attemptId = randomUUID()
      const { status, body } = await postOrder({
        site: `${prefix}-site`,
        project,
        body: baseOrderBody({
          attemptId,
          lines: [
            { sku: skuQ, quantity: 1 },
            { sku: skuA, quantity: 1 },
          ],
        }),
      })

      expect(status).toBe(422)
      expect(body).toEqual({ error: 'unknown_products', skus: [skuQ] })
      expect(await orderRowsByAttempt(attemptId)).toEqual([])
      expect(await gatewayBodies(project)).toEqual([])
    },
  },
  {
    name: 'AO-29 a request without X-Site-Sections is rejected with 400 and nothing is saved or forwarded',
    run: async () => {
      const prefix = `ao-reject-nosections-${uid()}`
      const sectionId = await insertSection(`${prefix}-section`)
      const siteId = await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`
      const sku = `${prefix}-a`
      const productId = await makeProduct({ sku, sectionId })
      await showOnSite(siteId, productId, { price: 218 })
      const attemptId = randomUUID()

      const { status, body } = await postOrder({
        site: `${prefix}-site`,
        sections: null,
        project,
        body: baseOrderBody({ attemptId, lines: [{ sku, quantity: 1 }] }),
      })

      expect(status).toBe(400)
      expect(body).toEqual({ error: 'X-Site-Sections header is missing' })
      expect(await orderRowsByAttempt(attemptId)).toEqual([])
      expect(await gatewayBodies(project)).toEqual([])
    },
  },
  {
    name: 'AO-29 an unknown section slug is rejected before the missing X-Gateway-Project',
    run: async () => {
      const prefix = `ao-reject-badsection-${uid()}`
      const sectionId = await insertSection(`${prefix}-section`)
      const siteId = await insertSite(`${prefix}-site`)
      const sku = `${prefix}-a`
      const productId = await makeProduct({ sku, sectionId })
      await showOnSite(siteId, productId, { price: 218 })
      const attemptId = randomUUID()

      const { status, body } = await postOrder({
        site: `${prefix}-site`,
        sections: `${prefix}-section,${prefix}-nope`,
        body: baseOrderBody({ attemptId, lines: [{ sku, quantity: 1 }] }),
      })

      expect(status).toBe(400)
      expect(body).toEqual({ error: `Unknown section ${prefix}-nope` })
      expect(await orderRowsByAttempt(attemptId)).toEqual([])
    },
  },
  {
    name: 'AO-5 a total higher than the server total is rejected with 409 and the server total',
    run: async () => {
      const prefix = `ao-reject-total-${uid()}`
      const sectionId = await insertSection(`${prefix}-section`)
      const siteId = await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`
      const sku = `${prefix}-a`
      const productId = await makeProduct({ sku, sectionId })
      await showOnSite(siteId, productId, { price: 173 })
      const attemptId = randomUUID()

      const { status, body } = await postOrder({
        site: `${prefix}-site`,
        project,
        body: baseOrderBody({ attemptId, lines: [{ sku, quantity: 1 }], expectedTotal: 219 }),
      })

      expect(status).toBe(409)
      expect(body).toEqual(conflict(218, 135))
      expect(await orderRowsByAttempt(attemptId)).toEqual([])
      expect(await gatewayBodies(project)).toEqual([])
    },
  },
]

test.each(rejectionCases)('$name', async ({ run }) => {
  await run()
})

test('AO-23 each site prices the line by its own row, in one test for both sites', async () => {
  const prefix = `ao23-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const s1Id = await insertSite(`${prefix}-s1`)
  const s2Id = await insertSite(`${prefix}-s2`)
  const project1 = `${prefix}-project-1`
  const project2 = `${prefix}-project-2`
  const sku = `${prefix}-a`
  const title = `${prefix} title`

  const productId = await makeProduct({ sku, sectionId, title })
  await showOnSite(s1Id, productId, { price: 199 })
  await showOnSite(s2Id, productId, { price: 250 })

  const attempt1 = randomUUID()
  const attempt2 = randomUUID()
  const first = await postOrder({
    site: `${prefix}-s1`,
    project: project1,
    body: baseOrderBody({ attemptId: attempt1, lines: [{ sku, quantity: 1 }], expectedTotal: 244 }),
  })
  const second = await postOrder({
    site: `${prefix}-s2`,
    project: project2,
    body: baseOrderBody({ attemptId: attempt2, lines: [{ sku, quantity: 1 }], expectedTotal: 295 }),
  })

  expect(first.status).toBe(200)
  expect(second.status).toBe(200)
  const [body1] = await gatewayBodies(project1)
  const [body2] = await gatewayBodies(project2)
  expect(body1?.ecommerceItems).toEqual([{ item_id: sku, item_name: title, price: 199, quantity: 1 }])
  expect(body2?.ecommerceItems).toEqual([{ item_id: sku, item_name: title, price: 250, quantity: 1 }])
  const order1 = await findOrder(s1Id, attempt1)
  const order2 = await findOrder(s2Id, attempt2)
  expect(await findOrderLines(order1!.id)).toEqual([
    expect.objectContaining({ sku, title, price: 199, quantity: 1, kind: 'product', productId }),
  ])
  expect(await findOrderLines(order2!.id)).toEqual([
    expect.objectContaining({ sku, title, price: 250, quantity: 1, kind: 'product', productId }),
  ])
})

test('AO-28 a product with only its own image of this site is orderable', async () => {
  const prefix = `ao28-own-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const project = `${prefix}-project`
  const sku = `${prefix}-h`
  const productId = await makeProduct({ sku, sectionId, image: siteId })
  await showOnSite(siteId, productId, { price: 199 })

  const { status } = await postOrder({
    site: `${prefix}-site`,
    project,
    body: baseOrderBody({ attemptId: randomUUID(), lines: [{ sku, quantity: 1 }], expectedTotal: 244 }),
  })

  expect(status).toBe(200)
})

test('AO-28 an order is checked against the sections named in its own header, not against all sections', async () => {
  const prefix = `ao28-sections-${uid()}`
  const s1SectionId = await insertSection(`${prefix}-s1`)
  await insertSection(`${prefix}-s2`)
  const siteId = await insertSite(`${prefix}-site`)
  const project = `${prefix}-project`
  const sku = `${prefix}-h`

  const productId = await makeProduct({ sku, sectionId: s1SectionId })
  await showOnSite(siteId, productId, { price: 199 })

  const shown = await postOrder({
    site: `${prefix}-site`,
    sections: `${prefix}-s1`,
    project,
    body: baseOrderBody({ attemptId: randomUUID(), lines: [{ sku, quantity: 1 }], expectedTotal: 244 }),
  })
  const attemptId = randomUUID()
  const unnamed = await postOrder({
    site: `${prefix}-site`,
    sections: `${prefix}-s2`,
    project,
    body: baseOrderBody({ attemptId, lines: [{ sku, quantity: 1 }], expectedTotal: 244 }),
  })

  expect(shown.status).toBe(200)
  expect(unnamed.status).toBe(422)
  expect(unnamed.body).toEqual({ error: 'unknown_products', skus: [sku] })
  expect(await orderRowsByAttempt(attemptId)).toEqual([])
})

test('AO-23 the price of the site row is the line price, a browser total at the old common level is a 409', async () => {
  const prefix = `ao23-mismatch-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const project = `${prefix}-project`
  const sku = `${prefix}-a`

  const productId = await makeProduct({ sku, sectionId })
  await showOnSite(siteId, productId, { price: 199 })

  const attemptId = randomUUID()
  const { status, body } = await postOrder({
    site: `${prefix}-site`,
    project,
    body: baseOrderBody({ attemptId, lines: [{ sku, quantity: 1 }], expectedTotal: 218 }),
  })

  expect(status).toBe(409)
  expect(body).toEqual(conflict(244, 135))
  expect(await orderRowsByAttempt(attemptId)).toEqual([])
})

test('AO-23 deleted products with the same sku, created before and after the live one, do not supply the line', async () => {
  const prefix = `ao23-deleted-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const project = `${prefix}-project`
  const sku = `${prefix}-b`

  const brandId = await insertBrand(`Brand ${prefix}`)
  const deletedEarlierId = await makeProduct({ sku, sectionId, isActive: false, brandId })
  await showOnSite(siteId, deletedEarlierId, { price: 150 })
  const liveId = await makeProduct({ sku, sectionId, brandId })
  await showOnSite(siteId, liveId, { price: 173 })
  const deletedLaterId = await makeProduct({ sku, sectionId, isActive: false, brandId })
  await showOnSite(siteId, deletedLaterId, { price: 150 })

  const attemptId = randomUUID()
  const { status } = await postOrder({
    site: `${prefix}-site`,
    project,
    body: baseOrderBody({ attemptId, lines: [{ sku, quantity: 1 }], expectedTotal: 218 }),
  })

  expect(status).toBe(200)
  const order = await findOrder(siteId, attemptId)
  expect(order).not.toBeNull()
  const lines = await findOrderLines(order!.id)
  expect(lines).toEqual([expect.objectContaining({ sku, price: 173, kind: 'product', productId: liveId })])
})

async function setupFullOrderFixture() {
  const prefix = `ao67-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`, 133)
  const skuA = `${prefix}-a`
  const skuB = `${prefix}-b`
  const productAId = await makeProduct({ sku: skuA, sectionId })
  const productBId = await makeProduct({ sku: skuB, sectionId })
  await showOnSite(siteId, productAId, { price: 173 })
  await showOnSite(siteId, productBId, { price: 75 })
  return {
    prefix,
    slug: `${prefix}-site`,
    siteId,
    skuA,
    skuB,
    productAId,
    productBId,
    titleA: `Title ${skuA}`,
    titleB: `Title ${skuB}`,
  }
}

function fullOrderRequestBody(
  fixture: Awaited<ReturnType<typeof setupFullOrderFixture>>,
  overrides: Record<string, unknown> = {}
) {
  return baseOrderBody({
    customer: { name: ' Олена ', surname: 'Коваль', phone: '+38 (063) 581-84-20' },
    delivery: { area: 'Київська', city: 'Київ', warehouse: 'Відділення №1', comment: 'Дзвоніть після 18' },
    lines: [
      { sku: fixture.skuB, quantity: 1 },
      { sku: fixture.skuA, quantity: 2 },
    ],
    prize: '5',
    premiumSet: true,
    fop: false,
    expectedTotal: 644,
    attribution: { utm_source: 'ig', referer: 'https://instagram.com/' },
    ...overrides,
  })
}

test('AO-6 a full order with prize, premium set and two product lines is saved with every field, one row per line', async () => {
  const fixture = await setupFullOrderFixture()
  const project = `${fixture.prefix}-project`
  const attemptId = randomUUID()
  const body = fullOrderRequestBody(fixture, { attemptId })

  const { status } = await postOrder({ site: fixture.slug, project, body })

  expect(status).toBe(200)
  const order = await findOrder(fixture.siteId, attemptId)
  expect(order).not.toBeNull()
  expect(order).toMatchObject({
    status: 'forwarded',
    name: 'Олена',
    surname: 'Коваль',
    phone: '0635818420',
    area: 'Київська',
    city: 'Київ',
    warehouse: 'Відділення №1',
    comment: 'Дзвоніть після 18',
    premiumSet: true,
    fop: false,
    bottle: 33,
    spray: 33,
    packing: 23,
    fopDiscount: 0,
    total: 644,
    paymentScreenshot: null,
    attribution: { utm_source: 'ig', referer: 'https://instagram.com/' },
    pageUrl: 'https://shop.example/catalog/women',
  })

  const lines = await findOrderLines(order!.id)
  expect(lines).toHaveLength(4)
  expect(lines.map(line => line.sale)).toEqual([false, false, false, false])
  expect(lines).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        kind: 'product',
        sku: fixture.skuB,
        title: fixture.titleB,
        price: 75,
        quantity: 1,
        productId: fixture.productBId,
      }),
      expect.objectContaining({
        kind: 'product',
        sku: fixture.skuA,
        title: fixture.titleA,
        price: 173,
        quantity: 2,
        productId: fixture.productAId,
      }),
      expect.objectContaining({
        kind: 'prize',
        sku: 'WHEEL-PRIZE-5ML',
        title: 'Флакон 5 мл (приз з гри)',
        price: 1,
        quantity: 1,
        productId: null,
      }),
      expect.objectContaining({
        kind: 'premium_set',
        sku: 'PREMIUM-SET',
        title: expect.any(String),
        price: 133,
        quantity: 1,
        productId: null,
      }),
    ])
  )
})

test('AO-7 the gateway receives the exact payload built from a full order with prize and premium set', async () => {
  const fixture = await setupFullOrderFixture()
  const project = `${fixture.prefix}-project`
  const attemptId = randomUUID()
  const body = fullOrderRequestBody(fixture, { attemptId })

  const { status } = await postOrder({ site: fixture.slug, project, body })
  expect(status).toBe(200)

  const setLine = (await findOrderLines((await findOrder(fixture.siteId, attemptId))!.id)).find(
    line => line.kind === 'premium_set'
  )
  const setTitle = setLine!.title
  expect(setTitle.length).toBeGreaterThan(0)
  const [gatewayBody] = await gatewayBodies(project)
  expect(gatewayBody).toEqual({
    type: 'order',
    project,
    subject: `${project} — Замовлення`,
    name: 'Олена',
    surname: 'Коваль',
    phone: '0635818420',
    area: 'Київська',
    city: 'Київ',
    warehouse: 'Відділення №1',
    comment: 'Дзвоніть після 18',
    items: `${fixture.skuB}, ${fixture.skuA}, ${fixture.skuA}`,
    products:
      `${fixture.skuB} — ${fixture.titleB} × 1 = 75 грн; ${fixture.skuA} — ${fixture.titleA} × 2 = 346 грн; ` +
      `WHEEL-PRIZE-5ML — Флакон 5 мл (приз з гри) × 1 = 1 грн; ` +
      `PREMIUM-SET — ${setTitle} × 1 = 133 грн`,
    premiumSet: 'Так, 133 грн',
    fees: 'Флакон: 3 × 11 = 33 грн; Спрей: 3 × 11 = 33 грн; Пакування: 23 грн',
    bottleFee: 11,
    sprayFee: 11,
    packingFee: 23,
    fop: 'Оплата на ФОП - Ні',
    fopDiscount: '',
    total: '644 грн',
    value: 644,
    currency: 'UAH',
    source: 'https://shop.example/catalog/women',
    ecommerceItems: [
      { item_id: fixture.skuB, item_name: fixture.titleB, price: 75, quantity: 1 },
      { item_id: fixture.skuA, item_name: fixture.titleA, price: 173, quantity: 2 },
      { item_id: 'WHEEL-PRIZE-5ML', item_name: 'Флакон 5 мл (приз з гри)', price: 1, quantity: 1 },
      { item_id: 'PREMIUM-SET', item_name: setTitle, price: 133, quantity: 1 },
    ],
    transaction_id: `${fixture.slug}-${attemptId}`,
    attribution: { utm_source: 'ig', referer: 'https://instagram.com/' },
  })
})

test('CT-9 an order with certificate true stores a certificate line next to the products and the prize, and the total stays', async () => {
  const fixture = await setupFullOrderFixture()
  const project = `${fixture.prefix}-project`
  const attemptId = randomUUID()
  const body = fullOrderRequestBody(fixture, { attemptId, premiumSet: false, expectedTotal: 511, certificate: true })

  const { status } = await postOrder({ site: fixture.slug, project, body })

  expect(status).toBe(200)
  const order = await findOrder(fixture.siteId, attemptId)
  expect(order).toMatchObject({ status: 'forwarded', total: 511 })
  const lines = await findOrderLines(order!.id)
  expect(lines).toHaveLength(4)
  expect(lines).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        kind: 'certificate',
        sku: 'LOTOS-CERT-600',
        title: 'Сертифікат харчування 600 грн',
        price: 0,
        quantity: 1,
        productId: null,
        sale: false,
      }),
    ])
  )
  expect(lines.filter(line => line.kind === 'certificate')).toHaveLength(1)
})

test('CT-9 an order without the certificate field is accepted and stored without a certificate line', async () => {
  const fixture = await setupFullOrderFixture()
  const project = `${fixture.prefix}-project`
  const attemptId = randomUUID()
  const body = fullOrderRequestBody(fixture, { attemptId })
  expect('certificate' in body).toBe(false)

  const { status } = await postOrder({ site: fixture.slug, project, body })

  expect(status).toBe(200)
  const order = await findOrder(fixture.siteId, attemptId)
  expect(order).toMatchObject({ status: 'forwarded', total: 644 })
  const lines = await findOrderLines(order!.id)
  expect(lines.map(line => line.kind).sort()).toEqual(['premium_set', 'prize', 'product', 'product'])
})

test('CT-9 CT-10 the gateway receives the exact payload with the certificate after the prize, the total unchanged', async () => {
  const fixture = await setupFullOrderFixture()
  const project = `${fixture.prefix}-project`
  const attemptId = randomUUID()
  const body = fullOrderRequestBody(fixture, { attemptId, premiumSet: false, expectedTotal: 511, certificate: true })

  const { status } = await postOrder({ site: fixture.slug, project, body })
  expect(status).toBe(200)

  const [gatewayBody] = await gatewayBodies(project)
  expect(gatewayBody).toEqual({
    type: 'order',
    project,
    subject: `${project} — Замовлення`,
    name: 'Олена',
    surname: 'Коваль',
    phone: '0635818420',
    area: 'Київська',
    city: 'Київ',
    warehouse: 'Відділення №1',
    comment: 'Дзвоніть після 18',
    items: `${fixture.skuB}, ${fixture.skuA}, ${fixture.skuA}`,
    products:
      `${fixture.skuB} — ${fixture.titleB} × 1 = 75 грн; ${fixture.skuA} — ${fixture.titleA} × 2 = 346 грн; ` +
      `WHEEL-PRIZE-5ML — Флакон 5 мл (приз з гри) × 1 = 1 грн; ` +
      `LOTOS-CERT-600 — Сертифікат харчування 600 грн × 1 = 0 грн`,
    premiumSet: 'Ні',
    fees: 'Флакон: 3 × 11 = 33 грн; Спрей: 3 × 11 = 33 грн; Пакування: 23 грн',
    bottleFee: 11,
    sprayFee: 11,
    packingFee: 23,
    fop: 'Оплата на ФОП - Ні',
    fopDiscount: '',
    total: '511 грн',
    value: 511,
    currency: 'UAH',
    source: 'https://shop.example/catalog/women',
    ecommerceItems: [
      { item_id: fixture.skuB, item_name: fixture.titleB, price: 75, quantity: 1 },
      { item_id: fixture.skuA, item_name: fixture.titleA, price: 173, quantity: 2 },
      { item_id: 'WHEEL-PRIZE-5ML', item_name: 'Флакон 5 мл (приз з гри)', price: 1, quantity: 1 },
      { item_id: 'LOTOS-CERT-600', item_name: 'Сертифікат харчування 600 грн', price: 0, quantity: 1 },
    ],
    transaction_id: `${fixture.slug}-${attemptId}`,
    attribution: { utm_source: 'ig', referer: 'https://instagram.com/' },
  })
})

test('AO-7 a fop order includes the screenshot and the test env flag, and stores the fop discount', async () => {
  const prefix = `ao7-fop-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const slug = `${prefix}-site`
  const project = `${prefix}-project`
  const sku = `${prefix}-a`
  const title = `Title ${sku}`
  const productId = await makeProduct({ sku, sectionId })
  await showOnSite(siteId, productId, { price: 173 })
  const attemptId = randomUUID()
  const screenshot = 'data:image/jpeg;base64,/9j/4AAQ'

  const { status } = await postOrder({
    site: slug,
    project,
    env: 'test',
    body: baseOrderBody({
      attemptId,
      lines: [{ sku, quantity: 1 }],
      fop: true,
      paymentScreenshot: screenshot,
      expectedTotal: 203,
    }),
  })

  expect(status).toBe(200)
  const [gatewayBody] = await gatewayBodies(project)
  expect(gatewayBody).toEqual({
    type: 'order',
    project,
    subject: `${project} — Замовлення`,
    name: 'Олена',
    surname: 'Коваль',
    phone: '0635818420',
    area: 'Київська',
    city: 'Київ',
    warehouse: 'Відділення №1',
    comment: '',
    items: sku,
    products: `${sku} — ${title} × 1 = 173 грн`,
    premiumSet: 'Ні',
    fees: 'Флакон: 1 × 11 = 11 грн; Спрей: 1 × 11 = 11 грн; Пакування: 23 грн',
    bottleFee: 11,
    sprayFee: 11,
    packingFee: 23,
    fop: 'Оплата на ФОП - Так',
    fopDiscount: '15 грн',
    total: '203 грн',
    value: 203,
    currency: 'UAH',
    source: 'https://shop.example/catalog/women',
    ecommerceItems: [{ item_id: sku, item_name: title, price: 173, quantity: 1 }],
    transaction_id: `${slug}-${attemptId}`,
    attribution: { utm_source: 'fb' },
    env: 'test',
    paymentScreenshot: screenshot,
  })

  const order = await findOrder(siteId, attemptId)
  expect(order).toMatchObject({
    premiumSet: false,
    fop: true,
    fopDiscount: 15,
    total: 203,
    paymentScreenshot: screenshot,
  })
  const lines = await findOrderLines(order!.id)
  expect(lines).toEqual([expect.objectContaining({ kind: 'product', sku, price: 173, quantity: 1, productId })])
})

test('AO-7 env and paymentScreenshot keys are both omitted when there is no screenshot and the header is not test', async () => {
  const prefix = `ao7-fop-plain-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const slug = `${prefix}-site`
  const project = `${prefix}-project`
  const sku = `${prefix}-a`
  const productId = await makeProduct({ sku, sectionId })
  await showOnSite(siteId, productId, { price: 173 })
  const attemptId = randomUUID()

  const { status } = await postOrder({
    site: slug,
    project,
    env: 'prod',
    body: baseOrderBody({
      attemptId,
      lines: [{ sku, quantity: 1 }],
      fop: true,
      paymentScreenshot: null,
      expectedTotal: 203,
    }),
  })

  expect(status).toBe(200)
  const [gatewayBody] = await gatewayBodies(project)
  expect(gatewayBody).not.toHaveProperty('env')
  expect(gatewayBody).not.toHaveProperty('paymentScreenshot')

  const order = await findOrder(siteId, attemptId)
  expect(order).toMatchObject({ paymentScreenshot: null })
})

test('AO-6 an order line keeps its original sku, title and price after the site price changes, the product is renamed and deleted', async () => {
  const prefix = `ao6-snapshot-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const project = `${prefix}-project`
  const sku = `${prefix}-a`
  const title = `Title ${sku}`
  const productId = await makeProduct({ sku, sectionId })
  await showOnSite(siteId, productId, { price: 173 })
  const attemptId = randomUUID()

  const { status } = await postOrder({
    site: `${prefix}-site`,
    project,
    body: baseOrderBody({ attemptId, lines: [{ sku, quantity: 1 }], expectedTotal: 218 }),
  })
  expect(status).toBe(200)
  const order = await findOrder(siteId, attemptId)
  expect(order).not.toBeNull()

  await db
    .update(siteProducts)
    .set({ price: 999 })
    .where(and(eq(siteProducts.siteId, siteId), eq(siteProducts.productId, productId)))
  await db
    .update(products)
    .set({ title: `${title} renamed` })
    .where(eq(products.id, productId))
  await db.delete(products).where(eq(products.id, productId))

  const lines = await findOrderLines(order!.id)
  expect(lines).toEqual([expect.objectContaining({ sku, title, price: 173, quantity: 1, productId: null })])
})

type GatewayResponseCase = {
  name: string
  mode: string
  answer?: unknown
  expectedStatus: number
  expectedBody: unknown
  expectedOrderStatus: string
  expectedOrderNumber: string | null
}

const gatewayResponseCases: GatewayResponseCase[] = [
  {
    name: 'AO-8 a 2xx answer with an order number marks the order forwarded and returns the number',
    mode: 'ok',
    answer: { ok: true, type: 'order', orderNumber: '47001' },
    expectedStatus: 200,
    expectedBody: { orderNumber: '47001' },
    expectedOrderStatus: 'forwarded',
    expectedOrderNumber: '47001',
  },
  {
    name: 'AO-8 a duplicate:true answer still returns and stores the order number',
    mode: 'ok',
    answer: { ok: true, type: 'order', duplicate: true, orderNumber: '47004' },
    expectedStatus: 200,
    expectedBody: { orderNumber: '47004' },
    expectedOrderStatus: 'forwarded',
    expectedOrderNumber: '47004',
  },
  {
    name: 'AO-8 a 2xx answer without an order number still marks the order forwarded with a null number',
    mode: 'ok',
    answer: { ok: true, type: 'order' },
    expectedStatus: 200,
    expectedBody: { orderNumber: null },
    expectedOrderStatus: 'forwarded',
    expectedOrderNumber: null,
  },
  {
    name: 'AO-8 a non-JSON 2xx body still marks the order forwarded with a null number',
    mode: 'text',
    expectedStatus: 200,
    expectedBody: { orderNumber: null },
    expectedOrderStatus: 'forwarded',
    expectedOrderNumber: null,
  },
  {
    name: 'AO-9 a rejected answer leaves the order failed and returns 502',
    mode: 'reject',
    expectedStatus: 502,
    expectedBody: { error: 'gateway_failed' },
    expectedOrderStatus: 'failed',
    expectedOrderNumber: null,
  },
  {
    name: 'AO-9 a 500 response from the gateway leaves the order failed and returns 502',
    mode: 'fail',
    expectedStatus: 502,
    expectedBody: { error: 'gateway_failed' },
    expectedOrderStatus: 'failed',
    expectedOrderNumber: null,
  },
  {
    name: 'AO-9 a gateway that never answers within the timeout leaves the order failed and returns 502',
    mode: 'silent',
    expectedStatus: 502,
    expectedBody: { error: 'gateway_failed' },
    expectedOrderStatus: 'failed',
    expectedOrderNumber: null,
  },
  {
    name: 'AO-9 a dropped connection leaves the order failed and returns 502',
    mode: 'hangup',
    expectedStatus: 502,
    expectedBody: { error: 'gateway_failed' },
    expectedOrderStatus: 'failed',
    expectedOrderNumber: null,
  },
]

test.each(gatewayResponseCases)(
  '$name',
  async ({ mode, answer, expectedStatus, expectedBody, expectedOrderStatus, expectedOrderNumber }) => {
    const prefix = `ao89-${uid()}`
    const sectionId = await insertSection(`${prefix}-section`)
    const siteId = await insertSite(`${prefix}-site`)
    const project = `${prefix}-project`
    const sku = `${prefix}-a`
    const productId = await makeProduct({ sku, sectionId })
    await showOnSite(siteId, productId, { price: 173 })
    await setGateway(project, mode, answer)
    const attemptId = randomUUID()

    const { status, body } = await postOrder({
      site: `${prefix}-site`,
      project,
      body: baseOrderBody({ attemptId, lines: [{ sku, quantity: 1 }], expectedTotal: 218 }),
    })

    expect(status).toBe(expectedStatus)
    expect(body).toEqual(expectedBody)
    const order = await findOrder(siteId, attemptId)
    expect(order).toMatchObject({ status: expectedOrderStatus, orderNumber: expectedOrderNumber })
  }
)

test('AO-7 AO-9 a silent gateway leaves the order visible with status new while the request is still in flight', async () => {
  const prefix = `ao9-silent-inflight-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const project = `${prefix}-project`
  const sku = `${prefix}-a`
  const productId = await makeProduct({ sku, sectionId })
  await showOnSite(siteId, productId, { price: 173 })
  await setGateway(project, 'silent')
  const attemptId = randomUUID()

  const pending = postOrder({
    site: `${prefix}-site`,
    project,
    body: baseOrderBody({ attemptId, lines: [{ sku, quantity: 1 }], expectedTotal: 218 }),
  })

  const deadline = Date.now() + 1000
  let sawBody = false
  while (Date.now() < deadline) {
    const bodies = await gatewayBodies(project)
    if (bodies.length > 0) {
      sawBody = true
      break
    }
    await new Promise(resolve => setTimeout(resolve, 5))
  }
  expect(sawBody).toBe(true)

  const inFlight = await findOrder(siteId, attemptId)
  expect(inFlight).toMatchObject({ status: 'new' })

  const { status } = await pending
  expect(status).toBe(502)
  const settled = await findOrder(siteId, attemptId)
  expect(settled).toMatchObject({ status: 'failed' })
})

test('AO-10 a forwarded order returns the stored number and ignores a retry body with an unrelated sku and total', async () => {
  const prefix = `ao10-ignore-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const slug = `${prefix}-site`
  const project = `${prefix}-project`
  const skuA = `${prefix}-a`
  const productA = await makeProduct({ sku: skuA, sectionId })
  await showOnSite(siteId, productA, { price: 173 })
  await setGateway(project, 'ok', { ok: true, type: 'order', orderNumber: '47002' })
  const attemptId = randomUUID()

  const first = await postOrder({
    site: slug,
    project,
    body: baseOrderBody({ attemptId, lines: [{ sku: skuA, quantity: 1 }], expectedTotal: 218 }),
  })
  expect(first.status).toBe(200)

  const retry = await postOrder({
    site: slug,
    project,
    body: baseOrderBody({
      attemptId,
      lines: [{ sku: `${prefix}-unrelated-b`, quantity: 2 }],
      expectedTotal: 217,
    }),
  })

  expect(retry.status).toBe(200)
  expect(retry.body).toEqual({ orderNumber: '47002' })
  const order = await findOrder(siteId, attemptId)
  expect(order).toMatchObject({ status: 'forwarded', total: 218 })
  const lines = await findOrderLines(order!.id)
  expect(lines).toEqual([expect.objectContaining({ sku: skuA, quantity: 1 })])
  expect(await gatewayBodies(project)).toHaveLength(1)
})

test('AO-10 a forwarded order ignores a price change that would otherwise mismatch the retry total', async () => {
  const prefix = `ao10-price-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const slug = `${prefix}-site`
  const project = `${prefix}-project`
  const sku = `${prefix}-a`
  const productId = await makeProduct({ sku, sectionId })
  await showOnSite(siteId, productId, { price: 173 })
  await setGateway(project, 'ok', { ok: true, type: 'order', orderNumber: '47005' })
  const attemptId = randomUUID()
  const body = baseOrderBody({ attemptId, lines: [{ sku, quantity: 1 }], expectedTotal: 218 })

  const first = await postOrder({ site: slug, project, body })
  expect(first.status).toBe(200)

  await db
    .update(siteProducts)
    .set({ price: 999 })
    .where(and(eq(siteProducts.siteId, siteId), eq(siteProducts.productId, productId)))
  const retry = await postOrder({ site: slug, project, body })

  expect(retry.status).toBe(200)
  expect(retry.body).toEqual({ orderNumber: '47005' })
  const order = await findOrder(siteId, attemptId)
  expect(order).toMatchObject({ status: 'forwarded', total: 218 })
  expect(await gatewayBodies(project)).toHaveLength(1)
})

test('AO-11 a failed order is revalidated on retry, and a successful retry replaces the order row and its lines', async () => {
  const prefix = `ao11-replace-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const slug = `${prefix}-site`
  const project = `${prefix}-project`
  const skuA = `${prefix}-a`
  const skuB = `${prefix}-b`
  const productA = await makeProduct({ sku: skuA, sectionId })
  const productB = await makeProduct({ sku: skuB, sectionId })
  await showOnSite(siteId, productA, { price: 173 })
  await showOnSite(siteId, productB, { price: 75 })
  await setGateway(project, 'fail')
  const attemptId = randomUUID()

  const first = await postOrder({
    site: slug,
    project,
    body: baseOrderBody({ attemptId, lines: [{ sku: skuA, quantity: 1 }], expectedTotal: 218 }),
  })
  expect(first.status).toBe(502)

  const mismatchRetry = await postOrder({
    site: slug,
    project,
    body: baseOrderBody({ attemptId, lines: [{ sku: skuB, quantity: 2 }], expectedTotal: 999 }),
  })
  expect(mismatchRetry.status).toBe(409)
  expect(mismatchRetry.body).toEqual(conflict(217, 135))
  const afterMismatch = await findOrder(siteId, attemptId)
  expect(afterMismatch).toMatchObject({ status: 'failed', total: 218 })
  const linesAfterMismatch = await findOrderLines(afterMismatch!.id)
  expect(linesAfterMismatch).toEqual([expect.objectContaining({ sku: skuA, quantity: 1 })])

  await setGateway(project, 'ok', { ok: true, type: 'order', orderNumber: '47003' })
  const successRetry = await postOrder({
    site: slug,
    project,
    body: baseOrderBody({ attemptId, lines: [{ sku: skuB, quantity: 2 }], expectedTotal: 217 }),
  })

  expect(successRetry.status).toBe(200)
  expect(successRetry.body).toEqual({ orderNumber: '47003' })
  const finalOrder = await findOrder(siteId, attemptId)
  expect(finalOrder).toMatchObject({ id: afterMismatch!.id, status: 'forwarded', total: 217 })
  const finalLines = await findOrderLines(finalOrder!.id)
  expect(finalLines).toEqual([expect.objectContaining({ sku: skuB, quantity: 2 })])

  const bodies = await gatewayBodies(project)
  expect(bodies).toHaveLength(2)
  expect(bodies[1]?.items).toBe(`${skuB}, ${skuB}`)
  expect(bodies[0]?.transaction_id).toBe(bodies[1]?.transaction_id)
})

test('AO-12 the same attemptId on two different sites creates two independent orders with site-scoped transaction ids', async () => {
  const prefix = `ao12-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteAId = await insertSite(`${prefix}-site-a`)
  const siteBId = await insertSite(`${prefix}-site-b`)
  const project = `${prefix}-project`
  const skuA = `${prefix}-a`
  const skuB = `${prefix}-b`
  const productA = await makeProduct({ sku: skuA, sectionId })
  const productB = await makeProduct({ sku: skuB, sectionId })
  await showOnSite(siteAId, productA, { price: 173 })
  await showOnSite(siteBId, productB, { price: 173 })
  const attemptId = randomUUID()

  const resA = await postOrder({
    site: `${prefix}-site-a`,
    project,
    body: baseOrderBody({ attemptId, lines: [{ sku: skuA, quantity: 1 }], expectedTotal: 218 }),
  })
  const resB = await postOrder({
    site: `${prefix}-site-b`,
    project,
    body: baseOrderBody({ attemptId, lines: [{ sku: skuB, quantity: 1 }], expectedTotal: 218 }),
  })

  expect(resA.status).toBe(200)
  expect(resB.status).toBe(200)
  const orderA = await findOrder(siteAId, attemptId)
  const orderB = await findOrder(siteBId, attemptId)
  expect(orderA).not.toBeNull()
  expect(orderB).not.toBeNull()
  expect(orderA!.id).not.toBe(orderB!.id)

  const bodies = await gatewayBodies(project)
  expect(bodies).toHaveLength(2)
  const transactionIds = bodies.map(b => b.transaction_id)
  expect(transactionIds).toContain(`${prefix}-site-a-${attemptId}`)
  expect(transactionIds).toContain(`${prefix}-site-b-${attemptId}`)
})

function recentDate(date: Date, withinMs = 5000) {
  return Date.now() - date.getTime() < withinMs
}

async function createResendFixture(opts: {
  overrideStatus: 'new' | 'failed' | 'forwarded'
  createdAgoMs: number
  sentAgoMs: number
}) {
  const prefix = `ao13-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const slug = `${prefix}-site`
  const project = `${prefix}-project`
  const sku = `${prefix}-a`
  const productId = await makeProduct({ sku, sectionId })
  await showOnSite(siteId, productId, { price: 173 })
  await setGateway(project, 'fail')
  const attemptId = randomUUID()

  const created = await postOrder({
    site: slug,
    project,
    body: baseOrderBody({ attemptId, lines: [{ sku, quantity: 1 }], expectedTotal: 218 }),
  })
  expect(created.status).toBe(502)

  const order = await findOrder(siteId, attemptId)
  if (!order) {
    throw new Error('order was not created by the route')
  }
  const originalGatewayBody = (await gatewayBodies(project))[0]

  await db
    .update(orders)
    .set({
      status: opts.overrideStatus,
      createdAt: new Date(Date.now() - opts.createdAgoMs),
      sentAt: new Date(Date.now() - opts.sentAgoMs),
    })
    .where(eq(orders.id, order.id))

  return { siteId, attemptId, orderId: order.id, project, originalGatewayBody }
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE

type ResendCase = {
  name: string
  overrideStatus: 'new' | 'failed' | 'forwarded'
  createdAgoMs: number
  sentAgoMs: number
  gatewayMode: string
  gatewayAnswer?: unknown
  expectedReturn: number
  expectedStatus: string
  expectedNewBodies: number
  expectSameBodyAsRoute?: boolean
}

const resendCases: ResendCase[] = [
  {
    name: 'AO-13 a failed order sent 3 minutes ago and created an hour ago is resent and marked forwarded',
    overrideStatus: 'failed',
    createdAgoMs: HOUR,
    sentAgoMs: 3 * MINUTE,
    gatewayMode: 'ok',
    gatewayAnswer: { ok: true, type: 'order', orderNumber: '47010' },
    expectedReturn: 1,
    expectedStatus: 'forwarded',
    expectedNewBodies: 1,
    expectSameBodyAsRoute: true,
  },
  {
    name: 'AO-13 a failed order resent to a still-failing gateway stays failed and updates sent_at',
    overrideStatus: 'failed',
    createdAgoMs: HOUR,
    sentAgoMs: 3 * MINUTE,
    gatewayMode: 'fail',
    expectedReturn: 0,
    expectedStatus: 'failed',
    expectedNewBodies: 1,
  },
  {
    name: 'AO-13 a failed order sent only 30 seconds ago is not resent yet',
    overrideStatus: 'failed',
    createdAgoMs: HOUR,
    sentAgoMs: 30_000,
    gatewayMode: 'ok',
    expectedReturn: 0,
    expectedStatus: 'failed',
    expectedNewBodies: 0,
  },
  {
    name: 'AO-13 a failed order created more than 5 hours ago is never resent even though sent_at is old enough',
    overrideStatus: 'failed',
    createdAgoMs: 5 * HOUR + MINUTE,
    sentAgoMs: 3 * MINUTE,
    gatewayMode: 'ok',
    expectedReturn: 0,
    expectedStatus: 'failed',
    expectedNewBodies: 0,
  },
  {
    name: 'AO-13 the 5-hour window also applies to a new order, not only to failed ones',
    overrideStatus: 'new',
    createdAgoMs: 5 * HOUR + MINUTE,
    sentAgoMs: 3 * MINUTE,
    gatewayMode: 'ok',
    expectedReturn: 0,
    expectedStatus: 'new',
    expectedNewBodies: 0,
  },
  {
    name: 'AO-13 a new order within the window is resent just like a failed one',
    overrideStatus: 'new',
    createdAgoMs: HOUR,
    sentAgoMs: 3 * MINUTE,
    gatewayMode: 'ok',
    expectedReturn: 1,
    expectedStatus: 'forwarded',
    expectedNewBodies: 1,
  },
  {
    name: 'AO-13 the 2-minute pause also applies to a new order, not only to failed ones',
    overrideStatus: 'new',
    createdAgoMs: HOUR,
    sentAgoMs: 30_000,
    gatewayMode: 'ok',
    expectedReturn: 0,
    expectedStatus: 'new',
    expectedNewBodies: 0,
  },
  {
    name: 'AO-13 a forwarded order is never resent',
    overrideStatus: 'forwarded',
    createdAgoMs: HOUR,
    sentAgoMs: 3 * MINUTE,
    gatewayMode: 'ok',
    expectedReturn: 0,
    expectedStatus: 'forwarded',
    expectedNewBodies: 0,
  },
]

test.each(resendCases)(
  '$name',
  async ({
    overrideStatus,
    createdAgoMs,
    sentAgoMs,
    gatewayMode,
    gatewayAnswer,
    expectedReturn,
    expectedStatus,
    expectedNewBodies,
    expectSameBodyAsRoute,
  }) => {
    const fixture = await createResendFixture({ overrideStatus, createdAgoMs, sentAgoMs })
    await setGateway(fixture.project, gatewayMode, gatewayAnswer)
    const bodiesBefore = await gatewayBodies(fixture.project)

    const resentCount = await resendFailedOrders()

    expect(resentCount).toBe(expectedReturn)
    const order = await findOrder(fixture.siteId, fixture.attemptId)
    expect(order).toMatchObject({ status: expectedStatus })
    const bodiesAfter = await gatewayBodies(fixture.project)
    const newBodies = bodiesAfter.slice(bodiesBefore.length)
    expect(newBodies).toHaveLength(expectedNewBodies)
    if (expectSameBodyAsRoute) {
      expect(newBodies[0]).toEqual(fixture.originalGatewayBody)
    }
  }
)

test('AO-13 a successfully resent order is marked forwarded with the order number from the gateway', async () => {
  const fixture = await createResendFixture({ overrideStatus: 'failed', createdAgoMs: HOUR, sentAgoMs: 3 * MINUTE })
  await setGateway(fixture.project, 'ok', { ok: true, type: 'order', orderNumber: '47010' })

  await resendFailedOrders()

  const order = await findOrder(fixture.siteId, fixture.attemptId)
  expect(order).toMatchObject({ status: 'forwarded', orderNumber: '47010' })
})

test('AO-13 resendFailedOrders sets sent_at to the time of the resend attempt', async () => {
  const fixture = await createResendFixture({ overrideStatus: 'failed', createdAgoMs: HOUR, sentAgoMs: 3 * MINUTE })
  await setGateway(fixture.project, 'fail')

  await resendFailedOrders()

  const order = await findOrder(fixture.siteId, fixture.attemptId)
  expect(order).not.toBeNull()
  expect(recentDate(order!.sentAt)).toBe(true)
})

test('AO-13 a retried order that replaced its body is resent using the latest gateway_body, not the first one', async () => {
  const prefix = `ao13-replace-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const slug = `${prefix}-site`
  const project = `${prefix}-project`
  const skuA = `${prefix}-a`
  const skuB = `${prefix}-b`
  const productA = await makeProduct({ sku: skuA, sectionId })
  const productB = await makeProduct({ sku: skuB, sectionId })
  await showOnSite(siteId, productA, { price: 173 })
  await showOnSite(siteId, productB, { price: 75 })
  await setGateway(project, 'fail')
  const attemptId = randomUUID()

  const first = await postOrder({
    site: slug,
    project,
    body: baseOrderBody({ attemptId, lines: [{ sku: skuA, quantity: 1 }], expectedTotal: 218 }),
  })
  expect(first.status).toBe(502)
  const second = await postOrder({
    site: slug,
    project,
    body: baseOrderBody({ attemptId, lines: [{ sku: skuB, quantity: 2 }], expectedTotal: 217 }),
  })
  expect(second.status).toBe(502)

  const order = await findOrder(siteId, attemptId)
  if (!order) {
    throw new Error('order was not created by the route')
  }
  await db
    .update(orders)
    .set({ sentAt: new Date(Date.now() - 3 * MINUTE) })
    .where(eq(orders.id, order.id))

  await setGateway(project, 'ok', { ok: true, type: 'order', orderNumber: '47020' })
  const resentCount = await resendFailedOrders()

  expect(resentCount).toBe(1)
  const finalOrder = await findOrder(siteId, attemptId)
  expect(finalOrder).toMatchObject({ status: 'forwarded', orderNumber: '47020' })

  const bodies = await gatewayBodies(project)
  expect(bodies).toHaveLength(3)
  expect(bodies[2]?.items).toBe(`${skuB}, ${skuB}`)
})

test('AO-13 one call resends every eligible order across projects, and a failure on one does not stop the rest', async () => {
  const silentFixture = await createResendFixture({
    overrideStatus: 'failed',
    createdAgoMs: 3 * HOUR,
    sentAgoMs: 3 * MINUTE,
  })
  const rejectFixture = await createResendFixture({
    overrideStatus: 'failed',
    createdAgoMs: 2 * HOUR,
    sentAgoMs: 3 * MINUTE,
  })
  const okFixture = await createResendFixture({ overrideStatus: 'failed', createdAgoMs: HOUR, sentAgoMs: 3 * MINUTE })
  await setGateway(silentFixture.project, 'silent')
  await setGateway(rejectFixture.project, 'reject')
  await setGateway(okFixture.project, 'ok', { ok: true, type: 'order', orderNumber: '47030' })
  const silentBodiesBefore = await gatewayBodies(silentFixture.project)
  const rejectBodiesBefore = await gatewayBodies(rejectFixture.project)
  const okBodiesBefore = await gatewayBodies(okFixture.project)

  const resentCount = await resendFailedOrders()

  expect(resentCount).toBe(1)
  const silentOrder = await findOrder(silentFixture.siteId, silentFixture.attemptId)
  const rejectOrder = await findOrder(rejectFixture.siteId, rejectFixture.attemptId)
  const okOrder = await findOrder(okFixture.siteId, okFixture.attemptId)
  expect(silentOrder).toMatchObject({ status: 'failed' })
  expect(rejectOrder).toMatchObject({ status: 'failed' })
  expect(okOrder).toMatchObject({ status: 'forwarded', orderNumber: '47030' })
  const silentBodiesAfter = await gatewayBodies(silentFixture.project)
  const rejectBodiesAfter = await gatewayBodies(rejectFixture.project)
  const okBodiesAfter = await gatewayBodies(okFixture.project)
  expect(silentBodiesAfter.slice(silentBodiesBefore.length)).toHaveLength(1)
  expect(rejectBodiesAfter.slice(rejectBodiesBefore.length)).toHaveLength(1)
  expect(okBodiesAfter.slice(okBodiesBefore.length)).toHaveLength(1)
})

// AO-16, AO-17, AO-18

async function setupSetFixture(setPrice = 135) {
  const prefix = `ao16-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`, setPrice)
  const sku = `${prefix}-a`
  const productId = await makeProduct({ sku, sectionId })
  await showOnSite(siteId, productId, { price: 173 })
  return { prefix, siteId, slug: `${prefix}-site`, project: `${prefix}-project`, sku }
}

function setOrderBody(sku: string, attemptId: string, expectedTotal: number, extra: Record<string, unknown> = {}) {
  return baseOrderBody({
    attemptId,
    lines: [{ sku, quantity: 1 }],
    premiumSet: true,
    expectedTotal,
    ...extra,
  })
}

async function changeSitePrice(siteId: number, price: number) {
  await db
    .update(siteSettings)
    .set({ value: price })
    .where(and(eq(siteSettings.siteId, siteId), eq(siteSettings.key, 'cart.setPrice')))
}

function setItemOf(gatewayBody: Record<string, unknown> | undefined) {
  const items = gatewayBody!.ecommerceItems as { item_id: string; price: number }[]
  return items.find(item => item.item_id === 'PREMIUM-SET')
}

test('AO-16 a browser-sent premiumSetPrice is ignored and the 409 carries the price of the site', async () => {
  const f = await setupSetFixture()
  const attemptId = randomUUID()

  const { status, body } = await postOrder({
    site: f.slug,
    project: f.project,
    body: setOrderBody(f.sku, attemptId, 219, { premiumSetPrice: 1 }),
  })

  expect(status).toBe(409)
  expect(body).toEqual(conflict(353, 135))
  expect(await orderRowsByAttempt(attemptId)).toEqual([])
  expect(await gatewayBodies(f.project)).toEqual([])
})

test('AO-16 the price of the site goes into the total, the order line and every place of the gateway body', async () => {
  const f = await setupSetFixture()
  const attemptId = randomUUID()

  const { status } = await postOrder({
    site: f.slug,
    project: f.project,
    body: setOrderBody(f.sku, attemptId, 353, { premiumSetPrice: 1 }),
  })

  expect(status).toBe(200)
  const [gatewayBody] = await gatewayBodies(f.project)
  const order = await findOrder(f.siteId, attemptId)
  expect(order).toMatchObject({ total: 353 })
  const setLine = (await findOrderLines(order!.id)).find(line => line.kind === 'premium_set')
  expect(setLine).toMatchObject({ sku: 'PREMIUM-SET', price: 135 })
  const setTitle = setLine!.title
  expect(setItemOf(gatewayBody)).toEqual({ item_id: 'PREMIUM-SET', item_name: setTitle, price: 135, quantity: 1 })
  expect(gatewayBody).toMatchObject({ premiumSet: 'Так, 135 грн', value: 353, total: '353 грн' })
  expect(gatewayBody!.products).toContain(`PREMIUM-SET — ${setTitle} × 1 = 135 грн`)
})

test('AO-16 each site takes its own set price', async () => {
  const f1 = await setupSetFixture(133)
  const f2 = await setupSetFixture(140)

  const first = await postOrder({
    site: f1.slug,
    project: f1.project,
    body: setOrderBody(f1.sku, randomUUID(), 351),
  })
  const second = await postOrder({
    site: f2.slug,
    project: f2.project,
    body: setOrderBody(f2.sku, randomUUID(), 358),
  })

  expect(first.status).toBe(200)
  expect(second.status).toBe(200)
  expect(setItemOf((await gatewayBodies(f1.project))[0])!.price).toBe(133)
  expect(setItemOf((await gatewayBodies(f2.project))[0])!.price).toBe(140)
})

test('AO-17 a 409 for an order without a set carries the set price of the site', async () => {
  const f = await setupSetFixture(140)

  const { status, body } = await postOrder({
    site: f.slug,
    project: f.project,
    body: baseOrderBody({ lines: [{ sku: f.sku, quantity: 1 }], expectedTotal: 1 }),
  })

  expect(status).toBe(409)
  expect(body).toEqual(conflict(218, 140))
})

test('AO-18 a resend after a price change sends the stored body with the old price and leaves the rows alone', async () => {
  const f = await setupSetFixture()
  const attemptId = randomUUID()
  await setGateway(f.project, 'fail')
  const created = await postOrder({ site: f.slug, project: f.project, body: setOrderBody(f.sku, attemptId, 353) })
  expect(created.status).toBe(502)
  const order = (await findOrder(f.siteId, attemptId))!
  await changeSitePrice(f.siteId, 140)
  await setGateway(f.project, 'ok')
  await db
    .update(orders)
    .set({ sentAt: new Date(Date.now() - 3 * 60_000) })
    .where(eq(orders.id, order.id))

  await resendFailedOrders()

  const bodies = await gatewayBodies(f.project)
  expect(bodies).toHaveLength(2)
  expect(setItemOf(bodies[1])!.price).toBe(135)
  expect(bodies[1]).toMatchObject({ value: 353 })
  expect(await findOrder(f.siteId, attemptId)).toMatchObject({ status: 'forwarded', total: 353 })
  expect(await findOrderLines(order.id)).toContainEqual(expect.objectContaining({ kind: 'premium_set', price: 135 }))
})

test('AO-18 a retry of a failed order after a price change is a 409 with the new price and the stored order stays', async () => {
  const f = await setupSetFixture()
  const attemptId = randomUUID()
  await setGateway(f.project, 'fail')
  const created = await postOrder({ site: f.slug, project: f.project, body: setOrderBody(f.sku, attemptId, 353) })
  expect(created.status).toBe(502)
  await changeSitePrice(f.siteId, 140)

  const retry = await postOrder({ site: f.slug, project: f.project, body: setOrderBody(f.sku, attemptId, 353) })

  expect(retry.status).toBe(409)
  expect(retry.body).toEqual(conflict(358, 140))
  expect(await findOrder(f.siteId, attemptId)).toMatchObject({ status: 'failed', total: 353 })
})

test('AO-18 a confirmed retry of a failed order is repriced by the new set price on the same row', async () => {
  const f = await setupSetFixture()
  const attemptId = randomUUID()
  await setGateway(f.project, 'fail')
  const created = await postOrder({ site: f.slug, project: f.project, body: setOrderBody(f.sku, attemptId, 353) })
  expect(created.status).toBe(502)
  const order = (await findOrder(f.siteId, attemptId))!
  await changeSitePrice(f.siteId, 140)
  await setGateway(f.project, 'ok')

  const retry = await postOrder({ site: f.slug, project: f.project, body: setOrderBody(f.sku, attemptId, 358) })

  expect(retry.status).toBe(200)
  expect(await findOrder(f.siteId, attemptId)).toMatchObject({ id: order.id, status: 'forwarded', total: 358 })
  expect(await findOrderLines(order.id)).toEqual(
    expect.arrayContaining([expect.objectContaining({ kind: 'premium_set', price: 140 })])
  )
  expect(setItemOf((await gatewayBodies(f.project)).at(-1))!.price).toBe(140)
})

test('AO-18 a forwarded order is returned as it was after a price change, without a new total', async () => {
  const f = await setupSetFixture()
  const attemptId = randomUUID()
  await setGateway(f.project, 'ok', { ok: true, type: 'order', orderNumber: '47021' })
  const created = await postOrder({ site: f.slug, project: f.project, body: setOrderBody(f.sku, attemptId, 353) })
  expect(created.status).toBe(200)
  await changeSitePrice(f.siteId, 140)

  const retry = await postOrder({ site: f.slug, project: f.project, body: setOrderBody(f.sku, attemptId, 353) })

  expect(retry.status).toBe(200)
  expect(retry.body).toEqual({ orderNumber: '47021' })
  expect(await gatewayBodies(f.project)).toHaveLength(1)
})

test('AO-16 a site without its own set price answers 500 even for an order without a set, and a common row does not stand in', async () => {
  const f = await setupSetFixture()
  await db.delete(siteSettings).where(and(eq(siteSettings.siteId, f.siteId), eq(siteSettings.key, 'cart.setPrice')))
  const attemptId = randomUUID()
  await db.insert(siteSettings).values({ key: 'cart.setPrice', siteId: null, value: 99 })

  try {
    const { status } = await postOrder({
      site: f.slug,
      project: f.project,
      body: baseOrderBody({ attemptId, lines: [{ sku: f.sku, quantity: 1 }], expectedTotal: 218 }),
    })

    expect(status).toBe(500)
    expect(await orderRowsByAttempt(attemptId)).toEqual([])
    expect(await gatewayBodies(f.project)).toEqual([])
  } finally {
    await db.delete(siteSettings).where(and(isNull(siteSettings.siteId), eq(siteSettings.key, 'cart.setPrice')))
  }
})

// AO-24 - AO-27

type SaleSiteKey = 'L' | 'L2' | 'N'

async function setupSaleFixture() {
  const prefix = `ao-sale-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteIds: Record<SaleSiteKey, number> = { L: 0, L2: 0, N: 0 }
  for (const key of ['L', 'L2', 'N'] as const) {
    const rows = await db
      .insert(sites)
      .values({ slug: `${prefix}-${key}`, title: `${prefix}-${key}` })
      .returning({ id: sites.id })
    siteIds[key] = firstId(rows)
    await seedSiteSettings(siteIds[key], key === 'N' ? {} : { 'sale.timerMinutes': 5 })
  }
  const skuA = `${prefix}-a`
  const skuB = `${prefix}-b`
  const skuC = `${prefix}-c`
  const productA = await makeProduct({ sku: skuA, sectionId })
  const productB = await makeProduct({ sku: skuB, sectionId })
  const productC = await makeProduct({ sku: skuC, sectionId })
  await showOnSite(siteIds.L, productA, { price: 159 })
  await showOnSite(siteIds.L2, productA, { price: 159 })
  await showOnSite(siteIds.N, productA, { price: 159 })
  await showOnSite(siteIds.L, productB, { price: 149 })
  await showOnSite(siteIds.L2, productB, { price: 149 })
  await showOnSite(siteIds.L, productC, { price: 173 })
  await db.insert(superSaleProducts).values([
    { siteId: siteIds.L, productId: productA, salePrice: 113 },
    { siteId: siteIds.L, productId: productB, salePrice: 118 },
    { siteId: siteIds.L2, productId: productA, salePrice: 99 },
    { siteId: siteIds.N, productId: productA, salePrice: 113 },
  ])
  return {
    prefix,
    sectionId,
    siteIds,
    skuA,
    skuB,
    skuC,
    productA,
    productB,
    productC,
    titleA: `Title ${skuA}`,
    titleB: `Title ${skuB}`,
  }
}

type SaleFixture = Awaited<ReturnType<typeof setupSaleFixture>>

function saleProject(f: SaleFixture, key: SaleSiteKey) {
  return `${f.prefix}-project-${key}`
}

async function postSaleOrder(
  f: SaleFixture,
  key: SaleSiteKey,
  lines: { sku: string; quantity: number; sale?: boolean }[],
  expectedTotal: number,
  extra: Record<string, unknown> = {}
) {
  const attemptId = typeof extra.attemptId === 'string' ? extra.attemptId : randomUUID()
  const result = await postOrder({
    site: `${f.prefix}-${key}`,
    project: saleProject(f, key),
    body: baseOrderBody({ attemptId, lines, expectedTotal, ...extra }),
  })
  return { ...result, attemptId }
}

async function saleLines(f: SaleFixture, key: SaleSiteKey, attemptId: string) {
  const order = await findOrder(f.siteIds[key], attemptId)
  expect(order).not.toBeNull()
  return findOrderLines(order!.id)
}

async function expectNothingStored(f: SaleFixture, key: SaleSiteKey, attemptId: string) {
  expect(await orderRowsByAttempt(attemptId)).toEqual([])
  expect(await gatewayBodies(saleProject(f, key))).toEqual([])
}

test('AO-24 a marked line of a listed product is priced at the sale price and the gateway body carries nothing about the sale', async () => {
  const f = await setupSaleFixture()

  const { status, attemptId } = await postSaleOrder(f, 'L', [{ sku: f.skuA, quantity: 1, sale: true }], 158)

  expect(status).toBe(200)
  const order = await findOrder(f.siteIds.L, attemptId)
  expect(order).toMatchObject({ total: 158, fop: false })
  expect(await findOrderLines(order!.id)).toEqual([
    expect.objectContaining({ sku: f.skuA, price: 113, quantity: 1, kind: 'product', sale: true }),
  ])
  const project = saleProject(f, 'L')
  expect(await gatewayBodies(project)).toEqual([
    {
      type: 'order',
      project,
      subject: `${project} — Замовлення`,
      name: 'Олена',
      surname: 'Коваль',
      phone: '0635818420',
      area: 'Київська',
      city: 'Київ',
      warehouse: 'Відділення №1',
      comment: '',
      items: f.skuA,
      products: `${f.skuA} — ${f.titleA} × 1 = 113 грн`,
      premiumSet: 'Ні',
      fees: 'Флакон: 1 × 11 = 11 грн; Спрей: 1 × 11 = 11 грн; Пакування: 23 грн',
      bottleFee: 11,
      sprayFee: 11,
      packingFee: 23,
      fop: 'Оплата на ФОП - Ні',
      fopDiscount: '',
      total: '158 грн',
      value: 158,
      currency: 'UAH',
      source: 'https://shop.example/catalog/women',
      ecommerceItems: [{ item_id: f.skuA, item_name: f.titleA, price: 113, quantity: 1 }],
      transaction_id: `${f.prefix}-L-${attemptId}`,
      attribution: { utm_source: 'fb' },
    },
  ])
})

test('AO-24 the fop discount is taken from the total that already has the sale price', async () => {
  const f = await setupSaleFixture()

  const { status, attemptId } = await postSaleOrder(f, 'L', [{ sku: f.skuA, quantity: 1, sale: true }], 147, {
    fop: true,
    paymentScreenshot: 'data:image/jpeg;base64,/9j/4AAQ',
  })

  expect(status).toBe(200)
  const order = await findOrder(f.siteIds.L, attemptId)
  expect(order).toMatchObject({ fopDiscount: 11, total: 147 })
  expect(await gatewayBodies(saleProject(f, 'L'))).toEqual([
    expect.objectContaining({ fopDiscount: '11 грн', total: '147 грн', value: 147 }),
  ])
  expect(await findOrderLines(order!.id)).toEqual([expect.objectContaining({ sku: f.skuA, price: 113, sale: true })])
})

test('AO-25 only the marked line gets the sale price, an unmarked listed product in the same order keeps the site price', async () => {
  const f = await setupSaleFixture()

  const { status, attemptId } = await postSaleOrder(
    f,
    'L',
    [
      { sku: f.skuA, quantity: 2, sale: true },
      { sku: f.skuB, quantity: 1 },
    ],
    464
  )

  expect(status).toBe(200)
  expect(await findOrder(f.siteIds.L, attemptId)).toMatchObject({ total: 464 })
  const lines = await saleLines(f, 'L', attemptId)
  expect(lines).toHaveLength(2)
  expect(lines).toContainEqual(expect.objectContaining({ sku: f.skuA, price: 113, quantity: 2, sale: true }))
  expect(lines).toContainEqual(expect.objectContaining({ sku: f.skuB, price: 149, quantity: 1, sale: false }))
  const [gatewayBody] = await gatewayBodies(saleProject(f, 'L'))
  expect(gatewayBody?.ecommerceItems).toEqual([
    { item_id: f.skuA, item_name: f.titleA, price: 113, quantity: 2 },
    { item_id: f.skuB, item_name: f.titleB, price: 149, quantity: 1 },
  ])
})

test('AO-24 AO-26 two sites with a list take their own sale price for the same product', async () => {
  const f = await setupSaleFixture()

  const onL = await postSaleOrder(f, 'L', [{ sku: f.skuA, quantity: 1, sale: true }], 158)
  const onL2 = await postSaleOrder(f, 'L2', [{ sku: f.skuA, quantity: 2, sale: true }], 265)

  expect(onL.status).toBe(200)
  expect(onL2.status).toBe(200)
  expect(await saleLines(f, 'L', onL.attemptId)).toEqual([
    expect.objectContaining({ sku: f.skuA, price: 113, sale: true }),
  ])
  expect(await saleLines(f, 'L2', onL2.attemptId)).toEqual([
    expect.objectContaining({ sku: f.skuA, price: 99, sale: true }),
  ])
  const [bodyL] = await gatewayBodies(saleProject(f, 'L'))
  const [bodyL2] = await gatewayBodies(saleProject(f, 'L2'))
  expect(bodyL?.ecommerceItems).toEqual([{ item_id: f.skuA, item_name: f.titleA, price: 113, quantity: 1 }])
  expect(bodyL2?.ecommerceItems).toEqual([{ item_id: f.skuA, item_name: f.titleA, price: 99, quantity: 2 }])
})

test('AO-26 a mark on a site without its own sale.timerMinutes is dropped even though the table has a row for that site', async () => {
  const f = await setupSaleFixture()
  const lines = [{ sku: f.skuA, quantity: 1, sale: true }]

  const first = await postSaleOrder(f, 'N', lines, 158)

  expect(first.status).toBe(409)
  expect(first.body).toEqual(conflict(204))
  await expectNothingStored(f, 'N', first.attemptId)
  const second = await postSaleOrder(f, 'N', lines, 204, { attemptId: first.attemptId })
  expect(second.status).toBe(200)
  expect(await saleLines(f, 'N', first.attemptId)).toEqual([
    expect.objectContaining({ sku: f.skuA, price: 159, sale: false }),
  ])
  expect(await findOrder(f.siteIds.N, first.attemptId)).toMatchObject({ total: 204 })
})

test('AO-26 a mark on a product that is listed only on another site is dropped', async () => {
  const f = await setupSaleFixture()
  const lines = [{ sku: f.skuB, quantity: 1, sale: true }]

  const first = await postSaleOrder(f, 'L2', lines, 163)

  expect(first.status).toBe(409)
  expect(first.body).toEqual(conflict(194))
  await expectNothingStored(f, 'L2', first.attemptId)
  const second = await postSaleOrder(f, 'L2', lines, 194, { attemptId: first.attemptId })
  expect(second.status).toBe(200)
  expect(await saleLines(f, 'L2', first.attemptId)).toEqual([
    expect.objectContaining({ sku: f.skuB, price: 149, sale: false }),
  ])
})

test('AO-26 a mark is dropped when the site price was lowered below the sale price', async () => {
  const f = await setupSaleFixture()
  await db
    .update(siteProducts)
    .set({ price: 110 })
    .where(and(eq(siteProducts.siteId, f.siteIds.L), eq(siteProducts.productId, f.productA)))
  const lines = [{ sku: f.skuA, quantity: 1, sale: true }]

  const first = await postSaleOrder(f, 'L', lines, 158)

  expect(first.status).toBe(409)
  expect(first.body).toEqual(conflict(155))
  await expectNothingStored(f, 'L', first.attemptId)
  const second = await postSaleOrder(f, 'L', lines, 155, { attemptId: first.attemptId })
  expect(second.status).toBe(200)
  expect(await saleLines(f, 'L', first.attemptId)).toEqual([
    expect.objectContaining({ sku: f.skuA, price: 110, sale: false }),
  ])
})

test('AO-26 a sale price equal to the site price is not a sale, the order is accepted at once with sale false', async () => {
  const f = await setupSaleFixture()
  await db
    .update(siteProducts)
    .set({ price: 113 })
    .where(and(eq(siteProducts.siteId, f.siteIds.L), eq(siteProducts.productId, f.productA)))

  const { status, attemptId } = await postSaleOrder(f, 'L', [{ sku: f.skuA, quantity: 1, sale: true }], 158)

  expect(status).toBe(200)
  expect(await saleLines(f, 'L', attemptId)).toEqual([
    expect.objectContaining({ sku: f.skuA, price: 113, sale: false }),
  ])
})

test('AO-26 a recognised mark and a dropped mark in one order are decided line by line', async () => {
  const f = await setupSaleFixture()
  const lines = [
    { sku: f.skuA, quantity: 1, sale: true },
    { sku: f.skuC, quantity: 1, sale: true },
  ]

  const first = await postSaleOrder(f, 'L', lines, 999)

  expect(first.status).toBe(409)
  expect(first.body).toEqual(conflict(353))
  await expectNothingStored(f, 'L', first.attemptId)
  const second = await postSaleOrder(f, 'L', lines, 353, { attemptId: first.attemptId })
  expect(second.status).toBe(200)
  const stored = await saleLines(f, 'L', first.attemptId)
  expect(stored).toContainEqual(expect.objectContaining({ sku: f.skuA, price: 113, sale: true }))
  expect(stored).toContainEqual(expect.objectContaining({ sku: f.skuC, price: 173, sale: false }))
})

test('AO-26 a list row left by a deleted product with the same sku gives the new product no sale price', async () => {
  const f = await setupSaleFixture()
  const deletedId = await makeProduct({
    sku: f.skuC,
    sectionId: f.sectionId,
    isActive: false,
    brandId: await insertBrand(`Brand deleted ${f.prefix}`),
  })
  await showOnSite(f.siteIds.L, deletedId, { price: 150 })
  await db.insert(superSaleProducts).values({ siteId: f.siteIds.L, productId: deletedId, salePrice: 113 })
  const lines = [{ sku: f.skuC, quantity: 1, sale: true }]

  const first = await postSaleOrder(f, 'L', lines, 158)

  expect(first.status).toBe(409)
  expect(first.body).toEqual(conflict(218))
  await expectNothingStored(f, 'L', first.attemptId)
  const second = await postSaleOrder(f, 'L', lines, 218, { attemptId: first.attemptId })
  expect(second.status).toBe(200)
  expect(await saleLines(f, 'L', first.attemptId)).toEqual([
    expect.objectContaining({ sku: f.skuC, price: 173, sale: false, productId: f.productC }),
  ])
})

test('AO-11 AO-26 a retry replaces the stored line by the mark of the retry and a dropped mark is stored as sale false', async () => {
  const f = await setupSaleFixture()
  const project = saleProject(f, 'L')
  const attemptId = randomUUID()
  await setGateway(project, 'fail')

  const step1 = await postSaleOrder(f, 'L', [{ sku: f.skuA, quantity: 1 }], 204, { attemptId })
  expect(step1.status).toBe(502)
  expect(await findOrder(f.siteIds.L, attemptId)).toMatchObject({ status: 'failed' })
  expect(await saleLines(f, 'L', attemptId)).toEqual([
    expect.objectContaining({ sku: f.skuA, price: 159, sale: false }),
  ])

  const step2 = await postSaleOrder(f, 'L', [{ sku: f.skuA, quantity: 1, sale: true }], 158, { attemptId })
  expect(step2.status).toBe(502)
  expect(await saleLines(f, 'L', attemptId)).toEqual([expect.objectContaining({ sku: f.skuA, price: 113, sale: true })])

  await db
    .delete(superSaleProducts)
    .where(and(eq(superSaleProducts.siteId, f.siteIds.L), eq(superSaleProducts.productId, f.productA)))
  await setGateway(project, 'ok')
  const step3 = await postSaleOrder(f, 'L', [{ sku: f.skuA, quantity: 1, sale: true }], 158, { attemptId })
  expect(step3.status).toBe(409)
  expect(step3.body).toEqual(conflict(204))
  expect(await saleLines(f, 'L', attemptId)).toEqual([expect.objectContaining({ sku: f.skuA, price: 113, sale: true })])

  const step4 = await postSaleOrder(f, 'L', [{ sku: f.skuA, quantity: 1, sale: true }], 204, { attemptId })
  expect(step4.status).toBe(200)
  expect(await saleLines(f, 'L', attemptId)).toEqual([
    expect.objectContaining({ sku: f.skuA, price: 159, sale: false }),
  ])
})

test('AO-27 a list row deleted after a first order gives the next order the full price and leaves the stored line alone', async () => {
  const f = await setupSaleFixture()
  const lines = [{ sku: f.skuA, quantity: 1, sale: true }]
  const first = await postSaleOrder(f, 'L', lines, 158)
  expect(first.status).toBe(200)
  await db
    .delete(superSaleProducts)
    .where(and(eq(superSaleProducts.siteId, f.siteIds.L), eq(superSaleProducts.productId, f.productA)))

  const second = await postSaleOrder(f, 'L', lines, 158)

  expect(second.status).toBe(409)
  expect(second.body).toEqual(conflict(204))
  expect(await orderRowsByAttempt(second.attemptId)).toEqual([])
  expect(await saleLines(f, 'L', first.attemptId)).toEqual([
    expect.objectContaining({ sku: f.skuA, price: 113, sale: true }),
  ])
})

test('AO-27 a changed sale price is read again: the old expectedTotal gets a 409 and the confirmed retry is priced at the new one', async () => {
  const f = await setupSaleFixture()
  await db
    .update(superSaleProducts)
    .set({ salePrice: 119 })
    .where(and(eq(superSaleProducts.siteId, f.siteIds.L), eq(superSaleProducts.productId, f.productA)))
  const lines = [{ sku: f.skuA, quantity: 1, sale: true }]

  const first = await postSaleOrder(f, 'L', lines, 158)

  expect(first.status).toBe(409)
  expect(first.body).toEqual(conflict(164))
  await expectNothingStored(f, 'L', first.attemptId)
  const second = await postSaleOrder(f, 'L', lines, 164, { attemptId: first.attemptId })
  expect(second.status).toBe(200)
  expect(await saleLines(f, 'L', first.attemptId)).toEqual([
    expect.objectContaining({ sku: f.skuA, price: 119, sale: true }),
  ])
})
