import { randomInt, randomUUID } from 'node:crypto'
import { afterAll, expect, test } from 'vitest'
import type { AdminPwaLeadsResponse } from '@limans/contracts/admin-pwa'
import type { PwaPushState } from '@limans/domain/pwa'
import { createAccount } from '../src/admin/accounts.ts'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { orders, pushSubscriptions, pwaInstalls, sites } from '../src/db/schema.ts'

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

async function okLeads(query: Record<string, string>) {
  const res = await app.request(`/admin/pwa/leads?${new URLSearchParams(query).toString()}`, {
    method: 'GET',
    headers: { Cookie: `admin_session=${await adminToken()}` },
  })
  const body = (await res.json()) as AdminPwaLeadsResponse
  if (res.status !== 200 || 'error' in body) {
    throw new Error(`leads answered ${res.status}: ${JSON.stringify(body)}`)
  }
  return body
}

async function pwaPost(path: string, slug: string, body: unknown) {
  const res = await app.request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Site': slug, 'X-Client-IP': uniqueIp() },
    body: JSON.stringify(body),
  })
  return { status: res.status, body: (await res.json().catch(() => null)) as Record<string, unknown> | null }
}

const sendPermission = (slug: string, browserId: string, permission: string) =>
  pwaPost('/pwa/permission', slug, { browserId, permission })

const sendOpen = (slug: string, browserId: string, permission?: string) =>
  pwaPost('/pwa/open', slug, { browserId, platform: 'android', ...(permission ? { permission } : {}) })

async function makeSite() {
  const slug = `pc${uid()}`
  const id = firstId(await db.insert(sites).values({ slug, title: slug }).returning({ id: sites.id }))
  return { id, slug }
}

type Site = Awaited<ReturnType<typeof makeSite>>

type InstallSeed = {
  installedAt?: Date
  registeredAt?: Date | null
  pushState?: PwaPushState | null
  grantedAt?: Date | null
  name?: string | null
  phone?: string | null
}

// A registered device that installed the app
async function addLead(site: Site, seed: InstallSeed = {}) {
  const browserId = randomUUID()
  const installedAt = seed.installedAt ?? new Date()
  const id = firstId(
    await db
      .insert(pwaInstalls)
      .values({
        siteId: site.id,
        browserId,
        platform: 'android',
        installedAt,
        firstOpenAt: installedAt,
        registeredAt: seed.registeredAt === undefined ? installedAt : seed.registeredAt,
        pushState: seed.pushState ?? null,
        pushStateAt: seed.pushState ? installedAt : null,
        grantedAt: seed.grantedAt ?? null,
        name: seed.name ?? null,
        phone: seed.phone ?? null,
      })
      .returning({ id: pwaInstalls.id })
  )
  return { id, browserId }
}

async function addSubscription(site: Site, browserId: string, disabled: 'gone' | 'denied' | null) {
  await db.insert(pushSubscriptions).values({
    siteId: site.id,
    browserId,
    endpoint: `https://push.example/${randomUUID()}`,
    p256dh: 'p256dh',
    auth: 'auth',
    origin: 'https://shop.example',
    disabledAt: disabled ? new Date() : null,
    disabledReason: disabled,
  })
}

async function addAppOrder(site: Site, browserId: string, orderNumber: string) {
  await db.insert(orders).values({
    siteId: site.id,
    attemptId: randomUUID(),
    status: 'forwarded',
    opencart: 'created',
    orderNumber,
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
    pageUrl: 'https://shop.example/',
    browserId,
    fromApp: true,
    gatewayBody: {},
  })
}

function ids(rows: { id: number }[]) {
  return rows.map(row => row.id).sort((a, b) => a - b)
}

test('PF-14 a declined answer counts as "denied" in the admin stats and matches the filter push=denied, not none', async () => {
  const site = await makeSite()
  const lead = await addLead(site)

  const sent = await sendPermission(site.slug, lead.browserId, 'declined')
  const all = await okLeads({ sites: site.slug })
  const denied = await okLeads({ sites: site.slug, push: 'denied' })
  const none = await okLeads({ sites: site.slug, push: 'none' })

  expect(sent).toEqual({ status: 200, body: { ok: true } })
  expect(all.stats.counts).toMatchObject({ registered: 1, granted: 0, denied: 1, unanswered: 0 })
  expect(ids(denied.rows)).toEqual([lead.id])
  expect(denied.rows[0]?.push).toBe('denied')
  expect(none.rows).toEqual([])
})

