import { randomInt, randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, afterEach, expect, test, vi } from 'vitest'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { brands, images, orders, products, sections, siteProducts, sites } from '../src/db/schema.ts'
import { seedSiteSettings } from './site-settings-seed.ts'

const GATEWAY_CONTROL_BASE = 'http://127.0.0.1:3191/control'
const MINUTE = 60_000
const TEN_MINUTES = 10 * MINUTE

afterAll(async () => {
  await db.$client.end()
})

afterEach(() => {
  vi.useRealTimers()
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

async function setupValidOrderFixture(prefix: string) {
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  await seedSiteSettings(siteId)
  const brandId = await insertBrand(`Brand ${prefix}`)
  const sku = `${prefix}-sku`
  const productRows = await db
    .insert(products)
    .values({
      sku,
      sectionId,
      title: `Title ${prefix}`,
      brandId,
      descriptionHtml: `<p>${prefix}</p>`,
    })
    .returning({ id: products.id })
  const productId = firstId(productRows)
  await db.insert(siteProducts).values({ siteId, productId, price: 173 })
  await db.insert(images).values({ productId, path: `${sku}.jpg`, width: 10, height: 10 })
  return { slug: `${prefix}-site`, siteId, sku }
}

function validOrderBody(fixture: { sku: string }, attemptId: string) {
  return {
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
  }
}

type PostInput = {
  route: '/orders' | '/leads'
  site?: string
  project?: string
  ip?: string | null
  body?: unknown
}

async function post(input: PostInput) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (input.site !== undefined) {
    headers['X-Site'] = input.site
  }
  if (input.route === '/orders' && input.site !== undefined) {
    headers['X-Site-Sections'] = input.site.replace(/-site$/, '-section')
  }
  if (input.project !== undefined) {
    headers['X-Gateway-Project'] = input.project
  }
  if (input.ip !== null) {
    headers['X-Client-IP'] = input.ip ?? uniqueIp()
  }
  const res = await app.request(input.route, { method: 'POST', headers, body: JSON.stringify(input.body ?? {}) })
  const body = (await res.json().catch(() => null)) as unknown
  return { status: res.status, body, retryAfter: res.headers.get('Retry-After') }
}

async function sendMany(count: number, input: Omit<PostInput, 'body'>) {
  const statuses: number[] = []
  for (let i = 0; i < count; i++) {
    const { status } = await post({ ...input, body: {} })
    statuses.push(status)
  }
  return statuses
}

async function ordersByAttempt(attemptId: string) {
  return db.select().from(orders).where(eq(orders.attemptId, attemptId))
}

async function gatewayBodies(project: string): Promise<Record<string, unknown>[]> {
  const res = await fetch(`${GATEWAY_CONTROL_BASE}/${encodeURIComponent(project)}`)
  return (await res.json()) as Record<string, unknown>[]
}

type ExampleCase = { name: string; run: () => Promise<void> }

const exampleCases: ExampleCase[] = [
  {
    name: 'AB-5 the first 30 requests from one address within the window all get their normal 400, not 429',
    run: async () => {
      const prefix = `ab5-30-${uid()}`
      await insertSite(`${prefix}-site`)
      await insertSection(`${prefix}-section`)
      const ip = uniqueIp()

      const statuses = await sendMany(30, {
        route: '/orders',
        site: `${prefix}-site`,
        project: `${prefix}-project`,
        ip,
      })

      expect(statuses).toEqual(Array(30).fill(400))
    },
  },
  {
    name: 'AB-5 the 31st request one minute after the first 30 is rejected with 429 and a Retry-After of 540 to 600',
    run: async () => {
      const prefix = `ab5-31-${uid()}`
      await insertSite(`${prefix}-site`)
      await insertSection(`${prefix}-section`)
      const ip = uniqueIp()
      const start = new Date('2030-01-01T00:00:00.000Z')
      vi.setSystemTime(start)

      const statuses = await sendMany(30, {
        route: '/orders',
        site: `${prefix}-site`,
        project: `${prefix}-project`,
        ip,
      })
      expect(statuses).toEqual(Array(30).fill(400))

      vi.setSystemTime(new Date(start.getTime() + MINUTE))
      const { status, body, retryAfter } = await post({
        route: '/orders',
        site: `${prefix}-site`,
        project: `${prefix}-project`,
        ip,
        body: {},
      })

      expect(status).toBe(429)
      expect(body).toEqual({ error: 'too_many_requests' })
      const seconds = Number(retryAfter)
      expect(Number.isInteger(seconds)).toBe(true)
      expect(seconds).toBeGreaterThanOrEqual(540)
      expect(seconds).toBeLessThanOrEqual(600)
    },
  },
  {
    name: 'AB-7 30 requests to POST /leads from an address do not count against POST /orders from the same address',
    run: async () => {
      const prefix = `ab7-route-${uid()}`
      await insertSite(`${prefix}-site`)
      await insertSection(`${prefix}-section`)
      const ip = uniqueIp()

      await sendMany(30, { route: '/leads', site: `${prefix}-site`, project: `${prefix}-project`, ip })
      const { status } = await post({
        route: '/orders',
        site: `${prefix}-site`,
        project: `${prefix}-project`,
        ip,
        body: {},
      })

      expect(status).toBe(400)
    },
  },
  {
    name: 'AB-7 30 requests from address A do not count against a request from address B on the same route',
    run: async () => {
      const prefix = `ab7-addr-${uid()}`
      await insertSite(`${prefix}-site`)
      await insertSection(`${prefix}-section`)
      const ipA = uniqueIp()
      const ipB = uniqueIp()

      await sendMany(30, { route: '/orders', site: `${prefix}-site`, project: `${prefix}-project`, ip: ipA })
      const { status } = await post({
        route: '/orders',
        site: `${prefix}-site`,
        project: `${prefix}-project`,
        ip: ipB,
        body: {},
      })

      expect(status).toBe(400)
    },
  },
  {
    name: 'AB-6 a fully valid order sent as the 31st request is rejected with 429 and nothing is saved or forwarded',
    run: async () => {
      const prefix = `ab6-${uid()}`
      const fixture = await setupValidOrderFixture(prefix)
      const project = `${prefix}-project`
      const ip = uniqueIp()

      await sendMany(30, { route: '/orders', site: fixture.slug, project, ip })
      const attemptId = randomUUID()
      const { status, body } = await post({
        route: '/orders',
        site: fixture.slug,
        project,
        ip,
        body: validOrderBody(fixture, attemptId),
      })

      expect(status).toBe(429)
      expect(body).toEqual({ error: 'too_many_requests' })
      expect(await ordersByAttempt(attemptId)).toEqual([])
      expect(await gatewayBodies(project)).toEqual([])
    },
  },
  {
    name: 'AB-8 a request 10 minutes and 1 second after the first of 30 is accepted with its normal 400, not 429',
    run: async () => {
      const prefix = `ab8-reset-${uid()}`
      await insertSite(`${prefix}-site`)
      await insertSection(`${prefix}-section`)
      const ip = uniqueIp()
      const start = new Date('2030-02-01T00:00:00.000Z')
      vi.setSystemTime(start)

      await sendMany(30, { route: '/orders', site: `${prefix}-site`, project: `${prefix}-project`, ip })
      vi.setSystemTime(new Date(start.getTime() + TEN_MINUTES + 1000))
      const { status } = await post({
        route: '/orders',
        site: `${prefix}-site`,
        project: `${prefix}-project`,
        ip,
        body: {},
      })

      expect(status).toBe(400)
    },
  },
  {
    name: 'AB-8 the window slides request by request, so only 10 of 11 new requests pass after a partly aged batch',
    run: async () => {
      const prefix = `ab8-slide-${uid()}`
      await insertSite(`${prefix}-site`)
      await insertSection(`${prefix}-section`)
      const ip = uniqueIp()
      const start = new Date('2030-03-01T00:00:00.000Z')
      vi.setSystemTime(start)

      await sendMany(10, { route: '/orders', site: `${prefix}-site`, project: `${prefix}-project`, ip })
      vi.setSystemTime(new Date(start.getTime() + 5 * MINUTE))
      await sendMany(20, { route: '/orders', site: `${prefix}-site`, project: `${prefix}-project`, ip })
      vi.setSystemTime(new Date(start.getTime() + TEN_MINUTES + 1000))
      const statuses = await sendMany(11, {
        route: '/orders',
        site: `${prefix}-site`,
        project: `${prefix}-project`,
        ip,
      })

      expect(statuses.slice(0, 10)).toEqual(Array(10).fill(400))
      expect(statuses[10]).toBe(429)
    },
  },
  {
    name: 'AB-5 429 refusals do not enter the window, so a request at 10:01 passes after 30 refused requests at 5:00',
    run: async () => {
      const prefix = `ab5-refusals-${uid()}`
      await insertSite(`${prefix}-site`)
      await insertSection(`${prefix}-section`)
      const ip = uniqueIp()
      const input = { route: '/orders', site: `${prefix}-site`, project: `${prefix}-project`, ip } as const
      const start = new Date('2030-04-01T00:00:00.000Z')
      vi.setSystemTime(start)

      expect(await sendMany(10, input)).toEqual(Array(10).fill(400))
      vi.setSystemTime(new Date(start.getTime() + 4 * MINUTE))
      expect(await sendMany(20, input)).toEqual(Array(20).fill(400))
      vi.setSystemTime(new Date(start.getTime() + 5 * MINUTE))
      expect(await sendMany(30, input)).toEqual(Array(30).fill(429))
      vi.setSystemTime(new Date(start.getTime() + TEN_MINUTES + 1000))
      const { status } = await post({ ...input, body: {} })

      expect(status).toBe(400)
    },
  },
  {
    name: 'AB-5 40 simultaneous requests from one address give exactly 30 answers 400 and 10 answers 429',
    run: async () => {
      const prefix = `ab5-parallel-${uid()}`
      await insertSite(`${prefix}-site`)
      await insertSection(`${prefix}-section`)
      const ip = uniqueIp()

      const results = await Promise.all(
        Array.from({ length: 40 }, () =>
          post({ route: '/orders', site: `${prefix}-site`, project: `${prefix}-project`, ip, body: {} })
        )
      )
      const statuses = results.map(result => result.status)

      expect(statuses.filter(status => status === 400)).toHaveLength(30)
      expect(statuses.filter(status => status === 429)).toHaveLength(10)
    },
  },
  {
    name: 'AB-9 a fully valid order without an X-Client-IP header gets 500 and nothing is saved or forwarded',
    run: async () => {
      const prefix = `ab9-missing-${uid()}`
      const fixture = await setupValidOrderFixture(prefix)
      const project = `${prefix}-project`
      const attemptId = randomUUID()

      const { status, body } = await post({
        route: '/orders',
        site: fixture.slug,
        project,
        ip: null,
        body: validOrderBody(fixture, attemptId),
      })

      expect(status).toBe(500)
      expect(body).toEqual({ error: 'client_ip_missing' })
      expect(await ordersByAttempt(attemptId)).toEqual([])
      expect(await gatewayBodies(project)).toEqual([])
    },
  },
  {
    name: 'AB-9 an empty X-Client-IP header value is rejected the same way as a missing one',
    run: async () => {
      const prefix = `ab9-empty-${uid()}`
      const fixture = await setupValidOrderFixture(prefix)
      const project = `${prefix}-project`
      const attemptId = randomUUID()

      const { status, body } = await post({
        route: '/orders',
        site: fixture.slug,
        project,
        ip: '',
        body: validOrderBody(fixture, attemptId),
      })

      expect(status).toBe(500)
      expect(body).toEqual({ error: 'client_ip_missing' })
      expect(await ordersByAttempt(attemptId)).toEqual([])
      expect(await gatewayBodies(project)).toEqual([])
    },
  },
]

test.each(exampleCases)('$name', async ({ run }) => {
  await run()
})
