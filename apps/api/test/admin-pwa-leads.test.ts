import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { afterAll, expect, test } from 'vitest'
import type { AdminPwaLeadsResponse } from '@limans/contracts/admin-pwa'
import { createAccount } from '../src/admin/accounts.ts'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { orders, pushDeliveries, pushSubscriptions, pwaInstalls, sites } from '../src/db/schema.ts'

const PASSWORD = 'secret-pass-1'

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

let sessionToken: Promise<string> | null = null

function adminToken() {
  sessionToken ??= (async () => {
    const login = `u${uid()}`
    const created = await createAccount({ login, name: 'Влад', password: PASSWORD, isOwner: false })
    if (!created.ok) {
      throw new Error(`createAccount failed: ${JSON.stringify(created.problems)}`)
    }
    const res = await app.request('/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client-IP': uniqueIp() },
      body: JSON.stringify({ login, password: PASSWORD }),
    })
    const line = res.headers.getSetCookie().find(part => part.startsWith('admin_session='))
    if (!line) {
      throw new Error('no admin_session cookie in response')
    }
    return line.split(';')[0]!.slice('admin_session='.length)
  })()
  return sessionToken
}

type Query = Record<string, string>

async function getLeads(query: Query) {
  const res = await app.request(`/admin/pwa/leads?${new URLSearchParams(query).toString()}`, {
    method: 'GET',
    headers: { Cookie: `admin_session=${await adminToken()}` },
  })
  return { status: res.status, body: (await res.json()) as AdminPwaLeadsResponse }
}

async function okLeads(query: Query) {
  const { status, body } = await getLeads(query)
  if (status !== 200 || 'error' in body) {
    throw new Error(`leads answered ${status}: ${JSON.stringify(body)}`)
  }
  return body
}

async function makeSite() {
  const slug = `pl${uid()}`
  const id = firstId(await db.insert(sites).values({ slug, title: slug }).returning({ id: sites.id }))
  return { id, slug }
}

type Site = Awaited<ReturnType<typeof makeSite>>

// A device that installed the app; `platform` ios is an iPhone, android is an Android, other is a computer
async function addInstall(site: Site, platform: 'ios' | 'android' | 'other' = 'ios', installedAt: Date = new Date()) {
  const browserId = randomUUID()
  const id = firstId(
    await db
      .insert(pwaInstalls)
      .values({ siteId: site.id, browserId, platform, installedAt, registeredAt: installedAt })
      .returning({ id: pwaInstalls.id })
  )
  return { id, browserId }
}

type OrderSeed = {
  total?: number
  status?: 'new' | 'forwarded' | 'failed'
  opencart?: 'created' | 'test' | 'skipped' | 'failed' | 'unknown' | null
  fromApp?: boolean
  createdAt?: Date
  orderNumber?: string | null
  statusId?: number | null
  opencartTotal?: number | null
}

async function addOrder(site: Site, browserId: string, seed: OrderSeed = {}) {
  return firstId(
    await db
      .insert(orders)
      .values({
        siteId: site.id,
        attemptId: randomUUID(),
        status: seed.status ?? 'forwarded',
        opencart: seed.opencart === undefined ? 'created' : seed.opencart,
        orderNumber: seed.orderNumber ?? null,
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
        total: seed.total ?? 100,
        attribution: {},
        pageUrl: 'https://shop.example/',
        browserId,
        fromApp: seed.fromApp ?? true,
        opencartStatusId: seed.statusId ?? null,
        opencartTotal: seed.opencartTotal ?? null,
        gatewayBody: {},
        ...(seed.createdAt ? { createdAt: seed.createdAt } : {}),
      })
      .returning({ id: orders.id })
  )
}

