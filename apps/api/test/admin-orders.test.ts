import { randomInt, randomUUID } from 'node:crypto'
import { inspect } from 'node:util'
import { eq, sql } from 'drizzle-orm'
import { afterAll, afterEach, expect, test, vi } from 'vitest'
import { createAccount } from '../src/admin/accounts.ts'
import { app } from '../src/app.ts'
import { seedSiteSettings } from './site-settings-seed.ts'
import { db } from '../src/db/client.ts'
import {
  adminJournal,
  brands,
  images,
  leads,
  orderLines,
  orders,
  products,
  sections,
  siteProducts,
  sites,
} from '../src/db/schema.ts'

const PASSWORD = 'secret-pass-1'
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const GATEWAY_CONTROL_BASE = 'http://127.0.0.1:3191/control'

const cleanups: Array<() => Promise<void>> = []

afterEach(async () => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  for (const cleanup of cleanups.splice(0)) {
    await cleanup()
  }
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

function uniquePhone() {
  return `0${randomInt(100_000_000, 999_999_999)}`
}

function firstId(rows: { id: number }[]) {
  const [row] = rows
  if (!row) {
    throw new Error('insert did not return a row')
  }
  return row.id
}

type Actor = { login: string; token: string }

async function makeActor(options: { isOwner?: boolean } = {}, appToUse = app): Promise<Actor> {
  const login = `u${uid()}`
  const result = await createAccount({ login, name: 'Влад', password: PASSWORD, isOwner: options.isOwner ?? false })
  if (!result.ok) {
    throw new Error(`createAccount failed: ${JSON.stringify(result.problems)}`)
  }
  const res = await appToUse.request('/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client-IP': uniqueIp() },
    body: JSON.stringify({ login, password: PASSWORD }),
  })
  expect(res.status).toBe(200)
  const line = res.headers.getSetCookie().find(part => part.startsWith('admin_session='))
  if (!line) {
    throw new Error('no admin_session cookie in response')
  }
  return { login, token: line.split(';')[0]!.slice('admin_session='.length) }
}

function get(path: string, token: string | undefined, extraHeaders: Record<string, string> = {}, appToUse = app) {
  const headers: Record<string, string> = { ...extraHeaders }
  if (token !== undefined) {
    headers.Cookie = `admin_session=${token}`
  }
  return appToUse.request(path, { method: 'GET', headers })
}

async function makeSite(title = 'Альфа') {
  const slug = `s${uid()}`
  const rows = await db.insert(sites).values({ slug, title }).returning({ id: sites.id })
  return { id: firstId(rows), slug, title }
}

type OrderSeed = {
  orderNumber?: string | null
  name?: string
  surname?: string
  phone?: string
  area?: string
  city?: string
  warehouse?: string
  comment?: string
  premiumSet?: boolean
  fop?: boolean
  total?: number
  status?: 'new' | 'forwarded' | 'failed'
  opencart?: 'created' | 'test' | 'skipped' | 'failed' | 'unknown' | null
  pageUrl?: string
  createdAt?: string
  sentAt?: string
  gatewayBody?: Record<string, unknown>
  attribution?: Record<string, string>
  bottle?: number
  spray?: number
  packing?: number
  fopDiscount?: number
}

function orderValues(siteId: number, seed: OrderSeed) {
  return {
    siteId,
    attemptId: randomUUID(),
    status: seed.status ?? 'forwarded',
    opencart: seed.opencart ?? null,
    orderNumber: seed.orderNumber === undefined ? null : seed.orderNumber,
    name: seed.name ?? 'Олена',
    surname: seed.surname ?? 'Іванова',
    phone: seed.phone ?? '0635818420',
    area: seed.area ?? 'Київська',
    city: seed.city ?? 'Київ',
    warehouse: seed.warehouse ?? 'Відділення 5',
    comment: seed.comment ?? '',
    premiumSet: seed.premiumSet ?? false,
    fop: seed.fop ?? false,
    bottle: seed.bottle ?? 0,
    spray: seed.spray ?? 0,
    packing: seed.packing ?? 0,
    fopDiscount: seed.fopDiscount ?? 0,
    total: seed.total ?? 100,
    attribution: seed.attribution ?? {},
    pageUrl: seed.pageUrl ?? 'https://example.test/page',
    gatewayBody: seed.gatewayBody ?? {},
    ...(seed.createdAt ? { createdAt: new Date(seed.createdAt) } : {}),
    ...(seed.sentAt ? { sentAt: new Date(seed.sentAt) } : {}),
  }
}

async function insertOrder(siteId: number, seed: OrderSeed = {}) {
  return firstId(await db.insert(orders).values(orderValues(siteId, seed)).returning({ id: orders.id }))
}

async function insertOrders(siteId: number, seeds: OrderSeed[]) {
  const ids: number[] = []
  for (const seed of seeds) {
    ids.push(await insertOrder(siteId, seed))
  }
  return ids
}

type LineSeed = {
  kind?: 'product' | 'prize' | 'certificate' | 'premium_set'
  sku?: string
  title?: string
  price?: number
  quantity?: number
  productId?: number | null
  sale?: boolean
}

async function insertLines(orderId: number, seeds: LineSeed[]) {
  for (const seed of seeds) {
    await db.insert(orderLines).values({
      orderId,
      productId: seed.productId ?? null,
      kind: seed.kind ?? 'product',
      sku: seed.sku ?? 'A1',
      title: seed.title ?? 'Парфуми',
      price: seed.price ?? 100,
      quantity: seed.quantity ?? 1,
      ...(seed.sale === undefined ? {} : { sale: seed.sale }),
    })
  }
}

type LeadSeed = {
  kind?: 'footer' | 'chat' | 'director' | 'replace' | 'callback' | 'review'
  status?: 'new' | 'forwarded' | 'failed'
  name?: string | null
  phone?: string | null
  message?: string
  pageUrl?: string
  createdAt?: string
  sentAt?: string
  gatewayBody?: Record<string, unknown>
  attribution?: Record<string, string>
}

async function insertLead(siteId: number, seed: LeadSeed = {}) {
  const rows = await db
    .insert(leads)
    .values({
      siteId,
      attemptId: randomUUID(),
      kind: seed.kind ?? 'chat',
      status: seed.status ?? 'forwarded',
      name: seed.name === undefined ? 'Олена' : seed.name,
      phone: seed.phone === undefined ? '0635818420' : seed.phone,
      message: seed.message ?? 'Є питання',
      pageUrl: seed.pageUrl ?? 'https://example.test/lead',
      gatewayBody: seed.gatewayBody ?? {},
      ...(seed.createdAt ? { createdAt: new Date(seed.createdAt) } : {}),
      ...(seed.sentAt ? { sentAt: new Date(seed.sentAt) } : {}),
    })
    .returning({ id: leads.id })
  const id = firstId(rows)
  if (seed.attribution) {
    await db.execute(sql`update leads set attribution = ${JSON.stringify(seed.attribution)}::jsonb where id = ${id}`)
  }
  return id
}

async function insertProduct(title: string) {
  const section = firstId(
    await db
      .insert(sections)
      .values({ slug: `sec${uid()}`, title: 'Секція' })
      .returning({ id: sections.id })
  )
  const brand = firstId(
    await db
      .insert(brands)
      .values({ title: `Brand ${uid()}` })
      .returning({ id: brands.id })
  )
  return firstId(
    await db
      .insert(products)
      .values({ sku: `P${uid()}`, sectionId: section, title, brandId: brand, descriptionHtml: '' })
      .returning({ id: products.id })
  )
}

type Site = { slug: string; title: string }
type OrderLine = { kind: string; sku: string; title: string; price: number; quantity: number; sale: boolean }
type OrderRow = {
  id: number
  site: Site
  orderNumber: string | null
  createdAt: string
  name: string
  surname: string
  phone: string
  area: string
  city: string
  warehouse: string
  comment: string
  premiumSet: boolean
  fop: boolean
  total: number
  bottle: number
  spray: number
  packing: number
  fopDiscount: number
  status: string
  opencart: string | null
  attribution: Record<string, string>
  source: { label: string; unknown: boolean }
  lines: OrderLine[]
}
type LeadRow = {
  id: number
  site: Site
  kind: string
  createdAt: string
  name: string | null
  phone: string | null
  message: string
  status: string
  attribution: Record<string, string>
  source: { label: string; unknown: boolean }
}
type OrderList = { orders: OrderRow[]; total: number; pageSize: number }
type LeadList = { leads: LeadRow[]; total: number; pageSize: number }

async function ordersOf(token: string, query: string): Promise<OrderList> {
  const res = await get(`/admin/orders?${query}`, token)
  expect(res.status).toBe(200)
  return (await res.json()) as OrderList
}

async function leadsOf(token: string, query: string): Promise<LeadList> {
  const res = await get(`/admin/leads?${query}`, token)
  expect(res.status).toBe(200)
  return (await res.json()) as LeadList
}

// SheetJS gives no w for these date cells, so the shown text is the cell's number format applied to its serial value
type Cell = { t: string; v?: unknown; w?: string; f?: string; shown?: string }
type Sheet = { sheetNames: string[]; headers: string[]; rows: Record<string, Cell | undefined>[] }