test('PF-14 a later "default" from the browser, on open or on the permission route, does not turn declined back to unanswered', async () => {
  const site = await makeSite()
  const lead = await addLead(site)
  await sendPermission(site.slug, lead.browserId, 'declined')

  const opened = await sendOpen(site.slug, lead.browserId, 'default')
  const sent = await sendPermission(site.slug, lead.browserId, 'default')
  const all = await okLeads({ sites: site.slug })
  const denied = await okLeads({ sites: site.slug, push: 'denied' })

  expect(opened.status).toBe(200)
  expect(sent.status).toBe(200)
  expect(all.stats.counts).toMatchObject({ registered: 1, granted: 0, denied: 1, unanswered: 0 })
  expect(ids(denied.rows)).toEqual([lead.id])
})

test('PF-15 /pwa/open answers consented true once the lead had granted_at, also after a later denied', async () => {
  const site = await makeSite()
  const lead = await addLead(site, {
    pushState: 'granted',
    grantedAt: new Date('2026-01-10T10:00:00Z'),
  })

  await sendPermission(site.slug, lead.browserId, 'denied')
  const opened = await sendOpen(site.slug, lead.browserId, 'denied')

  expect(opened.status).toBe(200)
  expect(opened.body?.consented).toBe(true)
})

test('PF-15 a lead that was granted through the permission route is consented after it switched to denied and default', async () => {
  const site = await makeSite()
  const lead = await addLead(site)

  await sendPermission(site.slug, lead.browserId, 'granted')
  await sendPermission(site.slug, lead.browserId, 'denied')
  const afterDenied = await sendOpen(site.slug, lead.browserId, 'denied')
  const afterDefault = await sendOpen(site.slug, lead.browserId, 'default')

  expect(afterDenied.body?.consented).toBe(true)
  expect(afterDefault.body?.consented).toBe(true)
})

test('PF-15 /pwa/open answers consented false for a lead that only answered declined, and for a lead with no answer', async () => {
  const site = await makeSite()
  const declined = await addLead(site)
  const silent = await addLead(site)
  await sendPermission(site.slug, declined.browserId, 'declined')

  const afterDeclined = await sendOpen(site.slug, declined.browserId, 'default')
  const afterSilent = await sendOpen(site.slug, silent.browserId, 'default')

  expect(afterDeclined.status).toBe(200)
  expect(afterDeclined.body?.consented).toBe(false)
  expect(afterSilent.body?.consented).toBe(false)
})

// granted, denied, declined, default and two never-answered leads
async function pushStateFixture() {
  const site = await makeSite()
  const granted = await addLead(site, { pushState: 'granted', grantedAt: new Date() })
  const denied = await addLead(site, { pushState: 'denied' })
  const declined = await addLead(site, { pushState: 'declined' })
  const browserDefault = await addLead(site, { pushState: 'default' })
  const neverSent = await addLead(site, { pushState: null })
  const alsoNeverSent = await addLead(site, { pushState: null })
  return { site, granted, denied, declined, browserDefault, neverSent, alsoNeverSent }
}

test('PA-6 a registered lead whose push state was never sent counts in unanswered together with default, and has the row filter push=none', async () => {
  const { site, browserDefault, neverSent, alsoNeverSent } = await pushStateFixture()

  const all = await okLeads({ sites: site.slug })
  const none = await okLeads({ sites: site.slug, push: 'none' })

  expect(all.stats.counts).toMatchObject({ registered: 6, granted: 1, denied: 2, unanswered: 3 })
  expect(ids(none.rows)).toEqual(ids([browserDefault, neverSent, alsoNeverSent]))
  expect(none.rows.map(row => row.push)).toEqual(['none', 'none', 'none'])
})

test('PA-8 granted plus denied plus unanswered equals registered for the period, and the install count equals the table rows', async () => {
  const { site } = await pushStateFixture()
  // a lead that installed but never registered is in the table, not in the registered count
  await addLead(site, { registeredAt: null })

  const { stats, rows, total } = await okLeads({ sites: site.slug })

  expect(stats.counts.granted + stats.counts.denied + stats.counts.unanswered).toBe(stats.counts.registered)
  expect(stats.counts.registered).toBe(6)
  expect(stats.counts.installed).toBe(7)
  expect(total).toBe(7)
  expect(rows).toHaveLength(7)
})

// Kyiv is UTC+2 on these days
const PERIOD = { from: '2026-03-10', to: '2026-03-10' }
const IN_PERIOD = new Date('2026-03-10T10:00:00Z')
const BEFORE_PERIOD = new Date('2026-03-01T10:00:00Z')