// The order took a push offer: a delivery of this device points at it
async function addPushTaken(site: Site, browserId: string, orderId: number) {
  const subscriptionId = firstId(
    await db
      .insert(pushSubscriptions)
      .values({
        siteId: site.id,
        browserId,
        endpoint: `https://push.example/${randomUUID()}`,
        p256dh: 'p256dh',
        auth: 'auth',
        origin: 'https://shop.example',
      })
      .returning({ id: pushSubscriptions.id })
  )
  await db.insert(pushDeliveries).values({
    templateId: randomInt(1, 2_000_000_000),
    slot: new Date(),
    siteId: site.id,
    browserId,
    subscriptionId,
    offerKind: 'delivery',
    token: randomBytes(32).toString('base64url'),
    status: 'sent',
    sentAt: new Date(),
    openedAt: new Date(),
    orderId,
  })
}

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000)

function ids(rows: { id: number }[]) {
  return rows.map(row => row.id).sort((a, b) => a - b)
}

test('R1 "Купили" counts the forwarded app orders that are not test ones, two orders of one person count 2, averageCheck is the rounded mean', async () => {
  const site = await makeSite()
  const other = await makeSite()
  const buyer = await addInstall(site)
  const stranger = await addInstall(site)
  const elsewhere = await addInstall(other)
  await addOrder(site, buyer.browserId, { total: 100, opencart: 'created' })
  await addOrder(site, buyer.browserId, { total: 201, opencart: 'skipped' })
  await addOrder(site, stranger.browserId, { total: 5000, opencart: 'test' })
  await addOrder(site, stranger.browserId, { total: 5000, fromApp: false })
  await addOrder(site, stranger.browserId, { total: 5000, status: 'failed' })
  await addOrder(site, stranger.browserId, { total: 5000, status: 'new' })
  await addOrder(other, elsewhere.browserId, { total: 5000 })

  const { stats } = await okLeads({ sites: site.slug })

  expect(stats.orders).toEqual({ bought: 2, boughtPush: 0, averageCheck: 151 })
})

test('R1 an app order whose opencart state is not set yet counts as bought, only "test" is left out', async () => {
  const site = await makeSite()
  const buyer = await addInstall(site)
  await addOrder(site, buyer.browserId, { total: 300, opencart: null })

  const { stats } = await okLeads({ sites: site.slug })

  expect(stats.orders).toEqual({ bought: 1, boughtPush: 0, averageCheck: 300 })
})

test('R1 an order counts by its Kyiv day: 23:59 of the last day is in, 00:00 of the next day is out', async () => {
  const site = await makeSite()
  const buyer = await addInstall(site)
  // Kyiv is UTC+2 on these days
  await addOrder(site, buyer.browserId, { total: 1000, createdAt: new Date('2026-03-10T21:59:00Z') })
  await addOrder(site, buyer.browserId, { total: 100, createdAt: new Date('2026-03-10T22:00:00Z') })
  await addOrder(site, buyer.browserId, { total: 200, createdAt: new Date('2026-03-11T21:59:00Z') })
  await addOrder(site, buyer.browserId, { total: 1000, createdAt: new Date('2026-03-11T22:00:00Z') })

  const { stats } = await okLeads({ sites: site.slug, from: '2026-03-11', to: '2026-03-11' })

  expect(stats.orders).toEqual({ bought: 2, boughtPush: 0, averageCheck: 150 })
})

test('R1 without orders in the period averageCheck is null', async () => {
  const site = await makeSite()
  const buyer = await addInstall(site)
  await addOrder(site, buyer.browserId, { total: 5000, opencart: 'test' })

  const { stats } = await okLeads({ sites: site.slug })

  expect(stats.orders).toEqual({ bought: 0, boughtPush: 0, averageCheck: null })
})

test('R2 "Купили Push" counts the counted orders that took a push offer, a test order that took one is not counted', async () => {
  const site = await makeSite()
  const buyer = await addInstall(site)
  const first = await addOrder(site, buyer.browserId, { total: 100 })
  const second = await addOrder(site, buyer.browserId, { total: 100 })
  await addOrder(site, buyer.browserId, { total: 100 })
  const testOrder = await addOrder(site, buyer.browserId, { total: 100, opencart: 'test' })
  await addPushTaken(site, buyer.browserId, first)
  await addPushTaken(site, buyer.browserId, second)
  await addPushTaken(site, buyer.browserId, testOrder)

  const { stats } = await okLeads({ sites: site.slug })

  expect(stats.orders).toEqual({ bought: 3, boughtPush: 2, averageCheck: 100 })
})