async function readXlsx(res: Response): Promise<Sheet> {
  const XLSX = await import('xlsx')
  const bytes = Buffer.from(await res.arrayBuffer())
  const wb = XLSX.read(bytes, { cellDates: true })
  const ws = wb.Sheets[wb.SheetNames[0]!]!
  const plain = XLSX.read(bytes, { cellNF: true }).Sheets[wb.SheetNames[0]!]!
  const range = XLSX.utils.decode_range(ws['!ref'] ?? 'A1:A1')
  const headers: string[] = []
  for (let c = 0; c <= range.e.c; c++) {
    headers.push(String(ws[XLSX.utils.encode_cell({ r: 0, c })]?.v ?? ''))
  }
  const rows: Sheet['rows'] = []
  for (let r = 1; r <= range.e.r; r++) {
    const row: Record<string, Cell | undefined> = {}
    headers.forEach((header, c) => {
      const address = XLSX.utils.encode_cell({ r, c })
      const cell = ws[address] as Cell | undefined
      const raw = plain[address] as { v?: unknown; z?: string } | undefined
      const shown = raw?.z && typeof raw.v === 'number' ? XLSX.SSF.format(raw.z, raw.v) : undefined
      row[header] = cell && { ...cell, shown }
    })
    rows.push(row)
  }
  return { sheetNames: wb.SheetNames, headers, rows }
}

async function exportOf(token: string, kind: 'orders' | 'leads', query: string) {
  const res = await get(`/admin/${kind}/export${query ? `?${query}` : ''}`, token)
  expect(res.status).toBe(200)
  return readXlsx(res)
}

function value(cell: Cell | undefined) {
  return cell?.v ?? ''
}

function numbersOf(list: OrderList) {
  return list.orders.map(o => o.orderNumber)
}

function phonesOf(list: { orders: OrderRow[] } | { leads: LeadRow[] }) {
  return ('orders' in list ? list.orders : list.leads).map(r => r.phone)
}

// AD-1

const FOUR = [
  { title: 'orders list', path: '/admin/orders' },
  { title: 'leads list', path: '/admin/leads' },
  { title: 'orders export', path: '/admin/orders/export' },
  { title: 'leads export', path: '/admin/leads/export' },
]

test.each(FOUR)('AD-1 a manager gets 200 on the $title', async ({ path }) => {
  const mgr = await makeActor()
  const site = await makeSite()

  const res = await get(`${path}?sites=${site.slug}`, mgr.token)

  expect(res.status).toBe(200)
})

test.each(FOUR)('AD-1 the $title without a session is 401 unauthorized', async ({ path }) => {
  const res = await get(path, undefined)

  expect(res.status).toBe(401)
  expect(await res.json()).toEqual({ error: 'unauthorized' })
})

test.each(FOUR)('AU-9 the $title refuses a request with X-Site as 404', async ({ path }) => {
  const own = await makeActor({ isOwner: true })

  const res = await get(path, own.token, { 'X-Site': 'some-site' })

  expect(res.status).toBe(404)
})

// AD-2

test('AD-2 an order row carries every field as stored, the lines as stored in order and no other keys', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite('Альфа')
  const productId = await insertProduct('Нова назва')
  const id = await insertOrder(site.id, {
    orderNumber: 'GW-17',
    surname: 'Іванова',
    name: 'Олена',
    phone: '0635818420',
    area: 'Київська',
    city: 'Київ',
    warehouse: 'Відділення 5',
    comment: 'Після 18',
    premiumSet: true,
    fop: true,
    total: 560,
    status: 'forwarded',
    opencart: 'created',
    pageUrl: 'https://example.test/product/a1',
    createdAt: '2026-09-28T21:30:00Z',
    gatewayBody: { project: 'secret-project', type: 'order' },
  })
  await insertLines(id, [
    { kind: 'product', sku: 'A1', title: 'Парфуми', price: 120, quantity: 2, productId },
    { kind: 'premium_set', sku: 'PREMIUM-SET', title: 'Набір', price: 116, quantity: 1 },
    { kind: 'product', sku: 'B2', title: 'Другий', price: 204, quantity: 1 },
  ])

  const list = await ordersOf(own.token, `sites=${site.slug}`)

  expect(list.orders).toEqual([
    {
      id,
      site: { slug: site.slug, title: 'Альфа' },
      orderNumber: 'GW-17',
      createdAt: '2026-09-28T21:30:00.000Z',
      name: 'Олена',
      surname: 'Іванова',
      phone: '0635818420',
      area: 'Київська',
      city: 'Київ',
      warehouse: 'Відділення 5',
      comment: 'Після 18',
      premiumSet: true,
      fop: true,
      total: 560,
      bottle: 0,
      spray: 0,
      packing: 0,
      fopDiscount: 0,
      status: 'forwarded',
      opencart: 'created',
      attribution: {},
      source: { label: 'Напрямую', unknown: false },
      lines: [
        { kind: 'product', sku: 'A1', title: 'Парфуми', price: 120, quantity: 2, sale: false },
        { kind: 'premium_set', sku: 'PREMIUM-SET', title: 'Набір', price: 116, quantity: 1, sale: false },
        { kind: 'product', sku: 'B2', title: 'Другий', price: 204, quantity: 1, sale: false },
      ],
    },
  ])
  expect(Object.keys(list.orders[0]!).sort()).toEqual([
    'area',
    'attribution',
    'bottle',
    'city',
    'comment',
    'createdAt',
    'fop',
    'fopDiscount',
    'id',
    'lines',
    'name',
    'opencart',
    'orderNumber',
    'packing',
    'phone',
    'premiumSet',
    'site',
    'source',
    'spray',
    'status',
    'surname',
    'total',
    'warehouse',
  ])
})

test('AD-2 an order without a number has orderNumber null and keeps its failed status', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id, { orderNumber: null, status: 'failed' })

  const list = await ordersOf(own.token, `sites=${site.slug}`)

  expect(list.orders).toHaveLength(1)
  expect(list.orders[0]!.orderNumber).toBeNull()
  expect(list.orders[0]!.status).toBe('failed')
})

test('AD-2 a line whose product is gone from the catalog is still in lines', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  const id = await insertOrder(site.id)
  await insertLines(id, [{ sku: 'GONE-1', title: 'Прибраний', price: 80, quantity: 2, productId: null }])

  const list = await ordersOf(own.token, `sites=${site.slug}`)

  expect(list.orders[0]!.lines).toEqual([
    { kind: 'product', sku: 'GONE-1', title: 'Прибраний', price: 80, quantity: 2, sale: false },
  ])
})

test('CT-11 a certificate line comes back with kind certificate, its code, title and price 0', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  const id = await insertOrder(site.id)
  await insertLines(id, [
    { kind: 'product', sku: 'A1', title: 'Парфуми', price: 120, quantity: 1 },
    { kind: 'certificate', sku: 'LOTOS-CERT-600', title: 'Сертифікат харчування 600 грн', price: 0, quantity: 1 },
  ])

  const list = await ordersOf(own.token, `sites=${site.slug}`)

  expect(list.orders[0]!.lines).toEqual([
    { kind: 'product', sku: 'A1', title: 'Парфуми', price: 120, quantity: 1, sale: false },
    {
      kind: 'certificate',
      sku: 'LOTOS-CERT-600',
      title: 'Сертифікат харчування 600 грн',
      price: 0,
      quantity: 1,
      sale: false,
    },
  ])
})

test('AD-2 every line carries a boolean sale as stored, the default false for a line inserted without a value', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  const id = await insertOrder(site.id)
  await insertLines(id, [
    { sku: 'A1', price: 113, sale: true },
    { sku: 'A2', price: 149, sale: false },
    { kind: 'prize', sku: 'WHEEL-PRIZE-5ML', price: 1 },
  ])

  const list = await ordersOf(own.token, `sites=${site.slug}`)

  expect(list.orders[0]!.lines.map(line => [line.sku, line.sale])).toEqual([
    ['A1', true],
    ['A2', false],
    ['WHEEL-PRIZE-5ML', false],
  ])
})

test('AD-2 sale is the stored flag of each order, not derived from the price or from other orders', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  const first = await insertOrder(site.id, { orderNumber: 'SALE-1', createdAt: '2026-09-10T12:00:00Z' })
  const second = await insertOrder(site.id, { orderNumber: 'SALE-2', createdAt: '2026-09-10T11:00:00Z' })
  await insertLines(first, [{ sku: 'A1', price: 113, sale: true }])
  await insertLines(second, [{ sku: 'A1', price: 113, sale: false }])

  const list = await ordersOf(own.token, `sites=${site.slug}`)

  expect(list.orders.map(order => [order.orderNumber, order.lines.map(line => line.sale)])).toEqual([
    ['SALE-1', [true]],
    ['SALE-2', [false]],
  ])
})

// AD-3

test('AD-3 orders come newest first by created_at', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrders(site.id, [
    { orderNumber: 'T10', createdAt: '2026-09-10T10:00:00Z' },
    { orderNumber: 'T12', createdAt: '2026-09-10T12:00:00Z' },
    { orderNumber: 'T11', createdAt: '2026-09-10T11:00:00Z' },
  ])

  const list = await ordersOf(own.token, `sites=${site.slug}`)

  expect(numbersOf(list)).toEqual(['T12', 'T11', 'T10'])
})

test('AD-3 orders with equal created_at come with the larger id first', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrders(site.id, [
    { orderNumber: 'FIRST', createdAt: '2026-09-10T10:00:00Z' },
    { orderNumber: 'SECOND', createdAt: '2026-09-10T10:00:00Z' },
  ])

  const list = await ordersOf(own.token, `sites=${site.slug}`)

  expect(numbersOf(list)).toEqual(['SECOND', 'FIRST'])
})