test('PA-12 stats.consented counts the leads with granted_at inside the period, stats.removed those of them whose subscriptions are all gone', async () => {
  const site = await makeSite()
  const removed = await addLead(site, { installedAt: IN_PERIOD, pushState: 'granted', grantedAt: IN_PERIOD })
  await addSubscription(site, removed.browserId, 'gone')
  const stillAlive = await addLead(site, { installedAt: IN_PERIOD, pushState: 'granted', grantedAt: IN_PERIOD })
  await addSubscription(site, stillAlive.browserId, 'gone')
  await addSubscription(site, stillAlive.browserId, null)
  const switchedOff = await addLead(site, { installedAt: IN_PERIOD, pushState: 'granted', grantedAt: IN_PERIOD })
  await addSubscription(site, switchedOff.browserId, 'denied')
  await addLead(site, { installedAt: IN_PERIOD })

  const { stats } = await okLeads({ sites: site.slug, ...PERIOD })

  expect(stats.consented).toBe(3)
  expect(stats.removed).toBe(1)
})

test('PA-12 a lead who consented and was removed outside the period is not counted in consented or removed', async () => {
  const site = await makeSite()
  const inside = await addLead(site, { installedAt: IN_PERIOD, pushState: 'granted', grantedAt: IN_PERIOD })
  await addSubscription(site, inside.browserId, null)
  const outside = await addLead(site, { installedAt: IN_PERIOD, pushState: 'granted', grantedAt: BEFORE_PERIOD })
  await addSubscription(site, outside.browserId, 'gone')

  const { stats } = await okLeads({ sites: site.slug, ...PERIOD })

  expect(stats.consented).toBe(1)
  expect(stats.removed).toBe(0)
})

test('PA-12 with no consents in the period consented and removed are both 0', async () => {
  const site = await makeSite()
  await addLead(site, { installedAt: IN_PERIOD, pushState: 'denied' })
  await addLead(site, { installedAt: IN_PERIOD })

  const { stats } = await okLeads({ sites: site.slug, ...PERIOD })

  expect(stats.consented).toBe(0)
  expect(stats.removed).toBe(0)
})

test('PA-13 q "+38 (099) 777" and "0997778899" find the lead with phone 0997778899, a part of the phone from 4 digits too', async () => {
  const site = await makeSite()
  const target = await addLead(site, { name: 'Ірина', phone: '0997778899' })
  await addLead(site, { name: 'Марина', phone: '0501234567' })

  const formatted = await okLeads({ sites: site.slug, q: '+38 (099) 777' })
  const whole = await okLeads({ sites: site.slug, q: '0997778899' })
  const dashed = await okLeads({ sites: site.slug, q: '099-777' })

  expect(ids(formatted.rows)).toEqual([target.id])
  expect(ids(whole.rows)).toEqual([target.id])
  expect(ids(dashed.rows)).toEqual([target.id])
})

test('PA-13 q "123" is fewer than 4 digits and does not search by phone', async () => {
  const site = await makeSite()
  await addLead(site, { name: 'Ірина', phone: '0991234567' })

  const { rows, total } = await okLeads({ sites: site.slug, q: '123' })

  expect(rows).toEqual([])
  expect(total).toBe(0)
})

test('PA-13 an order number with letters finds only the lead with that order, not another lead whose phone contains its digits', async () => {
  const site = await makeSite()
  const buyer = await addLead(site, { name: 'Ірина', phone: '0991112233' })
  await addAppOrder(site, buyer.browserId, 'T-46999')
  await addLead(site, { name: 'Марина', phone: '0946999123' })

  const { rows, total } = await okLeads({ sites: site.slug, q: 'T-46999' })

  expect(ids(rows)).toEqual([buyer.id])
  expect(total).toBe(1)
})

test('PA-13 q finds the lead by a part of the name without regard to case', async () => {
  const site = await makeSite()
  const target = await addLead(site, { name: 'Олександра', phone: '0991112233' })
  await addLead(site, { name: 'Марина', phone: '0501234567' })

  const lower = await okLeads({ sites: site.slug, q: 'олекс' })
  const upper = await okLeads({ sites: site.slug, q: 'ОЛЕКСАНД' })
  const latin = await okLeads({ sites: site.slug, q: 'zzz' })

  expect(ids(lower.rows)).toEqual([target.id])
  expect(ids(upper.rows)).toEqual([target.id])
  expect(latin.rows).toEqual([])
})