test('R3 the sites filter narrows stats.orders to the chosen sites', async () => {
  const first = await makeSite()
  const second = await makeSite()
  const a = await addInstall(first)
  const b = await addInstall(second)
  await addOrder(first, a.browserId, { total: 100 })
  await addOrder(second, b.browserId, { total: 200 })
  await addOrder(second, b.browserId, { total: 400 })

  const onlyFirst = await okLeads({ sites: first.slug })
  const both = await okLeads({ sites: `${first.slug},${second.slug}` })

  expect(onlyFirst.stats.orders).toEqual({ bought: 1, boughtPush: 0, averageCheck: 100 })
  expect(both.stats.orders).toEqual({ bought: 3, boughtPush: 0, averageCheck: 233 })
})

test('R3 the device filter narrows stats.orders to the orders of that kind of device', async () => {
  const site = await makeSite()
  const iphone = await addInstall(site, 'ios')
  const android = await addInstall(site, 'android')
  await addOrder(site, iphone.browserId, { total: 100 })
  await addOrder(site, android.browserId, { total: 300 })
  await addOrder(site, android.browserId, { total: 500 })

  const all = await okLeads({ sites: site.slug })
  const onIphone = await okLeads({ sites: site.slug, device: 'iphone' })
  const onAndroid = await okLeads({ sites: site.slug, device: 'android' })

  expect(all.stats.orders).toEqual({ bought: 3, boughtPush: 0, averageCheck: 300 })
  expect(onIphone.stats.orders).toEqual({ bought: 1, boughtPush: 0, averageCheck: 100 })
  expect(onAndroid.stats.orders).toEqual({ bought: 2, boughtPush: 0, averageCheck: 400 })
})

test('R3 the q, status and pushOrder filters change the rows but never stats', async () => {
  const site = await makeSite()
  const withPush = await addInstall(site)
  const without = await addInstall(site)
  const pushed = await addOrder(site, withPush.browserId, { total: 100, orderNumber: 'ST-1001', statusId: 22 })
  await addPushTaken(site, withPush.browserId, pushed)
  await addOrder(site, without.browserId, { total: 201, orderNumber: 'ST-2002', statusId: 2 })
  const expected = { bought: 2, boughtPush: 1, averageCheck: 151 }

  const plain = await okLeads({ sites: site.slug })
  const byQ = await okLeads({ sites: site.slug, q: 'ST-1001' })
  const byStatus = await okLeads({ sites: site.slug, status: 'shipped' })
  const byPush = await okLeads({ sites: site.slug, pushOrder: 'no' })

  expect(plain.stats.orders).toEqual(expected)
  expect(byQ.stats.orders).toEqual(expected)
  expect(byStatus.stats.orders).toEqual(expected)
  expect(byPush.stats.orders).toEqual(expected)
  expect(byQ.total).toBe(1)
  expect(byStatus.total).toBe(1)
  expect(byPush.total).toBe(1)
})

test('R4 the order of a lead row is the latest forwarded app order of the same site and browser, not a later failed, non-app or other-site one', async () => {
  const site = await makeSite()
  const other = await makeSite()
  const lead = await addInstall(site)
  await addOrder(site, lead.browserId, { orderNumber: 'A-1', total: 100, statusId: 5, createdAt: hoursAgo(10) })
  const latest = await addOrder(site, lead.browserId, {
    orderNumber: 'A-2',
    total: 250,
    statusId: 22,
    createdAt: hoursAgo(8),
  })
  await addPushTaken(site, lead.browserId, latest)
  await addOrder(site, lead.browserId, { orderNumber: 'A-3', total: 300, status: 'failed', createdAt: hoursAgo(6) })
  await addOrder(site, lead.browserId, { orderNumber: 'A-4', total: 400, fromApp: false, createdAt: hoursAgo(5) })
  await addOrder(other, lead.browserId, { orderNumber: 'A-5', total: 500, createdAt: hoursAgo(4) })

  const { rows } = await okLeads({ sites: site.slug })

  expect(rows).toHaveLength(1)
  expect(rows[0]?.order).toEqual({
    number: 'A-2',
    total: 250,
    status: 'shipped',
    push: true,
    gift: 'Беспл. доставка',
  })
})