test('AD-3 51 orders with two lines each split 50, 1 and an empty page, total 51 and pageSize 50', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  const seeds = Array.from({ length: 51 }, (_, i) => ({
    orderNumber: `N${i}`,
    createdAt: new Date(Date.UTC(2026, 8, 10, 0, i)).toISOString(),
  }))
  const ids = await insertOrders(site.id, seeds)
  for (const id of ids) {
    await insertLines(id, [{ sku: 'A1' }, { sku: 'B2' }])
  }

  const first = await ordersOf(own.token, `sites=${site.slug}&page=1`)
  const second = await ordersOf(own.token, `sites=${site.slug}&page=2`)
  const third = await ordersOf(own.token, `sites=${site.slug}&page=3`)

  expect(first.orders).toHaveLength(50)
  expect(first.orders.every(o => o.lines.length === 2)).toBe(true)
  expect(second.orders).toHaveLength(1)
  expect(second.orders[0]!.lines).toHaveLength(2)
  expect(second.orders[0]!.orderNumber).toBe('N0')
  expect(third.orders).toEqual([])
  expect([first.total, second.total, third.total]).toEqual([51, 51, 51])
  expect([first.pageSize, second.pageSize, third.pageSize]).toEqual([50, 50, 50])
})

// AD-4

async function twoSites() {
  const own = await makeActor({ isOwner: true })
  const alpha = await makeSite('Альфа')
  const beta = await makeSite('Бета')
  const phone = uniquePhone()
  await insertOrder(alpha.id, { orderNumber: 'ALPHA', phone })
  await insertOrder(beta.id, { orderNumber: 'BETA', phone })
  return { own, alpha, beta, phone }
}

test('AD-4 sites with one slug keeps only that site', async () => {
  const { own, alpha } = await twoSites()

  const list = await ordersOf(own.token, `sites=${alpha.slug}`)

  expect(numbersOf(list)).toEqual(['ALPHA'])
})

test('AD-4 sites with two slugs keeps both sites', async () => {
  const { own, alpha, beta } = await twoSites()

  const list = await ordersOf(own.token, `sites=${alpha.slug},${beta.slug}`)

  expect(numbersOf(list).sort()).toEqual(['ALPHA', 'BETA'])
})

test('AD-4 an unknown slug next to a known one is ignored', async () => {
  const { own, alpha } = await twoSites()

  const list = await ordersOf(own.token, `sites=${alpha.slug},ghost-${uid()}`)

  expect(numbersOf(list)).toEqual(['ALPHA'])
})

test('AD-4 only an unknown slug is 200 with an empty list and total 0', async () => {
  const { own } = await twoSites()

  const list = await ordersOf(own.token, `sites=ghost-${uid()}`)

  expect(list.orders).toEqual([])
  expect(list.total).toBe(0)
})

test('AD-4 an empty sites value means every site', async () => {
  const { own, phone } = await twoSites()

  const list = await ordersOf(own.token, `sites=&q=${phone}`)

  expect(numbersOf(list).sort()).toEqual(['ALPHA', 'BETA'])
})

// AD-5

const NINE_21_30 = '2026-09-28T21:30:00Z'
const DAY_29 = 'from=2026-09-29&to=2026-09-29'
const KYIV_OR_UNKNOWN = [
  `${DAY_29}&tz=Not/AZone`,
  DAY_29,
  `${DAY_29}&tz=x%27%3B--`,
  `${DAY_29}&tz=${'a'.repeat(65)}`,
  `${DAY_29}&tz=Europe/Kyiv%00`,
]

test.each([
  {
    name: 'a day by the Kyiv calendar takes the order at 00:30',
    created: [NINE_21_30],
    queries: [`${DAY_29}&tz=Europe/Kyiv`],
    expected: [0],
  },
  {
    name: 'the same day by the Warsaw calendar misses it',
    created: [NINE_21_30],
    queries: [`${DAY_29}&tz=Europe/Warsaw`],
    expected: [],
  },
  {
    name: 'the previous day by the Warsaw calendar takes it',
    created: [NINE_21_30],
    queries: ['from=2026-09-28&to=2026-09-28&tz=Europe/Warsaw'],
    expected: [0],
  },
  {
    name: 'an unknown, broken, long, or NUL-ended zone and no zone fall back to Kyiv',
    created: [NINE_21_30],
    queries: KYIV_OR_UNKNOWN,
    expected: [0],
  },
  {
    name: 'the upper bound is the next local midnight on a 25-hour day',
    created: ['2026-10-25T22:30:00Z', '2026-10-25T23:00:00Z'],
    queries: ['to=2026-10-25&tz=Europe/Warsaw'],
    expected: [0],
  },
  {
    name: 'the lower bound is the local midnight of from',
    created: ['2026-10-24T21:59:59Z', '2026-10-24T22:00:00Z'],
    queries: ['from=2026-10-25&tz=Europe/Warsaw'],
    expected: [1],
  },
  {
    name: 'the upper bound on a 23-hour day does not reach the next day',
    created: ['2027-03-28T22:30:00Z'],
    queries: ['to=2027-03-28&tz=Europe/Warsaw'],
    expected: [],
  },
  {
    name: 'from after to is 200 and empty',
    created: ['2026-09-10T10:00:00Z'],
    queries: ['from=2026-09-30&to=2026-09-01'],
    expected: [],
  },
])('AD-5 $name', async ({ created, queries, expected }) => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrders(
    site.id,
    created.map((createdAt, i) => ({ orderNumber: `D${i}`, createdAt }))
  )

  for (const query of queries) {
    const list = await ordersOf(own.token, `sites=${site.slug}&${query}`)

    expect(numbersOf(list).sort()).toEqual(expected.map(i => `D${i}`))
  }
})

test('AD-5 the day is the created_at day, not the sent_at day of a resend', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id, { createdAt: '2026-09-10T10:00:00Z', sentAt: '2026-09-20T10:00:00Z' })

  const list = await ordersOf(own.token, `sites=${site.slug}&from=2026-09-20&to=2026-09-20&tz=Europe/Kyiv`)

  expect(list.orders).toEqual([])
})

// AD-6

test.each([
  { status: 'not_forwarded', expected: ['FAIL', 'NEW'] },
  { status: 'forwarded', expected: ['FWD'] },
])('AD-6 status=$status keeps the orders $expected', async ({ status, expected }) => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrders(site.id, [
    { orderNumber: 'NEW', status: 'new' },
    { orderNumber: 'FWD', status: 'forwarded', opencart: 'created' },
    { orderNumber: 'FAIL', status: 'failed' },
  ])

  const list = await ordersOf(own.token, `sites=${site.slug}&status=${status}`)

  expect(numbersOf(list).sort()).toEqual(expected)
})

// AD-7

async function searchSite() {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrders(site.id, [
    { orderNumber: 'GW-17', phone: '0635818420' },
    { orderNumber: '47998', phone: '0501234567' },
    { orderNumber: null, phone: '0679947998' },
  ])
  return { own, site }
}

test.each([
  { name: 'an exact number', q: 'GW-17', phones: ['0635818420'] },
  { name: 'a number in another case', q: 'gw-17', phones: ['0635818420'] },
  { name: 'a number prefix finds nothing', q: 'GW-1', phones: [] },
  { name: 'digits match a number and a phone', q: '47998', phones: ['0501234567', '0679947998'] },
  { name: 'a masked phone with +38', q: '%2B38%20(063)%20581-84-20', phones: ['0635818420'] },
  { name: 'digits from the middle of a phone', q: '5818', phones: ['0635818420'] },
  { name: 'a blank query is no search', q: '%20%20', phones: ['0501234567', '0635818420', '0679947998'] },
])('AD-7 q: $name', async ({ q, phones }) => {
  const { own, site } = await searchSite()

  const list = await ordersOf(own.token, `sites=${site.slug}&q=${q}`)

  expect(phonesOf(list).sort()).toEqual(phones)
})

// AD-8

test('AD-8 a lead row carries every field as stored and no other keys', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite('Альфа')
  const id = await insertLead(site.id, {
    kind: 'chat',
    name: 'Олена',
    phone: '0635818420',
    message: 'Є питання',
    pageUrl: 'https://example.test/lead',
    status: 'failed',
    createdAt: NINE_21_30,
    gatewayBody: { project: 'secret-project' },
  })

  const list = await leadsOf(own.token, `sites=${site.slug}`)

  expect(list.leads).toEqual([
    {
      id,
      site: { slug: site.slug, title: 'Альфа' },
      kind: 'chat',
      createdAt: '2026-09-28T21:30:00.000Z',
      name: 'Олена',
      phone: '0635818420',
      message: 'Є питання',
      status: 'failed',
      attribution: {},
      source: { label: 'Напрямую', unknown: false },
    },
  ])
  expect(Object.keys(list.leads[0]!).sort()).toEqual([
    'attribution',
    'createdAt',
    'id',
    'kind',
    'message',
    'name',
    'phone',
    'site',
    'source',
    'status',
  ])
})

test('AD-8 a review lead without a phone has phone null and the key is present', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite('Альфа')
  const id = await insertLead(site.id, {
    kind: 'review',
    name: 'Олена',
    phone: null,
    message: 'Дуже гарний аромат',
    createdAt: NINE_21_30,
  })

  const res = await get(`/admin/leads?sites=${site.slug}`, own.token)

  expect(res.status).toBe(200)
  const list = (await res.json()) as LeadList
  expect(list.leads).toEqual([
    {
      id,
      site: { slug: site.slug, title: 'Альфа' },
      kind: 'review',
      createdAt: '2026-09-28T21:30:00.000Z',
      name: 'Олена',
      phone: null,
      message: 'Дуже гарний аромат',
      status: 'forwarded',
      attribution: {},
      source: { label: 'Напрямую', unknown: false },
    },
  ])
})

test('AD-8 a footer lead without a name has name null', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertLead(site.id, { kind: 'footer', name: null })

  const list = await leadsOf(own.token, `sites=${site.slug}`)

  expect(list.leads[0]!.name).toBeNull()
})

