import { randomInt, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { and, eq, sql } from 'drizzle-orm'
import { afterAll, expect, test } from 'vitest'
import { PIXEL_KEYS, SETTINGS } from '@limans/domain/site-settings'
import { createAccount } from '../src/admin/accounts.ts'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { siteSettings, sites } from '../src/db/schema.ts'
import { seedSiteSettings } from './site-settings-seed.ts'

// PX-N is rule N of docs/specs/site-pixels.md

const PASSWORD = 'secret-pass-1'

const M1 = '1104238154433554'
const M2 = '1413855910857120'
const T1 = 'DAHF0DRC77U250DBOL5G'
const T2 = 'DAP9T13C77U9P1Q6CHT0'
const T3 = 'DB92VAJC77U57RLA36NG'
const R1 = Object.freeze({ min: 10, max: 20 })
const R2 = Object.freeze({ min: 30, max: 40 })

type Entry = { key: string; common: unknown; sites: Record<string, unknown> }
type JournalRow = {
  action: string
  scope: string
  siteId: number | null
  products: unknown[]
  changes: unknown[]
}

afterAll(async () => {
  await db.$client.end()
})

function uid() {
  return randomUUID().slice(0, 8)
}

function uniqueIp() {
  return `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`
}

async function makeActor(isOwner: boolean) {
  const login = `u${uid()}`
  const result = await createAccount({ login, name: 'Влад', password: PASSWORD, isOwner })
  if (!result.ok) {
    throw new Error(`createAccount failed: ${JSON.stringify(result.problems)}`)
  }
  const res = await app.request('/admin/login', {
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

function get(token: string) {
  return app.request('/admin/settings', { method: 'GET', headers: { Cookie: `admin_session=${token}` } })
}

function put(token: string, changes: unknown) {
  return app.request('/admin/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: `admin_session=${token}` },
    body: JSON.stringify({ changes }),
  })
}

async function settingsOf(token: string) {
  const res = await get(token)
  expect(res.status).toBe(200)
  return ((await res.json()) as { settings: Entry[] }).settings
}

function entryOf(settings: Entry[], key: string) {
  const entry = settings.find(e => e.key === key)
  if (!entry) {
    throw new Error(`no entry for ${key}`)
  }
  return entry
}

async function makeSite(overrides: Record<string, unknown> = {}) {
  const slug = `px${uid()}`
  const [row] = await db
    .insert(sites)
    .values({ slug, title: `Title ${slug}` })
    .returning()
  await seedSiteSettings(row!.id, overrides as never)
  return { id: row!.id, slug }
}

async function setOwn(siteId: number, key: string, value: unknown) {
  await db.insert(siteSettings).values({ key, siteId, value: value as never })
}

async function ownRows(siteId: number) {
  const rows = await db
    .select({ key: siteSettings.key, value: siteSettings.value })
    .from(siteSettings)
    .where(eq(siteSettings.siteId, siteId))
  return [...rows].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
}

async function ownValue(siteId: number, key: string) {
  const rows = await db
    .select({ value: siteSettings.value })
    .from(siteSettings)
    .where(and(eq(siteSettings.siteId, siteId), eq(siteSettings.key, key)))
  return rows.length === 0 ? undefined : rows[0]!.value
}

async function journalOf(login: string): Promise<JournalRow[]> {
  const result = await db.execute(
    sql`select action, scope, site_id as "siteId", products, changes from admin_journal where login = ${login} order by id`
  )
  const raw = result as unknown as { rows?: JournalRow[] } & JournalRow[]
  return [...(raw.rows ?? raw)]
}

test('PX-1 each site has its own "Пиксели Meta" and "Пиксели TikTok" list in the entered order and there is no common value', async () => {
  const owner = await makeActor(true)
  const a = await makeSite()
  const b = await makeSite()
  await setOwn(a.id, 'pixels.meta', [M1])
  await setOwn(a.id, 'pixels.tiktok', [T1])
  await setOwn(b.id, 'pixels.meta', [M1])

  const res = await put(owner.token, [
    { key: 'pixels.meta', site: a.slug, value: [M2, M1] },
    { key: 'pixels.tiktok', site: a.slug, value: [T3, T1, T2] },
  ])

  expect(res.status).toBe(200)
  const settings = await settingsOf(owner.token)
  const meta = entryOf(settings, 'pixels.meta')
  const tiktok = entryOf(settings, 'pixels.tiktok')
  expect(meta.common).toBeNull()
  expect(tiktok.common).toBeNull()
  expect(meta.sites[a.slug]).toEqual([M2, M1])
  expect(tiktok.sites[a.slug]).toEqual([T3, T1, T2])
  expect(meta.sites[b.slug]).toEqual([M1])
  expect(tiktok.sites[b.slug]).toBeUndefined()
})

test('PX-3 a wrong form or a repeat in one list is answered with its problem and nothing of the request is saved, a long list is saved', async () => {
  const owner = await makeActor(true)
  const a = await makeSite()
  await setOwn(a.id, 'pixels.meta', [M1])
  const before = await ownRows(a.id)

  const res = await put(owner.token, [
    { key: 'pixels.meta', site: a.slug, value: ['12345678901234'] },
    { key: 'pixels.tiktok', site: a.slug, value: [T1, T2, T1] },
    { key: 'home.visitors', site: a.slug, value: R2 },
  ])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_settings',
    problems: [
      { key: 'pixels.meta', site: a.slug, problem: 'format' },
      { key: 'pixels.tiktok', site: a.slug, problem: 'duplicate' },
    ],
  })
  expect(await ownRows(a.id)).toEqual(before)
  expect(await journalOf(owner.login)).toEqual([])

  const many = Array.from({ length: 25 }, (_, index) => String(1000000000000000 + index))
  const saved = await put(owner.token, [{ key: 'pixels.meta', site: a.slug, value: many }])
  expect(saved.status).toBe(200)
  expect(await ownValue(a.id, 'pixels.meta')).toEqual(many)
})

test('PX-4 a site without pixel rows has an empty cell for the owner, the server creates the row on save and an empty list stays an empty list', async () => {
  const owner = await makeActor(true)
  const a = await makeSite()

  const first = await settingsOf(owner.token)
  expect(entryOf(first, 'pixels.meta').sites[a.slug]).toBeUndefined()
  expect(entryOf(first, 'pixels.tiktok').sites[a.slug]).toBeUndefined()

  const metaSave = await put(owner.token, [{ key: 'pixels.meta', site: a.slug, value: [M1] }])
  expect(metaSave.status).toBe(200)
  expect(await ownValue(a.id, 'pixels.meta')).toEqual([M1])
  expect(await ownValue(a.id, 'pixels.tiktok')).toBeUndefined()

  const emptySave = await put(owner.token, [{ key: 'pixels.tiktok', site: a.slug, value: [] }])
  expect(emptySave.status).toBe(200)
  expect(await ownValue(a.id, 'pixels.tiktok')).toEqual([])
  const after = await settingsOf(owner.token)
  expect(entryOf(after, 'pixels.meta').sites[a.slug]).toEqual([M1])
  expect(entryOf(after, 'pixels.tiktok').sites[a.slug]).toEqual([])
})

test('PX-5 the GET of a manager has no pixel keys, the GET of an owner has them, and the response of a manager save has none', async () => {
  const manager = await makeActor(false)
  const owner = await makeActor(true)
  const a = await makeSite()
  await setOwn(a.id, 'pixels.meta', [M1])
  await setOwn(a.id, 'pixels.tiktok', [T1, T2])
  const ordinaryKeys = SETTINGS.map(s => s.key).filter(key => !(PIXEL_KEYS as readonly string[]).includes(key))

  const managerSettings = await settingsOf(manager.token)
  const ownerSettings = await settingsOf(owner.token)
  const managerSave = await put(manager.token, [{ key: 'home.visitors', site: a.slug, value: R1 }])

  expect(managerSettings.map(e => e.key)).toEqual(ordinaryKeys)
  expect(ownerSettings.map(e => e.key).sort()).toEqual(SETTINGS.map(s => s.key).sort())
  expect(entryOf(ownerSettings, 'pixels.meta').sites[a.slug]).toEqual([M1])
  expect(entryOf(ownerSettings, 'pixels.tiktok').sites[a.slug]).toEqual([T1, T2])
  expect(managerSave.status).toBe(200)
  const savedKeys = ((await managerSave.json()) as { settings: Entry[] }).settings.map(e => e.key)
  expect(savedKeys).toEqual(ordinaryKeys)
})

test('PX-5 a save of a manager with any pixel key is 403 owners_only before the values are checked and nothing of it is saved, the ordinary key too', async () => {
  const manager = await makeActor(false)
  const owner = await makeActor(true)
  const a = await makeSite({ 'home.visitors': R1 })
  await setOwn(a.id, 'pixels.meta', [M1])
  const before = await ownRows(a.id)

  const mixed = await put(manager.token, [
    { key: 'home.visitors', site: a.slug, value: R2 },
    { key: 'pixels.meta', site: a.slug, value: [M2] },
  ])
  const wrongValue = await put(manager.token, [{ key: 'pixels.tiktok', site: a.slug, value: ['not-a-pixel'] }])

  expect(mixed.status).toBe(403)
  expect(await mixed.json()).toEqual({ error: 'owners_only' })
  expect(wrongValue.status).toBe(403)
  expect(await wrongValue.json()).toEqual({ error: 'owners_only' })
  expect(await ownRows(a.id)).toEqual(before)
  expect(await ownValue(a.id, 'home.visitors')).toEqual(R1)
  expect(await journalOf(manager.login)).toEqual([])

  const sameByOwner = await put(owner.token, [
    { key: 'home.visitors', site: a.slug, value: R2 },
    { key: 'pixels.meta', site: a.slug, value: [M2] },
  ])
  expect(sameByOwner.status).toBe(200)
  expect(await ownValue(a.id, 'home.visitors')).toEqual(R2)
  expect(await ownValue(a.id, 'pixels.meta')).toEqual([M2])
})

test('PX-6 a site takes the numbers only from settings, no nuxt.config.ts of a site or of the storefront layer holds metaPixelIds or tiktokPixelIds', () => {
  const root = join(import.meta.dirname, '..', '..', '..')
  const siteNames = readdirSync(join(root, 'sites'), { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
  const configs = [
    join(root, 'packages', 'storefront', 'nuxt.config.ts'),
    ...siteNames.map(name => join(root, 'sites', name, 'nuxt.config.ts')),
  ]

  const pixelMigration = readdirSync(join(root, 'apps', 'api', 'drizzle')).find(name => name.startsWith('0043_'))!
  const seededSites = [
    ...new Set(
      [
        ...readFileSync(join(root, 'apps', 'api', 'drizzle', pixelMigration), 'utf8').matchAll(
          /\('([a-z-]+)', 'pixels\./g
        ),
      ].map(match => match[1]!)
    ),
  ].sort()

  expect(seededSites).toHaveLength(8)
  expect(siteNames).toEqual(expect.arrayContaining(seededSites))
  expect(configs.filter(path => !existsSync(path))).toEqual([])
  const withPixelIds = configs.filter(path => /metaPixelIds|tiktokPixelIds/.test(readFileSync(path, 'utf8')))
  expect(withPixelIds).toEqual([])
})

test('PX-8 a pixel change gives one journal entry per site and kind with the full lists before and after', async () => {
  const owner = await makeActor(true)
  const a = await makeSite()
  const b = await makeSite()
  await setOwn(a.id, 'pixels.tiktok', [T1, T2])

  const first = await put(owner.token, [
    { key: 'pixels.meta', site: a.slug, value: [M1, M2] },
    { key: 'pixels.tiktok', site: a.slug, value: [T2, T3] },
    { key: 'pixels.tiktok', site: b.slug, value: [] },
  ])
  const second = await put(owner.token, [{ key: 'pixels.meta', site: a.slug, value: [M2] }])

  expect(first.status).toBe(200)
  expect(second.status).toBe(200)
  expect(await journalOf(owner.login)).toEqual([
    {
      action: 'Поменял "Пиксели Meta"',
      scope: 'site',
      siteId: a.id,
      products: [],
      changes: [{ field: 'Пиксели Meta', lists: { before: [], after: [M1, M2] } }],
    },
    {
      action: 'Поменял "Пиксели TikTok"',
      scope: 'site',
      siteId: a.id,
      products: [],
      changes: [{ field: 'Пиксели TikTok', lists: { before: [T1, T2], after: [T2, T3] } }],
    },
    {
      action: 'Поменял "Пиксели Meta"',
      scope: 'site',
      siteId: a.id,
      products: [],
      changes: [{ field: 'Пиксели Meta', lists: { before: [M1, M2], after: [M2] } }],
    },
  ])
})

test('PX-8 a list that changed only in order is saved in the new order and writes no journal entry', async () => {
  const owner = await makeActor(true)
  const a = await makeSite({ 'home.visitors': R1 })
  await setOwn(a.id, 'pixels.meta', [M1, M2])

  const res = await put(owner.token, [
    { key: 'pixels.meta', site: a.slug, value: [M2, M1] },
    { key: 'home.visitors', site: a.slug, value: R2 },
  ])

  expect(res.status).toBe(200)
  expect(await ownValue(a.id, 'pixels.meta')).toEqual([M2, M1])
  expect(await journalOf(owner.login)).toEqual([
    {
      action: 'Поменял "Зараз на сайті" с 10-20 на 30-40',
      scope: 'site',
      siteId: a.id,
      products: [],
      changes: [],
    },
  ])

  const orderOnly = await makeActor(true)
  const onlyOrder = await put(orderOnly.token, [{ key: 'pixels.meta', site: a.slug, value: [M1, M2] }])
  expect(onlyOrder.status).toBe(200)
  expect(await ownValue(a.id, 'pixels.meta')).toEqual([M1, M2])
  expect(await journalOf(orderOnly.login)).toEqual([])
})