test('R4 the push of the order is that of the latest order, and a status that was never fetched is null', async () => {
  const site = await makeSite()
  const lead = await addInstall(site)
  const earlier = await addOrder(site, lead.browserId, {
    orderNumber: 'B-1',
    total: 100,
    statusId: 22,
    createdAt: hoursAgo(5),
  })
  await addPushTaken(site, lead.browserId, earlier)
  await addOrder(site, lead.browserId, { orderNumber: 'B-2', total: 180, statusId: null, createdAt: hoursAgo(2) })

  const { rows } = await okLeads({ sites: site.slug })

  expect(rows[0]?.order).toEqual({ number: 'B-2', total: 180, status: null, push: false, gift: null })
})

test('R4 a lead without a forwarded app order has order null', async () => {
  const site = await makeSite()
  const noOrders = await addInstall(site)
  const onlyFailed = await addInstall(site)
  await addOrder(site, onlyFailed.browserId, { status: 'failed' })
  const onlySite = await addInstall(site)
  await addOrder(site, onlySite.browserId, { fromApp: false })

  const { rows } = await okLeads({ sites: site.slug })

  expect(rows).toHaveLength(3)
  expect(rows.map(row => row.order)).toEqual([null, null, null])
  expect(ids(rows)).toEqual(ids([noOrders, onlyFailed, onlySite]))
})

// L1 latest NEW-1001 shipped with push, an earlier OLD-777 done; L2 latest NEW-2002 processing without push, an earlier OLD-22 shipped with push;
// L3 has no order; L4 latest NEW-3003 with no status yet
async function filterFixture() {
  const site = await makeSite()
  const l1 = await addInstall(site)
  const l1Old = await addOrder(site, l1.browserId, { orderNumber: 'OLD-777', statusId: 5, createdAt: hoursAgo(9) })
  await addPushTaken(site, l1.browserId, l1Old)
  const l1New = await addOrder(site, l1.browserId, { orderNumber: 'NEW-1001', statusId: 22, createdAt: hoursAgo(3) })
  await addPushTaken(site, l1.browserId, l1New)
  const l2 = await addInstall(site)
  const l2Old = await addOrder(site, l2.browserId, { orderNumber: 'OLD-22', statusId: 22, createdAt: hoursAgo(9) })
  await addPushTaken(site, l2.browserId, l2Old)
  await addOrder(site, l2.browserId, { orderNumber: 'NEW-2002', statusId: 2, createdAt: hoursAgo(3) })
  const l3 = await addInstall(site)
  const l4 = await addInstall(site)
  await addOrder(site, l4.browserId, { orderNumber: 'NEW-3003', statusId: null, createdAt: hoursAgo(3) })
  return { site, l1, l2, l3, l4 }
}

test('R5 q must be 1 to 64 characters, one of 65 answers 400, an empty one is no filter', async () => {
  const { site } = await filterFixture()

  const plain = await okLeads({ sites: site.slug })
  const empty = await okLeads({ sites: site.slug, q: '' })
  expect(plain.rows).toHaveLength(4)
  expect(ids(empty.rows)).toEqual(ids(plain.rows))
  expect(empty.total).toBe(plain.total)
  expect((await getLeads({ sites: site.slug, q: 'A'.repeat(65) })).status).toBe(400)
  expect((await getLeads({ sites: site.slug, q: 'A'.repeat(64) })).status).toBe(200)
  expect((await getLeads({ sites: site.slug, q: 'A' })).status).toBe(200)
})