test('AD-8 leads come newest first', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  for (const [hour, phone] of [
    ['10', '0500000010'],
    ['12', '0500000012'],
    ['11', '0500000011'],
  ] as const) {
    await insertLead(site.id, { phone, createdAt: `2026-09-10T${hour}:00:00Z` })
  }

  const list = await leadsOf(own.token, `sites=${site.slug}`)

  expect(phonesOf(list)).toEqual(['0500000012', '0500000011', '0500000010'])
})

test('AD-8 the period is cut by the calendar of tz on leads', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  const id = await insertLead(site.id, { createdAt: NINE_21_30 })

  const warsaw = await leadsOf(own.token, `sites=${site.slug}&${DAY_29}&tz=Europe/Warsaw`)
  const kyiv = await leadsOf(own.token, `sites=${site.slug}&${DAY_29}&tz=Europe/Kyiv`)

  expect(warsaw.leads).toEqual([])
  expect(kyiv.leads.map(l => l.id)).toEqual([id])
})

test('AD-8 sites and status filters work together on leads', async () => {
  const own = await makeActor({ isOwner: true })
  const alpha = await makeSite()
  const beta = await makeSite()
  await insertLead(alpha.id, { status: 'forwarded' })
  const wanted = await insertLead(alpha.id, { status: 'failed' })
  await insertLead(beta.id, { status: 'forwarded' })
  await insertLead(beta.id, { status: 'failed' })

  const list = await leadsOf(own.token, `sites=${alpha.slug}&status=not_forwarded`)

  expect(list.leads.map(l => l.id)).toEqual([wanted])
})

test('AD-8 status=forwarded keeps the forwarded leads and drops new and failed ones', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  const wanted = await insertLead(site.id, { status: 'forwarded' })
  await insertLead(site.id, { status: 'new' })
  await insertLead(site.id, { status: 'failed' })

  const list = await leadsOf(own.token, `sites=${site.slug}&status=forwarded`)

  expect(list.leads.map(l => l.id)).toEqual([wanted])
})

test('AD-8 51 leads split 50, 1 and an empty page, total 51 and pageSize 50', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  for (let i = 0; i < 51; i++) {
    await insertLead(site.id, { createdAt: new Date(Date.UTC(2026, 8, 10, 0, i)).toISOString() })
  }

  const first = await leadsOf(own.token, `sites=${site.slug}&page=1`)
  const second = await leadsOf(own.token, `sites=${site.slug}&page=2`)
  const third = await leadsOf(own.token, `sites=${site.slug}&page=3`)

  expect([first.leads.length, second.leads.length, third.leads.length]).toEqual([50, 1, 0])
  expect([first.total, second.total, third.total]).toEqual([51, 51, 51])
  expect([first.pageSize, second.pageSize, third.pageSize]).toEqual([50, 50, 50])
})

// AD-9

test('AD-9 kind keeps only leads of that kind', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertLead(site.id, { kind: 'footer', phone: '0500000001' })
  await insertLead(site.id, { kind: 'chat', phone: '0500000002' })

  const list = await leadsOf(own.token, `sites=${site.slug}&kind=chat`)

  expect(list.leads.map(l => l.kind)).toEqual(['chat'])
})

test.each(['review', 'callback'] as const)('AD-9 kind=%s keeps only leads of that kind', async kind => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertLead(site.id, { kind: 'callback', phone: '0500000003', message: 'm-callback' })
  await insertLead(site.id, { kind: 'review', phone: null, message: 'm-review' })
  await insertLead(site.id, { kind: 'footer', phone: '0500000004', message: 'm-footer' })

  const list = await leadsOf(own.token, `sites=${site.slug}&kind=${kind}`)

  expect(list.leads.map(l => [l.kind, l.message])).toEqual([[kind, `m-${kind}`]])
})

test('AD-9 q on leads searches the phone only', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertLead(site.id, { phone: '0635818420' })
  await insertLead(site.id, { phone: '0501234567' })

  const list = await leadsOf(own.token, `sites=${site.slug}&q=5818`)

  expect(phonesOf(list)).toEqual(['0635818420'])
})

test('AD-9 an order-number style q finds no lead', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertLead(site.id, { phone: '0635818420' })

  const list = await leadsOf(own.token, `sites=${site.slug}&q=GW-17`)

  expect(list.leads).toEqual([])
})

test('AD-9 a blank q on leads is no search', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertLead(site.id, { phone: '0635818420' })
  await insertLead(site.id, { phone: '0501234567' })

  const list = await leadsOf(own.token, `sites=${site.slug}&q=%20%20`)

  expect(phonesOf(list).sort()).toEqual(['0501234567', '0635818420'])
})

test('AD-9 the orders list does not read kind', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id, { orderNumber: 'ANY' })

  const res = await get(`/admin/orders?sites=${site.slug}&kind=nonsense`, own.token)

  expect(res.status).toBe(200)
  expect(numbersOf((await res.json()) as OrderList)).toEqual(['ANY'])
})

// AD-10

test('AD-10 filters are combined with and', async () => {
  const own = await makeActor({ isOwner: true })
  const alpha = await makeSite()
  const beta = await makeSite()
  await insertOrders(alpha.id, [
    { orderNumber: 'MATCH', status: 'failed', createdAt: '2026-09-15T10:00:00Z' },
    { orderNumber: 'WRONG-STATUS', status: 'forwarded', opencart: 'created', createdAt: '2026-09-15T10:00:00Z' },
    { orderNumber: 'WRONG-DAY', status: 'failed', createdAt: '2026-09-20T10:00:00Z' },
  ])
  await insertOrder(beta.id, { orderNumber: 'WRONG-SITE', status: 'failed', createdAt: '2026-09-15T10:00:00Z' })

  const list = await ordersOf(
    own.token,
    `sites=${alpha.slug}&status=not_forwarded&from=2026-09-15&to=2026-09-15&tz=Europe/Kyiv`
  )

  expect(numbersOf(list)).toEqual(['MATCH'])
})

test.each([
  { name: 'page 0', query: 'page=0' },
  { name: 'page x', query: 'page=x' },
  { name: 'page 1.5', query: 'page=1.5' },
  { name: 'a non-existent date', query: 'from=2026-02-30' },
  { name: 'a date in the wrong format', query: 'to=29.09.2026' },
  { name: 'an unknown status', query: 'status=done' },
  { name: 'the old status failed', query: 'status=failed' },
  { name: 'the old status new', query: 'status=new' },
  { name: 'a 101-character q', query: `q=${'a'.repeat(101)}` },
])('AD-10 orders with $name is 400 invalid_request', async ({ query }) => {
  const own = await makeActor({ isOwner: true })

  const res = await get(`/admin/orders?${query}`, own.token)

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
})

test.each([
  { name: 'a 100-character q', query: `q=${'a'.repeat(100)}` },
  { name: 'a 100-character q with blanks around it', query: `q=%20%20${'a'.repeat(100)}%20%20` },
])('AD-10 orders with $name is accepted', async ({ query }) => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()

  const res = await get(`/admin/orders?sites=${site.slug}&${query}`, own.token)

  expect(res.status).toBe(200)
})

test('AD-10 leads with an unknown kind is 400 invalid_request', async () => {
  const own = await makeActor({ isOwner: true })

  const res = await get('/admin/leads?kind=nonsense', own.token)

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
})

test('AD-10 leads with the old status failed is 400 invalid_request', async () => {
  const own = await makeActor({ isOwner: true })

  const res = await get('/admin/leads?status=failed', own.token)

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
})

test('AD-10 empty values of every parameter are the same as no parameter', async () => {
  const own = await makeActor({ isOwner: true })
  const alpha = await makeSite()
  const beta = await makeSite()
  await insertOrder(alpha.id, { orderNumber: 'ALPHA' })
  await insertOrder(beta.id, { orderNumber: 'BETA' })

  const list = await ordersOf(own.token, `sites=${alpha.slug}&page=&from=&to=&status=&q=&tz=`)

  expect(numbersOf(list)).toEqual(['ALPHA'])
})

test('AD-10 the export does not read page', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id)

  const sheet = await exportOf(own.token, 'orders', `sites=${site.slug}&page=abc`)

  expect(sheet.rows).toHaveLength(1)
})

// AD-11

const ATTRIBUTION_HEADERS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'gclid',
  'fbclid',
  'ttclid',
  'referer',
]
const ORDER_HEADERS = [
  'Сайт',
  'Номер заказа',
  'Дата',
  'ФИО',
  'Телефон',
  'Область',
  'Город',
  'Отделение',
  'Комментарий',
  'Набор',
  'Оплата',
  'Сумма, грн',
  'Опенкарт',
  'Состав',
  'Откуда',
  ...ATTRIBUTION_HEADERS,
]
const LEAD_HEADERS = [
  'Сайт',
  'Дата',
  'Тип заявки',
  'Имя',
  'Телефон',
  'Сообщение',
  'Телеграм',
  'Откуда',
  ...ATTRIBUTION_HEADERS,
]

function numbersOfSheet(sheet: Sheet) {
  return sheet.rows.map(row => value(row['Номер заказа']))
}

function phonesOfSheet(sheet: Sheet) {
  return sheet.rows.map(row => value(row['Телефон']))
}

test('AD-11 an export of 51 orders has every one of them on a sheet named Заказы under the header row', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrders(
    site.id,
    Array.from({ length: 51 }, (_, i) => ({ orderNumber: `N${i}` }))
  )

  const sheet = await exportOf(own.token, 'orders', `sites=${site.slug}`)

  expect(sheet.sheetNames).toEqual(['Заказы'])
  expect(sheet.headers).toEqual(ORDER_HEADERS)
  expect(sheet.rows).toHaveLength(51)
})

test('AD-11 the lead export has the header row and a sheet named Заявки', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertLead(site.id)

  const sheet = await exportOf(own.token, 'leads', `sites=${site.slug}`)

  expect(sheet.sheetNames).toEqual(['Заявки'])
  expect(sheet.headers).toEqual(LEAD_HEADERS)
  expect(sheet.rows).toHaveLength(1)
})

test('AD-11 the order export takes the status filter', async () => {
  const own = await makeActor({ isOwner: true })
  const alpha = await makeSite()
  const beta = await makeSite()
  await insertOrders(alpha.id, [
    { orderNumber: null, status: 'failed' },
    { orderNumber: 'FWD', status: 'forwarded', opencart: 'created' },
  ])
  await insertOrder(beta.id, { orderNumber: 'OTHER', status: 'failed' })

  const sheet = await exportOf(own.token, 'orders', `sites=${alpha.slug}&status=not_forwarded`)

  expect(sheet.rows).toHaveLength(1)
  expect(value(sheet.rows[0]!['Опенкарт'])).toBe('Не в опенкарте')
  expect(value(sheet.rows[0]!['Номер заказа'])).toBe('')
})

test('AD-11 the order export takes the period filter by the zone', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrders(site.id, [
    { orderNumber: 'EARLY', createdAt: NINE_21_30 },
    { orderNumber: 'LATE', createdAt: '2026-09-29T10:00:00Z' },
  ])

  const sheet = await exportOf(own.token, 'orders', `sites=${site.slug}&${DAY_29}&tz=Europe/Warsaw`)

  expect(numbersOfSheet(sheet)).toEqual(['LATE'])
})

test('AD-11 the order export takes q', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrders(site.id, [{ phone: '0635818420' }, { phone: '0501234567' }])

  const sheet = await exportOf(own.token, 'orders', `sites=${site.slug}&q=5818`)

  expect(phonesOfSheet(sheet)).toEqual(['+380635818420'])
})

test('AD-11 the order export has the rows in the order of the list', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrders(site.id, [
    { orderNumber: 'T10', createdAt: '2026-09-10T10:00:00Z' },
    { orderNumber: 'T12', createdAt: '2026-09-10T12:00:00Z' },
    { orderNumber: 'T11', createdAt: '2026-09-10T11:00:00Z' },
  ])

  const sheet = await exportOf(own.token, 'orders', `sites=${site.slug}`)

  expect(numbersOfSheet(sheet)).toEqual(['T12', 'T11', 'T10'])
})

test('AD-11 the lead export takes the kind filter', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertLead(site.id, { kind: 'footer' })
  await insertLead(site.id, { kind: 'chat' })

  const sheet = await exportOf(own.token, 'leads', `sites=${site.slug}&kind=chat`)

  expect(sheet.rows.map(row => value(row['Тип заявки']))).toEqual(['Чат'])
})

test('AD-11 the lead export drops a lead by each of kind, status, period and q', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  const base = { kind: 'chat', status: 'failed', phone: '0635818420', createdAt: NINE_21_30 } as const
  await insertLead(site.id, { ...base, message: 'A' })
  await insertLead(site.id, { ...base, status: 'forwarded', message: 'B' })
  await insertLead(site.id, { ...base, createdAt: '2026-08-01T10:00:00Z', message: 'C' })
  await insertLead(site.id, { ...base, phone: '0501234567', message: 'D' })
  await insertLead(site.id, { ...base, kind: 'footer', message: 'E' })

  const sheet = await exportOf(
    own.token,
    'leads',
    `sites=${site.slug}&status=not_forwarded&${DAY_29}&tz=Europe/Kyiv&q=5818&kind=chat`
  )

  expect(sheet.rows.map(row => value(row['Сообщение']))).toEqual(['A'])
})

// AD-12

test('AD-12 the response headers and the file name of a one-site export with a period', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id)

  const res = await get(`/admin/orders/export?sites=${site.slug}&from=2026-09-01&to=2026-09-30`, own.token)

  expect(res.status).toBe(200)
  expect(res.headers.get('Content-Type')).toBe(XLSX_TYPE)
  expect(res.headers.get('Content-Disposition')).toBe(
    `attachment; filename="orders_${site.slug}_2026-09-01_2026-09-30.xlsx"`
  )
  expect(res.headers.get('Cache-Control')).toBe('no-store')
})

test('AD-12 an export without sites is named with all', async () => {
  const own = await makeActor({ isOwner: true })

  const res = await get('/admin/orders/export', own.token)

  expect(res.status).toBe(200)
  expect(res.headers.get('Content-Disposition')).toBe('attachment; filename="orders_all_all.xlsx"')
})

test('AD-12 two sites are named with selected', async () => {
  const own = await makeActor({ isOwner: true })
  const alpha = await makeSite()
  const beta = await makeSite()

  const res = await get(`/admin/orders/export?sites=${alpha.slug},${beta.slug}`, own.token)

  expect(res.status).toBe(200)
  expect(res.headers.get('Content-Disposition')).toBe('attachment; filename="orders_selected_all.xlsx"')
})

test('AD-12 a repeated slug counts as one site in the file name', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()

  const res = await get(`/admin/orders/export?sites=${site.slug},${site.slug}`, own.token)

  expect(res.status).toBe(200)
  expect(res.headers.get('Content-Disposition')).toBe(`attachment; filename="orders_${site.slug}_all.xlsx"`)
})

test('AD-12 the lead export is named leads with the from-only period', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()

  const res = await get(`/admin/leads/export?sites=${site.slug}&from=2026-09-01`, own.token)

  expect(res.status).toBe(200)
  expect(res.headers.get('Content-Disposition')).toBe(`attachment; filename="leads_${site.slug}_from-2026-09-01.xlsx"`)
})

test.each([
  { name: 'a known and an unknown slug', sites: (slug: string) => `${slug},ghost-x` },
  { name: 'only an unknown slug', sites: () => 'ghost-x' },
  {
    name: 'a slug with a quote and a line break',
    sites: (slug: string) => `${slug.slice(0, 2)}%22${slug.slice(2)}%0D%0A`,
  },
])('AD-12 an export with $name in sites is 400 invalid_request', async ({ sites: sitesParam }) => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()

  const res = await get(`/admin/orders/export?sites=${sitesParam(site.slug)}`, own.token)

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
})

// AD-13

test('AD-13 an order row has the site title, the number, the name, the address, the comment and the labels', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite('Альфа')
  await insertOrder(site.id, {
    orderNumber: 'GW-17',
    surname: 'Іванова',
    name: 'Олена',
    area: 'Київська',
    city: 'Київ',
    warehouse: 'Відділення 5',
    comment: 'Після 18',
    premiumSet: true,
    fop: true,
    status: 'forwarded',
    opencart: 'created',
  })

  const [row] = (await exportOf(own.token, 'orders', `sites=${site.slug}`)).rows

  expect(value(row!['Сайт'])).toBe('Альфа')
  expect(value(row!['Номер заказа'])).toBe('GW-17')
  expect(value(row!['ФИО'])).toBe('Іванова Олена')
  expect(value(row!['Область'])).toBe('Київська')
  expect(value(row!['Город'])).toBe('Київ')
  expect(value(row!['Отделение'])).toBe('Відділення 5')
  expect(value(row!['Комментарий'])).toBe('Після 18')
  expect(value(row!['Набор'])).toBe('Да')
  expect(value(row!['Оплата'])).toBe('ФОП')
  expect(value(row!['Опенкарт'])).toBe('В опенкарте')
})

test('AD-13 an order without a number, set and FOP in status new has the negative labels', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id, { orderNumber: null, premiumSet: false, fop: false, status: 'new' })

  const [row] = (await exportOf(own.token, 'orders', `sites=${site.slug}`)).rows

  expect(value(row!['Номер заказа'])).toBe('')
  expect(value(row!['Набор'])).toBe('Нет')
  expect(value(row!['Оплата'])).toBe('Не ФОП')
  expect(value(row!['Опенкарт'])).toBe('Не в опенкарте')
})

test('AD-13 an order in status failed is Не в опенкарте', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id, { status: 'failed' })

  const [row] = (await exportOf(own.token, 'orders', `sites=${site.slug}`)).rows

  expect(value(row!['Опенкарт'])).toBe('Не в опенкарте')
})

test('AD-13 an empty surname leaves the name without a leading space', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id, { surname: '', name: 'Олена' })

  const [row] = (await exportOf(own.token, 'orders', `sites=${site.slug}`)).rows

  expect(value(row!['ФИО'])).toBe('Олена')
})