test('R5 q finds the rows where any of the app orders has exactly this number, an older number counts too, a part of a number does not', async () => {
  const { site, l1, l2, l4 } = await filterFixture()

  const byLatest = await okLeads({ sites: site.slug, q: 'NEW-1001' })
  const byOlder = await okLeads({ sites: site.slug, q: 'OLD-777' })
  const byOlderOfSecond = await okLeads({ sites: site.slug, q: 'OLD-22' })
  const byLatestOfFourth = await okLeads({ sites: site.slug, q: 'NEW-3003' })
  const byPart = await okLeads({ sites: site.slug, q: 'NEW-100' })
  const byPrefix = await okLeads({ sites: site.slug, q: 'NEW-' })
  const byMissing = await okLeads({ sites: site.slug, q: 'ZZZ-1' })

  expect(ids(byLatest.rows)).toEqual(ids([l1]))
  expect(ids(byOlder.rows)).toEqual(ids([l1]))
  expect(ids(byOlderOfSecond.rows)).toEqual(ids([l2]))
  expect(ids(byLatestOfFourth.rows)).toEqual(ids([l4]))
  expect(byPart.rows).toEqual([])
  expect(byPrefix.rows).toEqual([])
  expect(byMissing.rows).toEqual([])
  expect(byMissing.total).toBe(0)
})

test('R5 q is matched without regard to case, and the row of an older-number match still shows the latest order', async () => {
  const site = await makeSite()
  const lead = await addInstall(site)
  await addOrder(site, lead.browserId, { orderNumber: 'T-46999', total: 100, statusId: 5, createdAt: hoursAgo(9) })
  await addOrder(site, lead.browserId, { orderNumber: 'T-50000', total: 200, statusId: 22, createdAt: hoursAgo(2) })

  const byLowerOlder = await okLeads({ sites: site.slug, q: 't-46999' })
  const byLowerLatest = await okLeads({ sites: site.slug, q: 't-50000' })

  expect(ids(byLowerOlder.rows)).toEqual(ids([lead]))
  expect(byLowerOlder.rows[0]?.order).toEqual({
    number: 'T-50000',
    total: 200,
    status: 'shipped',
    push: false,
    gift: null,
  })
  expect(ids(byLowerLatest.rows)).toEqual(ids([lead]))
})

test('R5 q ignores failed, non-app and other-site orders of the same browser', async () => {
  const site = await makeSite()
  const other = await makeSite()
  const lead = await addInstall(site)
  await addOrder(site, lead.browserId, { orderNumber: 'C-1', createdAt: hoursAgo(9) })
  await addOrder(site, lead.browserId, { orderNumber: 'C-FAILED', status: 'failed', createdAt: hoursAgo(8) })
  await addOrder(site, lead.browserId, { orderNumber: 'C-WEB', fromApp: false, createdAt: hoursAgo(7) })
  await addOrder(other, lead.browserId, { orderNumber: 'C-OTHER', createdAt: hoursAgo(6) })

  const failed = await okLeads({ sites: site.slug, q: 'C-FAILED' })
  const web = await okLeads({ sites: site.slug, q: 'C-WEB' })
  const elsewhere = await okLeads({ sites: site.slug, q: 'C-OTHER' })
  const counted = await okLeads({ sites: site.slug, q: 'C-1' })

  expect(failed.rows).toEqual([])
  expect(web.rows).toEqual([])
  expect(elsewhere.rows).toEqual([])
  expect(ids(counted.rows)).toEqual(ids([lead]))
})

test('R5 status keeps the rows whose latest order has the status of the key', async () => {
  const { site, l1, l2 } = await filterFixture()

  const shipped = await okLeads({ sites: site.slug, status: 'shipped' })
  const processing = await okLeads({ sites: site.slug, status: 'processing' })
  const done = await okLeads({ sites: site.slug, status: 'done' })

  expect(ids(shipped.rows)).toEqual(ids([l1]))
  expect(ids(processing.rows)).toEqual(ids([l2]))
  expect(done.rows).toEqual([])
})