test('AD-13 lead rows have the type and Telegram labels and an empty name for the footer lead', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite('Альфа')
  await insertLead(site.id, { kind: 'footer', name: null, message: 'm-footer', status: 'new' })
  await insertLead(site.id, { kind: 'chat', message: 'm-chat', status: 'failed' })
  await insertLead(site.id, { kind: 'director', message: 'm-director', status: 'forwarded' })
  await insertLead(site.id, { kind: 'replace', message: 'm-replace' })
  await insertLead(site.id, { kind: 'callback', message: 'm-callback', status: 'failed' })
  await insertLead(site.id, { kind: 'review', phone: null, message: 'm-review', status: 'new' })

  const sheet = await exportOf(own.token, 'leads', `sites=${site.slug}`)

  const byMessage = new Map(sheet.rows.map(row => [value(row['Сообщение']), row]))
  expect(byMessage.get('m-footer')!['Тип заявки']!.v).toBe('Вопрос внизу сайта')
  expect(byMessage.get('m-chat')!['Тип заявки']!.v).toBe('Чат')
  expect(byMessage.get('m-director')!['Тип заявки']!.v).toBe('Сообщение директору')
  expect(byMessage.get('m-replace')!['Тип заявки']!.v).toBe('Замена аромата')
  expect(byMessage.get('m-callback')!['Тип заявки']!.v).toBe('Обратная связь')
  expect(byMessage.get('m-review')!['Тип заявки']!.v).toBe('Отзыв')
  expect(value(byMessage.get('m-review')!['Телефон'])).toBe('')
  expect(value(byMessage.get('m-callback')!['Телефон'])).toBe('+380635818420')
  expect(value(byMessage.get('m-review')!['Телеграм'])).toBe('Не в Telegram')
  expect(value(byMessage.get('m-footer')!['Имя'])).toBe('')
  expect(value(byMessage.get('m-footer')!['Сайт'])).toBe('Альфа')
  expect(value(byMessage.get('m-footer')!['Телеграм'])).toBe('Не в Telegram')
  expect(value(byMessage.get('m-chat')!['Телеграм'])).toBe('Не в Telegram')
  expect(value(byMessage.get('m-director')!['Телеграм'])).toBe('В Telegram')
})

test('AD-13 the lead export has no page column and no page address in any cell', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertLead(site.id, { pageUrl: 'https://shop.example/?utm_source=meta' })

  const sheet = await exportOf(own.token, 'leads', `sites=${site.slug}`)

  expect(sheet.headers).not.toContain('Страница')
  expect(sheet.headers).not.toContain('Вид')
  const cells = sheet.rows.flatMap(row => Object.values(row).map(cell => String(cell?.v ?? '')))
  expect(cells.some(text => text.includes('https://shop.example'))).toBe(false)
})

// AD-14

test('AD-14 the phone is a text cell with +38 and the ten digits', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id, { phone: '0635818420' })

  const [row] = (await exportOf(own.token, 'orders', `sites=${site.slug}`)).rows

  expect(row!['Телефон']).toMatchObject({ t: 's', v: '+380635818420' })
})

test('AD-14 the total is a numeric cell', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id, { total: 560 })

  const [row] = (await exportOf(own.token, 'orders', `sites=${site.slug}`)).rows

  expect(row!['Сумма, грн']).toMatchObject({ t: 'n', v: 560 })
})

test.each([
  { name: 'Kyiv', query: 'tz=Europe/Kyiv', shown: '29.09.2026 00:30' },
  { name: 'Warsaw', query: 'tz=Europe/Warsaw', shown: '28.09.2026 23:30' },
  { name: 'no zone', query: '', shown: '29.09.2026 00:30' },
])('AD-14 the order date is a date cell shown by the calendar of $name', async ({ query, shown }) => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id, { createdAt: NINE_21_30 })

  const [row] = (await exportOf(own.token, 'orders', `sites=${site.slug}&${query}`)).rows

  expect(row!['Дата']).toMatchObject({ t: 'd', shown })
})

test('AD-14 a winter date in the default zone is shown with +2, not +3', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id, { createdAt: '2026-01-15T10:05:00Z' })

  const [row] = (await exportOf(own.token, 'orders', `sites=${site.slug}`)).rows

  expect(row!['Дата']).toMatchObject({ t: 'd', shown: '15.01.2026 12:05' })
})

test('AD-14 buyer text that looks like a formula stays a text cell without a formula', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id, {
    surname: '=1+1',
    name: '@x',
    comment: '=HYPERLINK("http://x","y")',
    warehouse: '-5',
  })

  const [row] = (await exportOf(own.token, 'orders', `sites=${site.slug}`)).rows

  expect(row!['ФИО']).toMatchObject({ t: 's', v: '=1+1 @x' })
  expect(row!['Комментарий']).toMatchObject({ t: 's', v: '=HYPERLINK("http://x","y")' })
  expect(row!['Отделение']).toMatchObject({ t: 's', v: '-5' })
  for (const header of ['ФИО', 'Комментарий', 'Отделение']) {
    expect(row![header]!.f).toBeUndefined()
  }
})

test('AD-14 a lead message and name that start with a sign stay text, the phone is text with +38', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertLead(site.id, { message: '+380 звоните', name: '-x', phone: '0635818420' })

  const [row] = (await exportOf(own.token, 'leads', `sites=${site.slug}`)).rows

  expect(row!['Сообщение']).toMatchObject({ t: 's', v: '+380 звоните' })
  expect(row!['Имя']).toMatchObject({ t: 's', v: '-x' })
  expect(row!['Телефон']).toMatchObject({ t: 's', v: '+380635818420' })
  expect(row!['Сообщение']!.f).toBeUndefined()
  expect(row!['Имя']!.f).toBeUndefined()
})

test('AD-14 the lead date is a date cell shown by the zone of tz', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertLead(site.id, { createdAt: NINE_21_30 })

  const [row] = (await exportOf(own.token, 'leads', `sites=${site.slug}&tz=Europe/Warsaw`)).rows

  expect(row!['Дата']).toMatchObject({ t: 'd', shown: '28.09.2026 23:30' })
})

// AD-15

test('AD-15 an order of three lines is one row with the lines in one cell and the phone and total once', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  const id = await insertOrder(site.id, { phone: '0635818420', total: 357 })
  await insertLines(id, [
    { kind: 'product', sku: 'A1', title: 'Парфуми', price: 120, quantity: 2 },
    { kind: 'premium_set', sku: 'PREMIUM-SET', title: 'Набір', price: 116, quantity: 1 },
    { kind: 'prize', sku: 'WHEEL-PRIZE-5ML', title: 'Флакон 5 мл (приз з гри)', price: 1, quantity: 1 },
  ])

  const sheet = await exportOf(own.token, 'orders', `sites=${site.slug}`)

  expect(sheet.rows).toHaveLength(1)
  expect(value(sheet.rows[0]!['Состав'])).toBe(
    [
      'A1 - Парфуми × 2 = 240 грн',
      'PREMIUM-SET - Набір × 1 = 116 грн',
      'WHEEL-PRIZE-5ML - Флакон 5 мл (приз з гри) × 1 = 1 грн',
    ].join('\n')
  )
  expect(value(sheet.rows[0]!['Сумма, грн'])).toBe(357)
})

test('AD-15 a line counted by the sale price adds no word about the sale to the Состав cell or to any other cell', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  const id = await insertOrder(site.id)
  await insertLines(id, [{ sku: 'A1', title: 'Парфуми', price: 113, quantity: 1, sale: true }])

  const sheet = await exportOf(own.token, 'orders', `sites=${site.slug}`)

  expect(sheet.rows).toHaveLength(1)
  expect(value(sheet.rows[0]!['Состав'])).toBe('A1 - Парфуми × 1 = 113 грн')
  const cellTexts = Object.values(sheet.rows[0]!).map(cell => String(cell?.v ?? ''))
  expect(cellTexts.filter(text => text.includes('акци'))).toEqual([])
  expect(sheet.headers.filter(header => header.includes('акци') || header.includes('sale'))).toEqual([])
})

// AD-16

test('AD-16 the autumn hour that repeats shows the same time twice, rows stay in the real order', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrders(site.id, [
    { orderNumber: 'EARLIER', createdAt: '2026-10-25T00:30:00Z' },
    { orderNumber: 'LATER', createdAt: '2026-10-25T01:30:00Z' },
  ])

  const sheet = await exportOf(own.token, 'orders', `sites=${site.slug}&tz=Europe/Warsaw`)

  expect(numbersOfSheet(sheet)).toEqual(['LATER', 'EARLIER'])
  expect(sheet.rows.map(row => row['Дата']!.shown)).toEqual(['25.10.2026 02:30', '25.10.2026 02:30'])
})

test('AD-16 a time that does not exist in spring is shown as the real local time', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id, { createdAt: '2027-03-28T01:30:00Z' })

  const [row] = (await exportOf(own.token, 'orders', `sites=${site.slug}&tz=Europe/Warsaw`)).rows

  expect(row!['Дата']).toMatchObject({ t: 'd', shown: '28.03.2027 03:30' })
})

// AD-17

async function limitedApp(limit = '3') {
  vi.stubEnv('EXPORT_MAX_ROWS', limit)
  vi.resetModules()
  const { app: limited } = await import('../src/app.ts')
  return limited
}

async function journalOf(login: string) {
  return db.select().from(adminJournal).where(eq(adminJournal.login, login)).orderBy(adminJournal.id)
}

test('AD-17 exactly EXPORT_MAX_ROWS rows is 200 with every row', async () => {
  const limited = await limitedApp()
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrders(site.id, [{}, {}, {}])

  const res = await get(`/admin/orders/export?sites=${site.slug}`, own.token, {}, limited)

  expect(res.status).toBe(200)
  expect((await readXlsx(res)).rows).toHaveLength(3)
})

test('AD-17 one row over the limit is 413 with the limit and the total and no journal entry', async () => {
  const limited = await limitedApp()
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrders(site.id, [{}, {}, {}, {}])

  const res = await get(`/admin/orders/export?sites=${site.slug}`, own.token, {}, limited)

  expect(res.status).toBe(413)
  expect(await res.json()).toEqual({ error: 'too_many_rows', limit: 3, total: 4 })
  expect(await journalOf(own.login)).toEqual([])
})

test('AD-17 the limit counts the rows under the filters, not all rows of the site', async () => {
  const limited = await limitedApp()
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrders(site.id, [
    { status: 'failed' },
    { status: 'new' },
    { status: 'forwarded', opencart: 'created' },
    { status: 'forwarded', opencart: 'created' },
  ])

  const res = await get(`/admin/orders/export?sites=${site.slug}&status=not_forwarded`, own.token, {}, limited)

  expect(res.status).toBe(200)
  expect((await readXlsx(res)).rows).toHaveLength(2)
})

// AD-18

test('AD-18 an owner export writes one journal entry for one site with the filters and the row count', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrders(site.id, [
    { status: 'failed', createdAt: '2026-09-10T10:00:00Z' },
    { status: 'forwarded', opencart: 'created', createdAt: '2026-09-11T10:00:00Z' },
  ])

  const sheet = await exportOf(
    own.token,
    'orders',
    `sites=${site.slug}&from=2026-09-01&to=2026-09-30&status=not_forwarded`
  )

  expect(sheet.rows).toHaveLength(1)
  const entries = await journalOf(own.login)
  expect(entries).toHaveLength(1)
  expect(entries[0]).toMatchObject({
    action: `Выгрузил заказы в Excel (${site.slug}; 2026-09-01..2026-09-30; не в опенкарте; строк: 1)`,
    scope: 'site',
    siteId: site.id,
    products: [],
  })
})

test('AD-18 a manager export of two sites is written with scope none and the sites in the text', async () => {
  const nina = await makeActor()
  const alpha = await makeSite()
  const beta = await makeSite()
  await insertOrder(alpha.id)
  await insertOrder(beta.id)

  await exportOf(nina.token, 'orders', `sites=${alpha.slug},${beta.slug}`)

  const entries = await journalOf(nina.login)
  expect(entries).toHaveLength(1)
  expect(entries[0]!.scope).toBe('none')
  expect(entries[0]!.siteId).toBeNull()
  expect(entries[0]!.action.startsWith(`Выгрузил заказы в Excel (${alpha.slug}, ${beta.slug}; весь период`)).toBe(true)
})

test('AD-18 a repeated slug is one site in the text and the scope is that site', async () => {
  const nina = await makeActor()
  const site = await makeSite()
  await insertOrder(site.id)

  await exportOf(nina.token, 'orders', `sites=${site.slug},${site.slug}`)

  const entries = await journalOf(nina.login)
  expect(entries).toHaveLength(1)
  expect(entries[0]!.scope).toBe('site')
  expect(entries[0]!.siteId).toBe(site.id)
  expect(entries[0]!.action.startsWith(`Выгрузил заказы в Excel (${site.slug}; весь период`)).toBe(true)
})

test('AD-18 a lead export without sites and with a search says there was a search and not what it was', async () => {
  const nina = await makeActor()
  const site = await makeSite()
  await insertLead(site.id, { phone: `0${randomInt(1000, 9999)}98420` })

  const sheet = await exportOf(nina.token, 'leads', 'q=8420')

  const entries = await journalOf(nina.login)
  expect(sheet.rows.length).toBeGreaterThanOrEqual(1)
  expect(entries).toHaveLength(1)
  expect(entries[0]!.action).toBe(
    `Выгрузил заявки в Excel (все сайты; весь период; есть поиск; строк: ${sheet.rows.length})`
  )
  expect(entries[0]!.scope).toBe('none')
  expect(entries[0]!.siteId).toBeNull()
})

test('AD-18 if the journal entry cannot be written the response is 500 without a file', async () => {
  const nina = await makeActor()
  const site = await makeSite()
  await insertOrder(site.id)
  const name = `jfail_${uid()}`
  await db.execute(
    sql.raw(
      `create function ${name}() returns trigger language plpgsql as $$ begin if new.login = '${nina.login}' then raise exception 'journal is down'; end if; return new; end $$`
    )
  )
  await db.execute(
    sql.raw(`create trigger ${name} before insert on admin_journal for each row execute function ${name}()`)
  )
  cleanups.push(async () => {
    await db.execute(sql.raw(`drop trigger if exists ${name} on admin_journal`))
    await db.execute(sql.raw(`drop function if exists ${name}()`))
  })

  const res = await get(`/admin/orders/export?sites=${site.slug}`, nina.token)

  expect(res.status).toBe(500)
  expect(res.headers.get('Content-Type')).not.toBe(XLSX_TYPE)
  expect(await journalOf(nina.login)).toEqual([])
})

test('AD-18 the two lists write nothing to the journal', async () => {
  const nina = await makeActor()
  const site = await makeSite()
  await insertOrder(site.id)
  await insertLead(site.id)

  await ordersOf(nina.token, `sites=${site.slug}`)
  await leadsOf(nina.token, `sites=${site.slug}`)

  expect(await journalOf(nina.login)).toEqual([])
})

test.each([
  { name: 'an unknown site', query: () => 'sites=ghost-x' },
  { name: 'an impossible date', query: (slug: string) => `sites=${slug}&from=2026-02-30` },
])('AD-18 an export with $name is 400 and writes nothing to the journal', async ({ query }) => {
  const nina = await makeActor()
  const site = await makeSite()

  const res = await get(`/admin/orders/export?${query(site.slug)}`, nina.token)

  expect(res.status).toBe(400)
  expect(await journalOf(nina.login)).toEqual([])
})

// AD-19

test('AD-19 lists and exports change no row and send nothing to the gateway', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const threeMinutesAgo = new Date(Date.now() - 3 * 60 * 1000).toISOString()
  const orderBody = { project: site.slug, type: 'order' }
  const leadBody = { project: site.slug, type: 'lead' }
  await fetch(`${GATEWAY_CONTROL_BASE}/${site.slug}`, { method: 'PUT', body: JSON.stringify({ mode: 'ok' }) })
  const orderId = await insertOrder(site.id, {
    status: 'failed',
    createdAt: hourAgo,
    sentAt: threeMinutesAgo,
    gatewayBody: orderBody,
  })
  const leadId = await insertLead(site.id, {
    status: 'failed',
    createdAt: hourAgo,
    sentAt: threeMinutesAgo,
    gatewayBody: leadBody,
  })
  const query = `sites=${site.slug}`

  await ordersOf(own.token, query)
  await leadsOf(own.token, query)
  await exportOf(own.token, 'orders', query)
  await exportOf(own.token, 'leads', query)
  await new Promise(resolve => setTimeout(resolve, 300))

  const [order] = await db.select().from(orders).where(eq(orders.id, orderId))
  const [lead] = await db.select().from(leads).where(eq(leads.id, leadId))
  expect(order).toMatchObject({ status: 'failed', gatewayBody: orderBody })
  expect(order!.sentAt.toISOString()).toBe(threeMinutesAgo)
  expect(lead).toMatchObject({ status: 'failed', gatewayBody: leadBody })
  expect(lead!.sentAt.toISOString()).toBe(threeMinutesAgo)
  const received = await (await fetch(`${GATEWAY_CONTROL_BASE}/${site.slug}`)).json()
  expect(received).toEqual([])
})

// AD-20

function captureConsole() {
  const lines: string[] = []
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      lines.push(args.map(arg => inspect(arg, { depth: 5 })).join(' '))
    })
  }
  return lines
}

test('AD-20 an order list and export with q carry no-store and keep the phone and the name out of the console', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id, { phone: '0635818420', name: 'Олена' })
  const lines = captureConsole()

  const list = await get(`/admin/orders?sites=${site.slug}&q=0635818420`, own.token)
  const file = await get(`/admin/orders/export?sites=${site.slug}&q=0635818420`, own.token)

  expect(list.headers.get('Cache-Control')).toBe('no-store')
  expect(file.headers.get('Cache-Control')).toBe('no-store')
  expect(lines.join('\n')).not.toContain('0635818420')
  expect(lines.join('\n')).not.toContain('Олена')
})

test('AD-20 a lead list and export with q carry no-store and keep the phone and the name out of the console', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertLead(site.id, { phone: '0635818420', name: 'Олена' })
  const lines = captureConsole()

  const list = await get(`/admin/leads?sites=${site.slug}&q=0635818420`, own.token)
  const file = await get(`/admin/leads/export?sites=${site.slug}&q=0635818420`, own.token)

  expect(list.headers.get('Cache-Control')).toBe('no-store')
  expect(file.headers.get('Cache-Control')).toBe('no-store')
  expect(lines.join('\n')).not.toContain('0635818420')
  expect(lines.join('\n')).not.toContain('Олена')
})

test.each(FOUR)('AD-20 the $title without a session carries no-store', async ({ path }) => {
  const res = await get(path, undefined)

  expect(res.status).toBe(401)
  expect(res.headers.get('Cache-Control')).toBe('no-store')
})

test('AD-20 the 400 of a list and of an export carry no-store and no personal data', async () => {
  const own = await makeActor({ isOwner: true })

  const list = await get('/admin/orders?page=0&q=0635818420', own.token)
  const file = await get('/admin/orders/export?from=x&q=0635818420', own.token)

  for (const res of [list, file]) {
    expect(res.status).toBe(400)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(await res.text()).not.toContain('0635818420')
  }
})

test('AD-20 the 413 carries no-store and no phone or name in the body or the console', async () => {
  const limited = await limitedApp()
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrders(
    site.id,
    Array.from({ length: 4 }, () => ({ phone: '0635818420', name: 'Олена' }))
  )
  const lines = captureConsole()

  const res = await get(`/admin/orders/export?sites=${site.slug}`, own.token, {}, limited)

  expect(res.status).toBe(413)
  expect(res.headers.get('Cache-Control')).toBe('no-store')
  const text = await res.text()
  expect(text).not.toContain('0635818420')
  expect(text).not.toContain('Олена')
  expect(lines.join('\n')).not.toContain('0635818420')
  expect(lines.join('\n')).not.toContain('Олена')
})