test('R5 pushOrder=yes without dates keeps the rows of devices that ever had a counted push order, even when the latest order took none', async () => {
  const { site, l1, l2 } = await filterFixture()

  const { rows, total } = await okLeads({ sites: site.slug, pushOrder: 'yes' })

  expect(ids(rows)).toEqual(ids([l1, l2]))
  expect(total).toBe(2)
})

test('R5 pushOrder=no without dates drops every device that ever had a counted push order, a lead without an order falls into no', async () => {
  const { site, l1, l2, l3, l4 } = await filterFixture()

  const no = await okLeads({ sites: site.slug, pushOrder: 'no' })
  const yes = await okLeads({ sites: site.slug, pushOrder: 'yes' })

  expect(ids(no.rows)).toEqual(ids([l3, l4]))
  expect(no.total).toBe(2)
  expect(ids(yes.rows)).toEqual(ids([l1, l2]))
  expect(ids(no.rows).filter(id => ids(yes.rows).includes(id))).toEqual([])
})

test('R5 pushOrder=yes with a period shows a device that installed days before the period and took a push offer inside it, and the plain period does not show it', async () => {
  const site = await makeSite()
  const early = await addInstall(site, 'ios', new Date('2026-03-01T10:00:00Z'))
  const earlyOrder = await addOrder(site, early.browserId, { createdAt: new Date('2026-03-10T10:00:00Z') })
  await addPushTaken(site, early.browserId, earlyOrder)
  const stranger = await addInstall(site, 'ios', new Date('2026-03-10T09:00:00Z'))
  const period = { sites: site.slug, from: '2026-03-10', to: '2026-03-10' }

  const plain = await okLeads(period)
  const yes = await okLeads({ ...period, pushOrder: 'yes' })

  expect(ids(plain.rows)).toEqual(ids([stranger]))
  expect(ids(yes.rows)).toEqual(ids([early]))
  expect(yes.total).toBe(1)
})

test('R5 pushOrder=yes with a period does not show a device whose push order is outside the period, a test order that took a push offer or an order without a push', async () => {
  const site = await makeSite()
  const before = await addInstall(site, 'ios', new Date('2026-03-01T10:00:00Z'))
  const beforeOrder = await addOrder(site, before.browserId, { createdAt: new Date('2026-03-09T10:00:00Z') })
  await addPushTaken(site, before.browserId, beforeOrder)
  const after = await addInstall(site, 'ios', new Date('2026-03-10T08:00:00Z'))
  const afterOrder = await addOrder(site, after.browserId, { createdAt: new Date('2026-03-11T10:00:00Z') })
  await addPushTaken(site, after.browserId, afterOrder)
  const testBuyer = await addInstall(site, 'ios', new Date('2026-03-10T08:00:00Z'))
  const testOrder = await addOrder(site, testBuyer.browserId, {
    opencart: 'test',
    createdAt: new Date('2026-03-10T10:00:00Z'),
  })
  await addPushTaken(site, testBuyer.browserId, testOrder)
  const plainBuyer = await addInstall(site, 'ios', new Date('2026-03-10T08:00:00Z'))
  await addOrder(site, plainBuyer.browserId, { createdAt: new Date('2026-03-10T10:00:00Z') })

  const { rows, total } = await okLeads({ sites: site.slug, from: '2026-03-10', to: '2026-03-10', pushOrder: 'yes' })

  expect(rows).toEqual([])
  expect(total).toBe(0)
})

test('R5 pushOrder=no with a period keeps the installs of the period minus devices with a push order inside it, a push order outside the period does not remove a device', async () => {
  const site = await makeSite()
  const period = { sites: site.slug, from: '2026-03-10', to: '2026-03-10' }
  const pushedInside = await addInstall(site, 'ios', new Date('2026-03-10T08:00:00Z'))
  const pushedInsideOrder = await addOrder(site, pushedInside.browserId, {
    createdAt: new Date('2026-03-10T10:00:00Z'),
  })
  await addPushTaken(site, pushedInside.browserId, pushedInsideOrder)
  const pushedLater = await addInstall(site, 'ios', new Date('2026-03-10T08:00:00Z'))
  const pushedLaterOrder = await addOrder(site, pushedLater.browserId, { createdAt: new Date('2026-03-20T10:00:00Z') })
  await addPushTaken(site, pushedLater.browserId, pushedLaterOrder)
  const noOrder = await addInstall(site, 'ios', new Date('2026-03-10T08:00:00Z'))
  const outsideInstall = await addInstall(site, 'ios', new Date('2026-03-01T10:00:00Z'))
  const outsideOrder = await addOrder(site, outsideInstall.browserId, { createdAt: new Date('2026-03-12T10:00:00Z') })
  await addPushTaken(site, outsideInstall.browserId, outsideOrder)

  const { rows, total } = await okLeads({ ...period, pushOrder: 'no' })

  expect(ids(rows)).toEqual(ids([pushedLater, noOrder]))
  expect(total).toBe(2)
})

test('R5 bought=yes with a period shows a device that installed before the period and bought inside it, and leaves out buyers outside the period and test orders', async () => {
  const site = await makeSite()
  const early = await addInstall(site, 'ios', new Date('2026-03-01T10:00:00Z'))
  await addOrder(site, early.browserId, { createdAt: new Date('2026-03-10T10:00:00Z') })
  const boughtBefore = await addInstall(site, 'ios', new Date('2026-03-10T08:00:00Z'))
  await addOrder(site, boughtBefore.browserId, { createdAt: new Date('2026-03-09T10:00:00Z') })
  const testBuyer = await addInstall(site, 'ios', new Date('2026-03-10T08:00:00Z'))
  await addOrder(site, testBuyer.browserId, { opencart: 'test', createdAt: new Date('2026-03-10T10:00:00Z') })
  const noOrder = await addInstall(site, 'ios', new Date('2026-03-10T08:00:00Z'))
  const period = { sites: site.slug, from: '2026-03-10', to: '2026-03-10' }

  const plain = await okLeads(period)
  const yes = await okLeads({ ...period, bought: 'yes' })

  expect(ids(plain.rows)).toEqual(ids([boughtBefore, testBuyer, noOrder]))
  expect(ids(yes.rows)).toEqual(ids([early]))
  expect(yes.total).toBe(1)
})

test('R5 bought=no stays by install date: installs of the period with no app order at all', async () => {
  const site = await makeSite()
  const period = { sites: site.slug, from: '2026-03-10', to: '2026-03-10' }
  const noOrder = await addInstall(site, 'ios', new Date('2026-03-10T08:00:00Z'))
  const boughtLater = await addInstall(site, 'ios', new Date('2026-03-10T08:00:00Z'))
  await addOrder(site, boughtLater.browserId, { createdAt: new Date('2026-03-20T10:00:00Z') })
  const outsideInstall = await addInstall(site, 'ios', new Date('2026-03-01T10:00:00Z'))

  const { rows, total } = await okLeads({ ...period, bought: 'no' })

  expect(ids(rows)).toEqual(ids([noOrder]))
  expect(total).toBe(1)
  expect(ids(rows)).not.toContain(outsideInstall.id)
})

test('R5 pushOrder=yes with a period gives as many rows as stats boughtPush when every buyer has one push order in the period', async () => {
  const site = await makeSite()
  const first = await addInstall(site, 'ios', new Date('2026-03-02T10:00:00Z'))
  const second = await addInstall(site, 'android', new Date('2026-03-04T10:00:00Z'))
  const firstOrder = await addOrder(site, first.browserId, { createdAt: new Date('2026-03-10T10:00:00Z') })
  const secondOrder = await addOrder(site, second.browserId, { createdAt: new Date('2026-03-11T10:00:00Z') })
  await addPushTaken(site, first.browserId, firstOrder)
  await addPushTaken(site, second.browserId, secondOrder)

  const { rows, total, stats } = await okLeads({
    sites: site.slug,
    from: '2026-03-10',
    to: '2026-03-11',
    pushOrder: 'yes',
  })

  expect(ids(rows)).toEqual(ids([first, second]))
  expect(total).toBe(2)
  expect(stats.orders.boughtPush).toBe(2)
})