// AD-23

type MarkCase = {
  name: string
  attribution: Record<string, string>
  pageUrl: string
  source: { label: string; unknown: boolean }
}

test.each<MarkCase>([
  {
    name: 'utm_source meta is an advertising source of Meta',
    attribution: { utm_source: 'meta', utm_campaign: 'spring' },
    pageUrl: 'https://shop.example/catalog',
    source: { label: 'Реклама Meta', unknown: false },
  },
  {
    name: 'an unfamiliar utm_source is marked unknown',
    attribution: { utm_source: 'snapchat' },
    pageUrl: 'https://shop.example/catalog',
    source: { label: 'Реклама: snapchat', unknown: true },
  },
  {
    name: 'a referer of a known site is that site',
    attribution: { referer: 'https://m.facebook.com/' },
    pageUrl: 'https://shop.example/catalog',
    source: { label: 'facebook.com', unknown: false },
  },
])('AD-23 an order with $name', async ({ attribution, pageUrl, source }) => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id, { attribution, pageUrl })

  const list = await ordersOf(own.token, `sites=${site.slug}`)

  expect(list.orders).toHaveLength(1)
  expect(list.orders[0]!.attribution).toEqual(attribution)
  expect(list.orders[0]!.source).toEqual(source)
  expect(list.orders[0]).not.toHaveProperty('pageUrl')
})

test.each<MarkCase>([
  {
    name: 'ttclid is an advertising source of TikTok',
    attribution: { ttclid: 'x' },
    pageUrl: 'https://shop.example/catalog',
    source: { label: 'Реклама TikTok', unknown: false },
  },
  {
    name: 'no labels and the page address with utm_source is read from the address',
    attribution: {},
    pageUrl: 'https://shop.example/?utm_source=meta&utm_campaign=x',
    source: { label: 'Реклама Meta', unknown: false },
  },
  {
    name: 'labels without a source are direct even though the page address has utm_source',
    attribution: { utm_campaign: 'x' },
    pageUrl: 'https://shop.example/?utm_source=meta',
    source: { label: 'Напрямую', unknown: false },
  },
])('AD-23 a lead with $name', async ({ attribution, pageUrl, source }) => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertLead(site.id, { attribution, pageUrl })

  const list = await leadsOf(own.token, `sites=${site.slug}`)

  expect(list.leads).toHaveLength(1)
  expect(list.leads[0]!.attribution).toEqual(attribution)
  expect(list.leads[0]!.source).toEqual(source)
  expect(list.leads[0]).not.toHaveProperty('pageUrl')
})

// AD-24

const NO_MARKS = Object.freeze(Object.fromEntries(ATTRIBUTION_HEADERS.map(key => [key, ''])) as Record<string, string>)

function marksOf(row: Record<string, Cell | undefined>) {
  return Object.fromEntries(ATTRIBUTION_HEADERS.map(key => [key, value(row[key])]))
}

test('AD-24 an order with every mark has the source label and the raw value of each key column', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id, {
    attribution: {
      utm_source: 'Meta',
      utm_medium: 'cpc',
      utm_campaign: 'spring',
      utm_content: 'c1',
      utm_term: 't1',
      fbclid: 'f1',
      referer: 'https://m.facebook.com/',
    },
  })

  const [row] = (await exportOf(own.token, 'orders', `sites=${site.slug}`)).rows

  expect(value(row!['Откуда'])).toBe('Реклама Meta')
  expect(marksOf(row!)).toEqual({
    utm_source: 'Meta',
    utm_medium: 'cpc',
    utm_campaign: 'spring',
    utm_content: 'c1',
    utm_term: 't1',
    gclid: '',
    fbclid: 'f1',
    ttclid: '',
    referer: 'https://m.facebook.com/',
  })
})

test('AD-24 a lead with an unfamiliar source has the label with the name and only that mark', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertLead(site.id, { attribution: { utm_source: 'snapchat' } })

  const [row] = (await exportOf(own.token, 'leads', `sites=${site.slug}`)).rows

  expect(value(row!['Откуда'])).toBe('Реклама: snapchat')
  expect(marksOf(row!)).toEqual({ ...NO_MARKS, utm_source: 'snapchat' })
})

test('AD-24 an order without marks is Напрямую with nine empty mark columns', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id, { attribution: {} })

  const [row] = (await exportOf(own.token, 'orders', `sites=${site.slug}`)).rows

  expect(value(row!['Откуда'])).toBe('Напрямую')
  expect(marksOf(row!)).toEqual(NO_MARKS)
})

test('AD-24 a lead whose source comes from the page address leaves the mark columns empty', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertLead(site.id, { attribution: {}, pageUrl: 'https://shop.example/?utm_source=tiktok' })

  const [row] = (await exportOf(own.token, 'leads', `sites=${site.slug}`)).rows

  expect(value(row!['Откуда'])).toBe('Реклама TikTok')
  expect(marksOf(row!)).toEqual(NO_MARKS)
})

test('AD-24 a mark that starts with = or @ stays a text cell without a formula', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  await insertOrder(site.id, { attribution: { utm_campaign: '=HYPERLINK("http://x","y")', utm_content: '@x' } })

  const [row] = (await exportOf(own.token, 'orders', `sites=${site.slug}`)).rows

  expect(row!['utm_campaign']).toMatchObject({ t: 's', v: '=HYPERLINK("http://x","y")' })
  expect(row!['utm_content']).toMatchObject({ t: 's', v: '@x' })
  expect(row!['utm_campaign']!.f).toBeUndefined()
  expect(row!['utm_content']!.f).toBeUndefined()
})

// AD-25

const AD25_LINES: readonly LineSeed[] = Object.freeze([
  { kind: 'product', sku: 'A1', title: 'Парфуми', price: 120, quantity: 2 },
  { kind: 'premium_set', sku: 'PREMIUM-SET', title: 'Набір', price: 116, quantity: 1 },
  { kind: 'product', sku: 'B2', title: 'Другий', price: 204, quantity: 1 },
])

function feesOf(row: OrderRow) {
  return {
    bottle: row.bottle,
    spray: row.spray,
    packing: row.packing,
    fopDiscount: row.fopDiscount,
    total: row.total,
  }
}

test.each([
  {
    name: 'fees that add up with the lines to the total',
    seed: { bottle: 36, spray: 39, packing: 25, fopDiscount: 17, total: 643 },
  },
  {
    name: 'a stored total that does not add up is not corrected',
    seed: { bottle: 36, spray: 39, packing: 25, fopDiscount: 17, total: 999 },
  },
  {
    name: 'zero fees stay zero, not null or missing',
    seed: { bottle: 0, spray: 0, packing: 0, fopDiscount: 0, total: 560 },
  },
])('AD-25 an order with $name is returned as stored', async ({ seed }) => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  const id = await insertOrder(site.id, seed)
  await insertLines(id, [...AD25_LINES])

  const list = await ordersOf(own.token, `sites=${site.slug}`)

  expect(feesOf(list.orders[0]!)).toEqual(seed)
})

test('AD-25 an order placed through POST /orders with a set and FOP has lines plus fees minus the discount equal to the total', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  const sectionSlug = `sec${uid()}`
  const sectionId = firstId(
    await db.insert(sections).values({ slug: sectionSlug, title: 'Секція' }).returning({ id: sections.id })
  )
  const brandId = firstId(
    await db
      .insert(brands)
      .values({ title: `Brand ${uid()}` })
      .returning({ id: brands.id })
  )
  const sku = `AD25-${uid()}`
  const productId = firstId(
    await db
      .insert(products)
      .values({ sku, sectionId, title: 'Парфуми', brandId, descriptionHtml: '<p>x</p>' })
      .returning({ id: products.id })
  )
  await db.insert(siteProducts).values({ siteId: site.id, productId, price: 173 })
  await db.insert(images).values({ productId, path: `${sku}.jpg`, width: 10, height: 10 })
  await seedSiteSettings(site.id, { 'cart.setPrice': 135 })
  const place = (expectedTotal: number) =>
    app.request('/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Site': site.slug,
        'X-Site-Sections': sectionSlug,
        'X-Gateway-Project': `ad25-${site.slug}`,
        'X-Client-IP': uniqueIp(),
      },
      body: JSON.stringify({
        attemptId: randomUUID(),
        customer: { name: 'Олена', surname: 'Коваль', phone: '+38 (063) 581-84-20' },
        delivery: { area: 'Київська', city: 'Київ', warehouse: 'Відділення №1', comment: '' },
        lines: [{ sku, quantity: 2 }],
        prize: null,
        premiumSet: true,
        fop: true,
        paymentScreenshot: 'data:image/jpeg;base64,/9j/4AAQ',
        expectedTotal,
        pageUrl: 'https://shop.example/catalog',
        attribution: {},
      }),
    })
  const refused = await place(1)
  expect(refused.status).toBe(409)
  const { total } = (await refused.json()) as { total: number }
  expect((await place(total)).status).toBe(200)

  const [row] = (await ordersOf(own.token, `sites=${site.slug}`)).orders
  const linesSum = row!.lines.reduce((sum, line) => sum + line.price * line.quantity, 0)

  expect(row!.fop).toBe(true)
  expect(row!.premiumSet).toBe(true)
  expect(row!.total).toBe(total)
  expect(row!.bottle + row!.spray + row!.packing).toBeGreaterThan(0)
  expect(row!.fopDiscount).toBeGreaterThan(0)
  expect(linesSum + row!.bottle + row!.spray + row!.packing - row!.fopDiscount).toBe(total)
})