test('R5 pushOrder=yes with a period: one person with two push orders is 2 in stats boughtPush and 1 row', async () => {
  const site = await makeSite()
  const buyer = await addInstall(site, 'ios', new Date('2026-03-02T10:00:00Z'))
  const firstOrder = await addOrder(site, buyer.browserId, { createdAt: new Date('2026-03-10T10:00:00Z') })
  const secondOrder = await addOrder(site, buyer.browserId, { createdAt: new Date('2026-03-11T10:00:00Z') })
  await addPushTaken(site, buyer.browserId, firstOrder)
  await addPushTaken(site, buyer.browserId, secondOrder)

  const { rows, total, stats } = await okLeads({
    sites: site.slug,
    from: '2026-03-10',
    to: '2026-03-11',
    pushOrder: 'yes',
  })

  expect(ids(rows)).toEqual(ids([buyer]))
  expect(total).toBe(1)
  expect(stats.orders.boughtPush).toBe(2)
})

test('R7 the bar: shares of done, refunded and failed are of all orders of the rows, the status filter narrows only the sum and the average check', async () => {
  const site = await makeSite()
  const statuses = [5, 5, 13, 10, 2]
  for (const [index, statusId] of statuses.entries()) {
    const lead = await addInstall(site)
    await addOrder(site, lead.browserId, { total: 100 * (index + 1), statusId })
  }
  await addInstall(site)

  const all = await okLeads({ sites: site.slug })
  expect(all.stats.table).toEqual({
    orders: 5,
    sum: 1500,
    averageCheck: 300,
    shares: { done: 40, refunded: 20, failed: 20 },
  })

  const done = await okLeads({ sites: site.slug, status: 'done' })
  expect(done.rows).toHaveLength(2)
  expect(done.stats.table).toEqual({
    orders: 5,
    sum: 300,
    averageCheck: 150,
    shares: { done: 40, refunded: 20, failed: 20 },
  })
})

test('R7 the bar follows the push filter: the shares are of the push buyers only', async () => {
  const site = await makeSite()
  const pushed = await addInstall(site)
  await addPushTaken(site, pushed.browserId, await addOrder(site, pushed.browserId, { total: 200, statusId: 5 }))
  const plain = await addInstall(site)
  await addOrder(site, plain.browserId, { total: 900, statusId: 10 })

  const { stats } = await okLeads({ sites: site.slug, pushOrder: 'yes' })
  expect(stats.table).toEqual({ orders: 1, sum: 200, averageCheck: 200, shares: { done: 100, refunded: 0, failed: 0 } })
})

test('R7 without orders the bar is empty: sum 0, no average check, no shares', async () => {
  const site = await makeSite()
  await addInstall(site)
  const { stats } = await okLeads({ sites: site.slug })
  expect(stats.table).toEqual({
    orders: 0,
    sum: 0,
    averageCheck: null,
    shares: { done: null, refunded: null, failed: null },
  })
})

test('R8 the total OpenCart holds replaces our own in the row, in "Купили" and in the bar', async () => {
  const site = await makeSite()
  const lead = await addInstall(site)
  await addOrder(site, lead.browserId, { total: 292, opencartTotal: 367, orderNumber: 'OC-1', statusId: 2 })

  const { rows, stats } = await okLeads({ sites: site.slug })
  expect(rows[0]?.order?.total).toBe(367)
  expect(stats.orders.averageCheck).toBe(367)
  expect(stats.table.sum).toBe(367)
})
