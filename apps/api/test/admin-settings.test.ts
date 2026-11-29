import { randomInt, randomUUID } from 'node:crypto'
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest'
import { PIXEL_KEYS, SETTINGS } from '@limans/domain/site-settings'
import { createAccount } from '../src/admin/accounts.ts'
import { app } from '../src/app.ts'
import { resendFailedOrders } from '../src/order-resend.ts'
import { db } from '../src/db/client.ts'
import {
  adminJournal,
  brands,
  images,
  orderLines,
  orders,
  products,
  sections,
  siteProducts,
  siteSettings,
  sites,
} from '../src/db/schema.ts'
import { seedSiteSettings } from './site-settings-seed.ts'

const PASSWORD = 'secret-pass-1'

type Address = { name: string; line: string }
type SettingValue = { min: number; max: number } | string | number | Address[] | string[]
type Entry = { key: string; common: SettingValue | null; sites: Record<string, SettingValue> }
type Change = { key: string; site: string | null; value: SettingValue | null }

const R1 = Object.freeze({ min: 10, max: 20 })
const R2 = Object.freeze({ min: 30, max: 40 })
const H1 = 'Пн-Пт 9-18'
const H2 = 'Пн-Сб 10-19'

const SEEDED_COMMON: Record<string, SettingValue> = Object.freeze({
  'contacts.phone1': '+38 063 581 84 20',
  'contacts.phone2': '+38 063 61 25 989',
  'contacts.hours': 'Час роботи 09:00–21:00',
  'contacts.viber': '+38 097 785 94 36',
  'cart.bottleFee': 11,
  'cart.sprayFee': 11,
  'cart.packingFee': 23,
  'cart.fopDiscount': 7,
  'cart.setTitle': 'Преміальний набір 3-4 пробники 5-10 мл',
  'cart.setText': 'Бажаєте додати парфумерний набір: 3-4 пробники 5-10 мл?',
  'cart.fopName': 'ФОП Козейчук Юлія Сергіївна',
  'cart.fopIban': 'UA363220010000026008360023887',
  'cart.fopTaxId': '3460701547',
  'cart.fopCard': '5408810041856260',
  'labels.custom': '',
  'labels.customSections': [],
  'labels.volume': '{число} мл',
  'labels.volumeSections': [],
  'labels.longevity': 'Стійкість {число} год',
  'labels.longevitySections': [],
  'labels.oils': '{число}% масел',
  'labels.oilsSections': [],
})

const LABELS_OF_THE_FOURTH_SITE: Record<string, SettingValue> = Object.freeze({
  'labels.longevity': 'Стійкість {число} годин',
  'labels.oils': '{число}% масла',
})

const SEEDED_SITE: Record<string, SettingValue> = Object.freeze({
  'home.visitors': { min: 803, max: 842 },
  'home.checkouts': { min: 58, max: 110 },
  'card.leftTop': { min: 7, max: 11 },
  'card.leftRegular': { min: 11, max: 17 },
  'card.orderedTop': { min: 5500, max: 8800 },
  'card.orderedRegular': { min: 3850, max: 4950 },
  'contacts.addresses': [
    { name: 'Головний офіс', line: 'м. Київ, вул. Болсуновська, 13–15' },
    { name: 'Склад Харків', line: 'просп. Аерокосмічний, 183А' },
    { name: 'Склад Одеса', line: 'вул. Василя Стуса, 2/1' },
    { name: 'Склад Дніпро', line: 'просп. Богдана Хмельницького, 122' },
  ],
  'cart.setPrice': 129,
  'description.oils': 40,
  'description.longevity': 24,
})

const SEEDED_SITE_0029: Record<string, SettingValue> = Object.freeze({
  'home.visitors': { min: 730, max: 765 },
  'home.checkouts': { min: 53, max: 100 },
  'card.leftTop': { min: 6, max: 10 },
  'card.leftRegular': { min: 10, max: 15 },
  'card.orderedTop': { min: 5000, max: 8000 },
  'card.orderedRegular': { min: 3500, max: 4500 },
  'contacts.addresses': [
    { name: 'Головний офіс', line: 'м. Київ БЦ Гулівер оф. 546' },
    { name: 'Склад Харків', line: 'Провулок Подільський 7' },
    { name: 'Склад Одеса', line: 'Проспект Лесі Українки 11' },
    { name: 'Склад Дніпро', line: 'Вул. Барикадна 15А' },
  ],
  'cart.setPrice': 128,
  'description.oils': 40,
  'description.longevity': 24,
})

const SEEDED_SITE_0030: Record<string, SettingValue> = Object.freeze({
  'home.visitors': { min: 1100, max: 1200 },
  'card.leftTop': { min: 6, max: 10 },
  'card.leftRegular': { min: 10, max: 15 },
  'card.orderedTop': { min: 40000, max: 50000 },
  'card.orderedRegular': { min: 20000, max: 30000 },
  'cart.setPrice': 127,
  'description.oils': 40,
  'description.longevity': 24,
})

const SEEDED_SITE_0031: Record<string, SettingValue> = Object.freeze({
  'home.visitors': { min: 432, max: 487 },
  'home.checkouts': { min: 53, max: 100 },
  'card.leftTop': { min: 4, max: 8 },
  'card.leftRegular': { min: 6, max: 13 },
  'card.orderedTop': { min: 5000, max: 8000 },
  'card.orderedRegular': { min: 3500, max: 4500 },
  'contacts.addresses': [
    { name: 'Склад Одеса', line: 'вул. Академічна, 18' },
    { name: 'Склад Львів', line: 'вул. Миколи Вороного, 2' },
    { name: 'Склад Київ', line: 'вул. Євгена Коновальця, 36-Е' },
    { name: 'Склад Полтава', line: 'вул. Шевченка, 11' },
    { name: 'Склад Харків', line: 'провулок Подільський, 7' },
    { name: 'Склад Дніпро', line: 'вул. Барикадна, 17' },
  ],
  'contacts.hours': 'Час роботи 10:00–20:00',
  'cart.setPrice': 126,
  'description.oils': 35,
  'description.longevity': 20,
})

const COPIED_KEYS_0036: readonly string[] = Object.freeze([
  'home.visitors',
  'home.checkouts',
  'card.leftTop',
  'card.leftRegular',
  'card.orderedTop',
  'card.orderedRegular',
  'description.oils',
  'description.longevity',
  'cart.setPrice',
])

const ADDRESSES_0036: SettingValue = Object.freeze([
  Object.freeze({ name: 'Головний офіс - Київ', line: 'Спортивна площа, 1-А, Київ' }),
  Object.freeze({ name: 'Склад - Харків', line: 'просп. Аерокосмічний, 183А, Харків' }),
  Object.freeze({ name: 'Склад - Одеса', line: 'Київське шосе, 8/1, Одеса' }),
  Object.freeze({ name: 'Склад - Дніпро', line: 'вул. Тернова, 3Б, Дніпро' }),
]) as unknown as SettingValue

const SEEDED_SITE_0034: Record<string, SettingValue> = Object.freeze({
  'home.visitors': { min: 925, max: 1100 },
  'home.checkouts': { min: 115, max: 135 },
  'card.leftTop': { min: 4, max: 8 },
  'card.leftRegular': { min: 6, max: 13 },
  'card.orderedTop': { min: 70000, max: 85000 },
  'card.orderedRegular': { min: 30000, max: 40000 },
  'card.watchingTop': { min: 20, max: 30 },
  'card.watchingRegular': { min: 5, max: 10 },
  'description.oils': 35,
  'description.longevity': 28,
  'contacts.addresses': [
    { name: 'Головний офіс', line: 'м. Київ БЦ Гулівер оф. 546' },
    { name: 'Склад Харків', line: 'Провулок Подільський 7' },
    { name: 'Склад Одеса', line: 'Проспект Лесі Українки 11' },
    { name: 'Склад Дніпро', line: 'Вул. Барикадна 15А' },
  ],
  'cart.setPrice': 129,
})

const PIXELS_OF_PARFUMER_FAMILY: Record<string, SettingValue> = Object.freeze({
  'pixels.gtm': ['GTM-WQQ4734Z'],
  'pixels.meta': ['1104238154433554'],
  'pixels.tiktok': ['DAHF0DRC77U250DBOL5G', 'DAP9T13C77U9P1Q6CHT0', 'DB92VAJC77U57RLA36NG'],
})

const PIXELS_OF_ONE_PARFUM_FAMILY: Record<string, SettingValue> = Object.freeze({
  'pixels.gtm': ['GTM-WQQ4734Z'],
  'pixels.meta': ['1104238154433554', '1413855910857120'],
  'pixels.tiktok': ['D9DT7KRC77UBS5FSGIBG', 'DAHF0DRC77U250DBOL5G'],
})

const HELPER_SEED: Record<string, SettingValue> = Object.freeze({
  'home.visitors': { min: 700, max: 900 },
  'home.checkouts': { min: 50, max: 60 },
  'card.leftTop': { min: 4, max: 8 },
  'card.leftRegular': { min: 6, max: 13 },
  'card.orderedTop': { min: 70000, max: 85000 },
  'card.orderedRegular': { min: 30000, max: 40000 },
  'contacts.addresses': [],
  'cart.setPrice': 135,
  'description.oils': 35,
  'description.longevity': 28,
})

let commonSnapshot: { id: number; value: SettingValue }[] = []
const cleanups: (() => Promise<void>)[] = []

beforeAll(async () => {
  commonSnapshot = await db
    .select({ id: siteSettings.id, value: siteSettings.value })
    .from(siteSettings)
    .where(isNull(siteSettings.siteId))
})

afterEach(async () => {
  for (const row of commonSnapshot) {
    await db.update(siteSettings).set({ value: row.value }).where(eq(siteSettings.id, row.id))
  }
})

afterAll(async () => {
  for (const cleanup of cleanups) {
    await cleanup()
  }
  await db.$client.end()
})

function uid() {
  return randomUUID().slice(0, 8)
}

function uniqueIp() {
  return `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`
}

async function makeAccount(isOwner: boolean) {
  const login = `u${uid()}`
  const result = await createAccount({ login, name: 'Влад', password: PASSWORD, isOwner })
  if (!result.ok) {
    throw new Error(`createAccount failed: ${JSON.stringify(result.problems)}`)
  }
  return login
}

async function makeActor(isOwner = false) {
  const login = await makeAccount(isOwner)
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

function get(token: string | undefined) {
  const headers: Record<string, string> = {}
  if (token !== undefined) {
    headers.Cookie = `admin_session=${token}`
  }
  return app.request('/admin/settings', { method: 'GET', headers })
}

function putRaw(token: string | undefined, raw: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token !== undefined) {
    headers.Cookie = `admin_session=${token}`
  }
  return app.request('/admin/settings', { method: 'PUT', headers, body: raw })
}

function put(token: string | undefined, changes: unknown) {
  return putRaw(token, JSON.stringify({ changes }))
}

async function settingsOf(token: string) {
  const res = await get(token)
  expect(res.status).toBe(200)
  return ((await res.json()) as { settings: Entry[] }).settings
}

async function saved(token: string, changes: Change[]) {
  const res = await put(token, changes)
  expect(res.status).toBe(200)
  return ((await res.json()) as { settings: Entry[] }).settings
}

function withSitesOnly(settings: Entry[], slugs: string[]) {
  return settings.map(e => ({
    ...e,
    sites: Object.fromEntries(Object.entries(e.sites).filter(([slug]) => slugs.includes(slug))),
  }))
}

function entryOf(settings: Entry[], key: string) {
  const entry = settings.find(e => e.key === key)
  if (!entry) {
    throw new Error(`no entry for ${key}`)
  }
  return entry
}

async function makeSite(overrides: Record<string, SettingValue> = {}) {
  const slug = `s${uid()}`
  const [row] = await db
    .insert(sites)
    .values({ slug, title: `Title ${slug}` })
    .returning()
  await seedSiteSettings(row!.id, overrides)
  return { id: row!.id, slug }
}

async function makeBareSite() {
  const slug = `s${uid()}`
  const [row] = await db
    .insert(sites)
    .values({ slug, title: `Title ${slug}` })
    .returning()
  return { id: row!.id, slug }
}

async function setOwn(siteId: number, key: string, value: SettingValue) {
  await db.insert(siteSettings).values({ key, siteId, value })
}

async function setCommon(key: string, value: SettingValue) {
  await db
    .update(siteSettings)
    .set({ value })
    .where(and(eq(siteSettings.key, key), isNull(siteSettings.siteId)))
}

async function commonOf(key: string) {
  const [row] = await db
    .select({ value: siteSettings.value })
    .from(siteSettings)
    .where(and(eq(siteSettings.key, key), isNull(siteSettings.siteId)))
  return row!.value
}

async function commonRowsOf(keys: string[]) {
  return sortedByKey(
    await db
      .select({ key: siteSettings.key, value: siteSettings.value })
      .from(siteSettings)
      .where(and(isNull(siteSettings.siteId), inArray(siteSettings.key, keys)))
  )
}

async function ownRows(siteId: number) {
  return sortedByKey(
    await db
      .select({ key: siteSettings.key, value: siteSettings.value })
      .from(siteSettings)
      .where(eq(siteSettings.siteId, siteId))
  )
}

function seededRows(overrides: Record<string, SettingValue> = {}) {
  return sortedByKey(Object.entries({ ...HELPER_SEED, ...overrides }).map(([key, value]) => ({ key, value })))
}

async function journalOf(login: string) {
  return db
    .select({
      action: adminJournal.action,
      scope: adminJournal.scope,
      siteId: adminJournal.siteId,
      products: adminJournal.products,
    })
    .from(adminJournal)
    .where(eq(adminJournal.login, login))
    .orderBy(asc(adminJournal.id))
}

type JournalChange = { scope?: string; field: string; before?: string; after?: string }

async function journalWithChanges(login: string) {
  const result = await db.execute(
    sql`select action, scope, site_id as "siteId", products, changes from admin_journal where login = ${login} order by id`
  )
  const raw = result as unknown as {
    rows?: { action: string; scope: string; siteId: number | null; products: unknown[]; changes: JournalChange[] }[]
  } & { action: string; scope: string; siteId: number | null; products: unknown[]; changes: JournalChange[] }[]
  return [...(raw.rows ?? raw)]
}

function sortedByKey<T extends { key: string }>(rows: T[]) {
  return [...rows].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
}

// AT-10 goes first: it reads the migrated state before any test of this file edits it

async function migrationSiteIds() {
  const rows = await db.select({ id: sites.id }).from(sites).orderBy(asc(sites.id)).limit(2)
  return rows.map(r => r.id)
}

async function firstSiteIds(count: number) {
  const rows = await db.select({ id: sites.id }).from(sites).orderBy(asc(sites.id)).limit(count)
  return rows.map(r => r.id)
}

function asRows(values: Record<string, SettingValue>) {
  return sortedByKey(Object.entries(values).map(([key, value]) => ({ key, value })))
}

test('AT-10 the migrations seed twenty-two common rows and no common row of a site key', async () => {
  const common = await db
    .select({ key: siteSettings.key, value: siteSettings.value })
    .from(siteSettings)
    .where(isNull(siteSettings.siteId))

  expect(sortedByKey(common)).toEqual(asRows(SEEDED_COMMON))
})

test('AT-10 the first migration site has the ten seeded own rows and nothing else', async () => {
  const [first] = await migrationSiteIds()

  expect(await ownRows(first!)).toEqual(asRows({ ...SEEDED_SITE, ...PIXELS_OF_PARFUMER_FAMILY }))
})

test('AT-10 the second migration site has the ten rows of the 0029 table and nothing else', async () => {
  const ids = await migrationSiteIds()

  expect(ids).toHaveLength(2)
  expect(await ownRows(ids[1]!)).toEqual(asRows({ ...SEEDED_SITE_0029, ...PIXELS_OF_PARFUMER_FAMILY }))
})

test('AT-10 the third migration site has the eight rows of the 0030 table and nothing else', async () => {
  const ids = await firstSiteIds(5)

  expect(ids).toHaveLength(5)
  expect(await ownRows(ids[2]!)).toEqual(asRows({ ...SEEDED_SITE_0030, ...PIXELS_OF_PARFUMER_FAMILY }))
})

test('AT-10 the fourth migration site has the eleven rows of the 0031 table, the number 5 of sale.timerMinutes and its two own label rows, nothing else', async () => {
  const ids = await firstSiteIds(5)

  expect(ids).toHaveLength(5)
  expect(await ownRows(ids[3]!)).toEqual(
    asRows({
      ...SEEDED_SITE_0031,
      'sale.timerMinutes': 5,
      ...LABELS_OF_THE_FOURTH_SITE,
      ...PIXELS_OF_PARFUMER_FAMILY,
    })
  )
})

test('AT-10 the fifth migration site has the twelve rows of the 0034 table and nothing else', async () => {
  const ids = await firstSiteIds(5)

  expect(ids).toHaveLength(5)
  expect(await ownRows(ids[4]!)).toEqual(asRows({ ...SEEDED_SITE_0034, ...PIXELS_OF_ONE_PARFUM_FAMILY }))
})

test('AT-10 the sixth migration site has the nine rows of the first site and its own four addresses, nothing else', async () => {
  const ids = await firstSiteIds(6)

  expect(ids).toHaveLength(6)
  const firstRows = await ownRows(ids[0]!)
  const copied = firstRows.filter(row => COPIED_KEYS_0036.includes(row.key))
  expect(copied).toHaveLength(9)
  expect(copied).toContainEqual({ key: 'cart.setPrice', value: 129 })
  expect(await ownRows(ids[5]!)).toEqual(
    sortedByKey([
      ...copied,
      { key: 'contacts.addresses', value: ADDRESSES_0036 },
      ...Object.entries(PIXELS_OF_ONE_PARFUM_FAMILY).map(([key, value]) => ({ key, value })),
    ])
  )
})

test('AT-10 no row of the removed key card.watchingOn exists, common or own', async () => {
  const removed = await db
    .select({ id: siteSettings.id })
    .from(siteSettings)
    .where(eq(siteSettings.key, 'card.watchingOn'))

  expect(removed).toEqual([])
})

// AT-1

test('AT-1 a manager reads the settings', async () => {
  const mgr = await makeActor(false)

  const res = await get(mgr.token)

  expect(res.status).toBe(200)
  const body = (await res.json()) as { settings: Entry[] }
  expect(body.settings).toHaveLength(SETTINGS.length - PIXEL_KEYS.length)
})

test('AT-1 an owner reads the settings', async () => {
  const own = await makeActor(true)

  const res = await get(own.token)

  expect(res.status).toBe(200)
})

test('AT-1 a manager saves a value', async () => {
  const mgr = await makeActor(false)
  const a = await makeSite({ 'home.visitors': R2 })

  const res = await put(mgr.token, [{ key: 'home.visitors', site: a.slug, value: R1 }])

  expect(res.status).toBe(200)
  expect(await ownRows(a.id)).toEqual(seededRows({ 'home.visitors': R1 }))
})

test('AT-1 both routes without a session answer 401 and PUT writes nothing', async () => {
  const a = await makeSite({ 'home.visitors': R2 })

  const getRes = await get(undefined)
  const putRes = await put(undefined, [{ key: 'home.visitors', site: a.slug, value: R1 }])

  expect(getRes.status).toBe(401)
  expect(await getRes.json()).toEqual({ error: 'unauthorized' })
  expect(putRes.status).toBe(401)
  expect(await putRes.json()).toEqual({ error: 'unauthorized' })
  expect(await ownRows(a.id)).toEqual(seededRows({ 'home.visitors': R2 }))
})

// AT-2

test('AT-2 GET lists an entry per registry key in registry order, a site only where it has a row, a site key has no common', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'home.visitors': R1, 'contacts.hours': H1, 'card.watchingTop': R1 })
  const b = await makeSite({ 'home.visitors': R2 })
  const hoursCommon = await commonOf('contacts.hours')

  const settings = await settingsOf(mgr.token)

  expect(settings.map(e => e.key)).toEqual(
    SETTINGS.map(s => s.key).filter(key => !(PIXEL_KEYS as readonly string[]).includes(key))
  )
  const hours = entryOf(settings, 'contacts.hours')
  expect(hours.common).toBe(hoursCommon)
  expect(hours.sites[a.slug]).toBe(H1)
  expect(hours.sites[b.slug]).toBeUndefined()
  const visitors = entryOf(settings, 'home.visitors')
  expect(visitors.common).toBeNull()
  expect(visitors.sites[a.slug]).toEqual(R1)
  expect(visitors.sites[b.slug]).toEqual(R2)
  const watching = entryOf(settings, 'card.watchingTop')
  expect(watching.common).toBeNull()
  expect(watching.sites[a.slug]).toEqual(R1)
  expect(watching.sites[b.slug]).toBeUndefined()
  const bottle = entryOf(settings, 'cart.bottleFee')
  expect(bottle.common).toBe(11)
  expect(bottle.sites).toEqual({})
})

test('AT-2 rows outside the place of their key are not shown', async () => {
  const mgr = await makeActor()
  const a = await makeSite()
  await setOwn(a.id, 'cart.bottleFee', 99)
  await db.insert(siteSettings).values({ key: 'home.visitors', siteId: null, value: R2 })

  try {
    const settings = await settingsOf(mgr.token)

    const bottle = entryOf(settings, 'cart.bottleFee')
    expect(bottle.sites).toEqual({})
    expect(bottle.common).toBe(11)
    expect(entryOf(settings, 'home.visitors').common).toBeNull()
  } finally {
    await db.delete(siteSettings).where(and(isNull(siteSettings.siteId), eq(siteSettings.key, 'home.visitors')))
  }
})

test('AT-2 a site without the values of the site keys is not an error and is in no entry', async () => {
  const mgr = await makeActor()
  const c = await makeBareSite()

  const settings = await settingsOf(mgr.token)

  expect(settings.filter(e => c.slug in e.sites)).toEqual([])
})

// AT-3

test('AT-3 an own value of a both key sets only that site and that key', async () => {
  const mgr = await makeActor()
  const a = await makeSite()
  const b = await makeSite()
  const before = await settingsOf(mgr.token)

  const after = await saved(mgr.token, [{ key: 'contacts.hours', site: a.slug, value: H1 }])

  const hours = entryOf(after, 'contacts.hours')
  expect(after.filter(e => e.key !== 'contacts.hours')).toHaveLength(46)
  expect(hours.sites[a.slug]).toBe(H1)
  expect(hours.sites[b.slug]).toBeUndefined()
  expect(hours.common).toEqual(entryOf(before, 'contacts.hours').common)
  const mine = [a.slug, b.slug]
  expect(withSitesOnly(after, mine).filter(e => e.key !== 'contacts.hours')).toEqual(
    withSitesOnly(before, mine).filter(e => e.key !== 'contacts.hours')
  )
})

test('AT-3 a common value of a both key leaves the own value of a site alone', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'contacts.hours': H1 })

  const after = await saved(mgr.token, [{ key: 'contacts.hours', site: null, value: H2 }])

  const hours = entryOf(after, 'contacts.hours')
  expect(hours.common).toBe(H2)
  expect(hours.sites[a.slug]).toBe(H1)
})

test('AT-3 the only value of a common key is set with site null and its sites stay empty', async () => {
  const mgr = await makeActor()

  const after = await saved(mgr.token, [{ key: 'cart.bottleFee', site: null, value: 12 }])

  const bottle = entryOf(after, 'cart.bottleFee')
  expect(bottle.common).toBe(12)
  expect(bottle.sites).toEqual({})
  expect(await commonOf('cart.bottleFee')).toBe(12)
})

test('AT-3 several changes in one request are all applied and the response equals GET', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'home.visitors': R1 })
  const b = await makeSite({ 'home.checkouts': R1 })

  const after = await saved(mgr.token, [
    { key: 'home.visitors', site: a.slug, value: R2 },
    { key: 'home.checkouts', site: b.slug, value: R2 },
  ])

  expect(entryOf(after, 'home.visitors').sites[a.slug]).toEqual(R2)
  expect(entryOf(after, 'home.visitors').sites[b.slug]).toEqual({ min: 700, max: 900 })
  expect(entryOf(after, 'home.checkouts').sites[b.slug]).toEqual(R2)
  expect(entryOf(after, 'home.checkouts').sites[a.slug]).toEqual({ min: 50, max: 60 })
  expect(withSitesOnly(await settingsOf(mgr.token), [a.slug, b.slug])).toEqual(withSitesOnly(after, [a.slug, b.slug]))
})

// AT-4

test('AT-4 a null value with a slug removes the own value of a both key and journals the return', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'contacts.hours': H1 })

  const after = await saved(mgr.token, [{ key: 'contacts.hours', site: a.slug, value: null }])

  expect(entryOf(after, 'contacts.hours').sites[a.slug]).toBeUndefined()
  expect(await ownRows(a.id)).toEqual(seededRows())
  expect(await journalOf(mgr.login)).toEqual([
    { action: 'Вернул "Часы работы" к общему, было Пн-Пт 9-18', scope: 'site', siteId: a.id, products: [] },
  ])
})

test('AT-4 returning a site without its own value is 200 and does nothing', async () => {
  const mgr = await makeActor()
  const a = await makeSite()
  const before = await settingsOf(mgr.token)

  const after = await saved(mgr.token, [{ key: 'contacts.hours', site: a.slug, value: null }])

  expect(withSitesOnly(after, [a.slug])).toEqual(withSitesOnly(before, [a.slug]))
  expect(await journalOf(mgr.login)).toEqual([])
})

test('AT-4 a null value for the common value is invalid_request', async () => {
  const mgr = await makeActor()
  const before = await commonOf('contacts.hours')

  const res = await put(mgr.token, [{ key: 'contacts.hours', site: null, value: null }])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(await commonOf('contacts.hours')).toEqual(before)
})

// AT-22

test.each([
  {
    name: 'cart.bottleFee of a site',
    change: (slug: string): Change => ({ key: 'cart.bottleFee', site: slug, value: 12 }),
  },
  {
    name: 'a return of contacts.viber of a site',
    change: (slug: string): Change => ({ key: 'contacts.viber', site: slug, value: null }),
  },
])('AT-22 $name is invalid_request, a common key has no row of a site', async ({ change }) => {
  const mgr = await makeActor()
  const a = await makeSite()
  const common = await commonRowsOf(Object.keys(SEEDED_COMMON))

  const res = await put(mgr.token, [change(a.slug)])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(await ownRows(a.id)).toEqual(seededRows())
  expect(await commonRowsOf(Object.keys(SEEDED_COMMON))).toEqual(common)
  expect(await journalOf(mgr.login)).toEqual([])
})

test('AT-22 a null common value of a common key is invalid_request and the row stays', async () => {
  const mgr = await makeActor()

  const res = await put(mgr.token, [{ key: 'cart.bottleFee', site: null, value: null }])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(await commonOf('cart.bottleFee')).toBe(11)
})

test('AT-22 a common value of a site key is invalid_request and no common row appears', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'home.visitors': R1 })

  const res = await put(mgr.token, [{ key: 'home.visitors', site: null, value: R2 }])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  const common = await db
    .select({ id: siteSettings.id })
    .from(siteSettings)
    .where(and(isNull(siteSettings.siteId), eq(siteSettings.key, 'home.visitors')))
  expect(common).toEqual([])
  expect(await ownRows(a.id)).toEqual(seededRows({ 'home.visitors': R1 }))
})

test('AT-22 a return of a site key to common is invalid_request and the value stays', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'cart.setPrice': 135 })

  const res = await put(mgr.token, [{ key: 'cart.setPrice', site: a.slug, value: null }])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(await ownRows(a.id)).toEqual(seededRows({ 'cart.setPrice': 135 }))
})

test('AT-22 a site key for a site that has no value of it is invalid_request and no row is created', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'card.watchingTop': R1 })
  const b = await makeSite()

  const res = await put(mgr.token, [{ key: 'card.watchingTop', site: b.slug, value: R2 }])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(await ownRows(b.id)).toEqual(seededRows())
  expect(await ownRows(a.id)).toEqual(seededRows({ 'card.watchingTop': R1 }))
})

test('AT-22 a required site key is not created for a site without seeded values either', async () => {
  const mgr = await makeActor()
  const c = await makeBareSite()

  const res = await put(mgr.token, [{ key: 'cart.setPrice', site: c.slug, value: 140 }])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(await ownRows(c.id)).toEqual([])
})

test('AT-22 a valid change next to a change outside the place writes nothing and journals nothing', async () => {
  const mgr = await makeActor()
  const a = await makeSite()
  const b = await makeSite()

  const res = await put(mgr.token, [
    { key: 'contacts.hours', site: a.slug, value: H1 },
    { key: 'card.watchingTop', site: b.slug, value: R2 },
  ])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(await ownRows(a.id)).toEqual(seededRows())
  expect(await journalOf(mgr.login)).toEqual([])
})

test('AT-22 a change outside the place wins over a wrong value of another change of the same request', async () => {
  const mgr = await makeActor()
  const a = await makeSite()
  const b = await makeSite()

  const res = await put(mgr.token, [
    { key: 'home.visitors', site: a.slug, value: { min: 9, max: 3 } },
    { key: 'card.watchingTop', site: b.slug, value: R2 },
  ])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
})

// AT-5

test('AT-5 one wrong value rejects the whole request with the problem of that value only', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'home.visitors': R1 })

  const res = await put(mgr.token, [
    { key: 'home.visitors', site: a.slug, value: { min: 50, max: 60 } },
    { key: 'card.leftTop', site: a.slug, value: { min: 9, max: 3 } },
  ])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_settings',
    problems: [{ key: 'card.leftTop', site: a.slug, problem: 'min_above_max' }],
  })
  expect(await ownRows(a.id)).toEqual(seededRows({ 'home.visitors': R1 }))
  expect(await journalOf(mgr.login)).toEqual([])
})

test('AT-5 every wrong value is listed in request order with its own problem', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'card.watchingTop': R1 })
  const b = await makeSite()
  const packingBefore = await commonOf('cart.packingFee')

  const res = await put(mgr.token, [
    { key: 'cart.packingFee', site: null, value: 0 },
    { key: 'card.watchingTop', site: a.slug, value: 'false' },
    { key: 'card.leftTop', site: b.slug, value: { min: 0, max: 0 } },
  ])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_settings',
    problems: [
      { key: 'cart.packingFee', site: null, problem: 'not_positive' },
      { key: 'card.watchingTop', site: a.slug, problem: 'type' },
      { key: 'card.leftTop', site: b.slug, problem: 'not_positive' },
    ],
  })
  expect(await commonOf('cart.packingFee')).toEqual(packingBefore)
  expect(await ownRows(a.id)).toEqual(seededRows({ 'card.watchingTop': R1 }))
  expect(await ownRows(b.id)).toEqual(seededRows())
  expect(await journalOf(mgr.login)).toEqual([])
})

// AT-6

const BAD_REQUESTS: { name: string; raw: (a: string) => string }[] = [
  { name: 'body is not JSON', raw: () => 'не json' },
  { name: 'body is an empty object', raw: () => '{}' },
  { name: 'changes is an empty array', raw: () => JSON.stringify({ changes: [] }) },
  { name: 'changes is not an array', raw: () => JSON.stringify({ changes: 5 }) },
  {
    name: 'a change without site',
    raw: () => JSON.stringify({ changes: [{ key: 'home.visitors', value: R1 }] }),
  },
  {
    name: 'a change without value',
    raw: a => JSON.stringify({ changes: [{ key: 'home.visitors', site: a }] }),
  },
  {
    name: 'a change without key',
    raw: a => JSON.stringify({ changes: [{ site: a, value: R1 }] }),
  },
  {
    name: 'a key outside the registry',
    raw: a => JSON.stringify({ changes: [{ key: 'home.nothing', site: a, value: R1 }] }),
  },
  {
    name: 'a key that every object has',
    raw: a => JSON.stringify({ changes: [{ key: 'constructor', site: a, value: R1 }] }),
  },
  {
    name: 'the removed key card.watchingOn',
    raw: a => JSON.stringify({ changes: [{ key: 'card.watchingOn', site: a, value: false }] }),
  },
  {
    name: 'an unknown site slug',
    raw: () => JSON.stringify({ changes: [{ key: 'contacts.hours', site: 'ghost', value: H1 }] }),
  },
  {
    name: 'the same key and site twice with equal values',
    raw: a =>
      JSON.stringify({
        changes: [
          { key: 'home.visitors', site: a, value: R1 },
          { key: 'home.visitors', site: a, value: R1 },
        ],
      }),
  },
  {
    name: 'an extra field in a change',
    raw: a => JSON.stringify({ changes: [{ key: 'home.visitors', site: a, value: R1, extra: 1 }] }),
  },
  {
    name: 'a valid change next to one with an unknown key',
    raw: a =>
      JSON.stringify({
        changes: [
          { key: 'home.visitors', site: a, value: R1 },
          { key: 'home.nothing', site: a, value: R1 },
        ],
      }),
  },
]

test.each(BAD_REQUESTS)('AT-6 $name is invalid_request and nothing is written', async ({ raw }) => {
  const mgr = await makeActor()
  const a = await makeSite()
  const common = await commonRowsOf(Object.keys(SEEDED_COMMON))

  const res = await putRaw(mgr.token, raw(a.slug))

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(await ownRows(a.id)).toEqual(seededRows())
  expect(await commonRowsOf(Object.keys(SEEDED_COMMON))).toEqual(common)
  expect(await journalOf(mgr.login)).toEqual([])
})

// AT-7

test('AT-7 saving the value an own cell already holds is 200 and not journaled', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'home.visitors': R1 })

  const after = await saved(mgr.token, [{ key: 'home.visitors', site: a.slug, value: R1 }])

  expect(entryOf(after, 'home.visitors').sites[a.slug]).toEqual(R1)
  expect(await journalOf(mgr.login)).toEqual([])
})

test('AT-7 an own value of a both key equal to the common one is stored as own and journaled', async () => {
  const mgr = await makeActor()
  const a = await makeSite()
  await setCommon('contacts.hours', H2)

  const after = await saved(mgr.token, [{ key: 'contacts.hours', site: a.slug, value: H2 }])

  expect(entryOf(after, 'contacts.hours').sites[a.slug]).toBe(H2)
  expect(await ownRows(a.id)).toEqual(sortedByKey([...seededRows(), { key: 'contacts.hours', value: H2 }]))
  expect(await journalOf(mgr.login)).toEqual([
    { action: 'Поменял "Часы работы" с Пн-Сб 10-19 на Пн-Сб 10-19', scope: 'site', siteId: a.id, products: [] },
  ])
})

test('AT-7 saving the common value it already has is 200 and not journaled', async () => {
  const mgr = await makeActor()
  await setCommon('contacts.hours', H2)

  const after = await saved(mgr.token, [{ key: 'contacts.hours', site: null, value: H2 }])

  expect(entryOf(after, 'contacts.hours').common).toBe(H2)
  expect(await journalOf(mgr.login)).toEqual([])
})

test('AT-7 only the changed value of a mixed request is journaled', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'home.visitors': R1 })

  await saved(mgr.token, [
    { key: 'home.visitors', site: a.slug, value: R1 },
    { key: 'home.checkouts', site: a.slug, value: R2 },
  ])

  const journal = await journalOf(mgr.login)
  expect(journal.map(e => e.action)).toEqual([expect.stringContaining('"Зараз оформлюють"')])
})

// AT-8

test('AT-8 an own value change of a site key is one site journal entry without products', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'home.visitors': R1 })

  await saved(mgr.token, [{ key: 'home.visitors', site: a.slug, value: R2 }])

  expect(await journalWithChanges(mgr.login)).toEqual([
    { action: 'Поменял "Зараз на сайті" с 10-20 на 30-40', scope: 'site', siteId: a.id, products: [], changes: [] },
  ])
})

test('AT-8 a return to the common value is one entry with the discarded own value and no changes', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'contacts.hours': H2 })

  await saved(mgr.token, [{ key: 'contacts.hours', site: a.slug, value: null }])

  expect(await journalWithChanges(mgr.login)).toEqual([
    {
      action: 'Вернул "Часы работы" к общему, было Пн-Сб 10-19',
      scope: 'site',
      siteId: a.id,
      products: [],
      changes: [],
    },
  ])
})

test('AT-8 a text longer than 60 characters goes to the changes of the entry and not into the action', async () => {
  const mgr = await makeActor()
  const previous = (await commonOf('cart.setText')) as string
  const longText = 'я'.repeat(61)

  await saved(mgr.token, [{ key: 'cart.setText', site: null, value: longText }])

  expect(await journalWithChanges(mgr.login)).toEqual([
    {
      action: 'Поменял "Текст набора у галочки"',
      scope: 'common',
      siteId: null,
      products: [],
      changes: [{ field: 'Текст набора у галочки', before: previous, after: longText }],
    },
  ])
})

test('AT-8 the previous value of a site without its own both value is the common one', async () => {
  const mgr = await makeActor()
  const a = await makeSite()
  await setCommon('contacts.hours', H1)

  await saved(mgr.token, [{ key: 'contacts.hours', site: a.slug, value: H2 }])

  expect(await journalOf(mgr.login)).toEqual([
    { action: 'Поменял "Часы работы" с Пн-Пт 9-18 на Пн-Сб 10-19', scope: 'site', siteId: a.id, products: [] },
  ])
})

test('AT-8 a common value change is a common journal entry without a site', async () => {
  const mgr = await makeActor()
  await setCommon('cart.packingFee', 23)

  await saved(mgr.token, [{ key: 'cart.packingFee', site: null, value: 25 }])

  expect(await journalOf(mgr.login)).toEqual([
    { action: 'Поменял "Упаковка, сбор за заказ" с 23 на 25', scope: 'common', siteId: null, products: [] },
  ])
})

test('AT-8 a request with three changes gives three entries in request order, each old value taken from before the save', async () => {
  const mgr = await makeActor()
  const a = await makeSite()
  const b = await makeSite()
  await setCommon('contacts.hours', H1)

  await saved(mgr.token, [
    { key: 'contacts.hours', site: null, value: H2 },
    { key: 'contacts.hours', site: a.slug, value: 'Пн-Нд 8-20' },
    { key: 'card.leftRegular', site: b.slug, value: { min: 5, max: 6 } },
  ])

  expect(await journalOf(mgr.login)).toEqual([
    { action: 'Поменял "Часы работы" с Пн-Пт 9-18 на Пн-Сб 10-19', scope: 'common', siteId: null, products: [] },
    { action: 'Поменял "Часы работы" с Пн-Пт 9-18 на Пн-Нд 8-20', scope: 'site', siteId: a.id, products: [] },
    { action: 'Поменял "Залишилось, остальные" с 6-13 на 5-6', scope: 'site', siteId: b.id, products: [] },
  ])
})

test('AT-8 a failed journal write leaves no settings changes behind', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'home.visitors': R2 })
  const name = `no_journal_${uid()}`
  cleanups.push(async () => {
    await db.execute(sql.raw(`alter table admin_journal drop constraint if exists ${name}`))
  })
  await db.execute(
    sql.raw(`alter table admin_journal add constraint ${name} check (login <> '${mgr.login}') not valid`)
  )
  const packingBefore = await commonOf('cart.packingFee')

  const res = await put(mgr.token, [
    { key: 'cart.packingFee', site: null, value: 77 },
    { key: 'home.visitors', site: a.slug, value: R1 },
  ])

  expect(res.status).toBe(500)
  expect(await commonOf('cart.packingFee')).toEqual(packingBefore)
  expect(await ownRows(a.id)).toEqual(seededRows({ 'home.visitors': R2 }))
})

// AT-9

test('AT-9 a second common row of the same key is rejected', async () => {
  await expect(db.insert(siteSettings).values({ key: 'contacts.hours', siteId: null, value: H1 })).rejects.toThrow()

  const rows = await db
    .select({ id: siteSettings.id })
    .from(siteSettings)
    .where(and(eq(siteSettings.key, 'contacts.hours'), isNull(siteSettings.siteId)))
  expect(rows).toHaveLength(1)
})

test('AT-9 a second row of the same key for one site is rejected', async () => {
  const a = await makeSite({ 'home.visitors': R1 })

  await expect(setOwn(a.id, 'home.visitors', R2)).rejects.toThrow()

  expect(await ownRows(a.id)).toEqual(seededRows({ 'home.visitors': R1 }))
})

test('AT-9 deleting a site deletes its settings rows and keeps the rows of another site', async () => {
  const a = await makeSite({ 'home.visitors': R1 })
  const b = await makeSite({ 'home.visitors': R2 })

  await db.delete(sites).where(eq(sites.id, a.id))

  expect(await ownRows(a.id)).toEqual([])
  expect(await ownRows(b.id)).toEqual(seededRows({ 'home.visitors': R2 }))
})

// AT-11, AT-12

const X: Address = Object.freeze({ name: 'Офіс X', line: 'вул. Перша, 1' })
const Y: Address = Object.freeze({ name: 'Склад Y', line: 'вул. Друга, 2' })
const Z: Address = Object.freeze({ name: 'Склад Z', line: 'вул. Третя, 3' })

test('AT-11 an empty common second phone is a value, the row stays and the journal reads пусто', async () => {
  const mgr = await makeActor()
  await setCommon('contacts.phone2', '+380501112233')

  const after = await saved(mgr.token, [{ key: 'contacts.phone2', site: null, value: '' }])

  const phone2 = entryOf(after, 'contacts.phone2')
  expect(phone2.common).toBe('')
  expect(phone2.sites).toEqual({ limans: '+38 063 878 81 35' })
  expect(await commonRowsOf(['contacts.phone2'])).toEqual([{ key: 'contacts.phone2', value: '' }])
  expect(await journalOf(mgr.login)).toEqual([
    { action: 'Поменял "Телефон 2" с +380501112233 на пусто', scope: 'common', siteId: null, products: [] },
  ])
})

test('AT-11 an address list is stored in the sent order with name and line untouched', async () => {
  const mgr = await makeActor()
  const a = await makeSite()

  await saved(mgr.token, [{ key: 'contacts.addresses', site: a.slug, value: [X, Y, Z] }])

  expect(entryOf(await settingsOf(mgr.token), 'contacts.addresses').sites[a.slug]).toEqual([X, Y, Z])
  expect(await ownRows(a.id)).toEqual(seededRows({ 'contacts.addresses': [X, Y, Z] }))
})

test('AT-11 an empty address list is an own value, not an absent one, and the row stays', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'contacts.addresses': [X] })

  const after = await saved(mgr.token, [{ key: 'contacts.addresses', site: a.slug, value: [] }])

  expect(entryOf(after, 'contacts.addresses').sites[a.slug]).toEqual([])
  expect(await ownRows(a.id)).toEqual(seededRows({ 'contacts.addresses': [] }))
  expect(await journalWithChanges(mgr.login)).toEqual([
    {
      action: 'Поменял "Адреса"',
      scope: 'site',
      siteId: a.id,
      products: [],
      changes: [{ field: X.name, before: X.line }],
    },
  ])
})

test.each([
  { name: 'the common second phone', change: (): Change => ({ key: 'contacts.phone2', site: null, value: null }) },
  {
    name: 'the addresses of a site',
    change: (slug: string): Change => ({ key: 'contacts.addresses', site: slug, value: null }),
  },
])('AT-11 a null value for $name is invalid_request', async ({ change }) => {
  const mgr = await makeActor()
  const a = await makeSite({ 'contacts.addresses': [X] })
  const phoneBefore = await commonOf('contacts.phone2')

  const res = await put(mgr.token, [change(a.slug)])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(await commonOf('contacts.phone2')).toEqual(phoneBefore)
  expect(await ownRows(a.id)).toEqual(seededRows({ 'contacts.addresses': [X] }))
})

test('AT-11 a phone with a space at the edge is refused as it is, the route does not trim', async () => {
  const mgr = await makeActor()
  const phoneBefore = await commonOf('contacts.phone1')

  const res = await put(mgr.token, [{ key: 'contacts.phone1', site: null, value: ' +380635818420' }])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_settings',
    problems: [{ key: 'contacts.phone1', site: null, problem: 'format' }],
  })
  expect(await commonOf('contacts.phone1')).toEqual(phoneBefore)
})

test('AT-11 problems of an address list and of an empty hours text come in request order', async () => {
  const mgr = await makeActor()
  const a = await makeSite()
  const b = await makeSite()

  const res = await put(mgr.token, [
    { key: 'contacts.addresses', site: a.slug, value: [X, { name: X.name, line: 'інша' }] },
    { key: 'contacts.hours', site: b.slug, value: '' },
  ])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_settings',
    problems: [
      { key: 'contacts.addresses', site: a.slug, problem: 'duplicate' },
      { key: 'contacts.hours', site: b.slug, problem: 'empty' },
    ],
  })
  expect(await ownRows(a.id)).toEqual(seededRows())
  expect(await ownRows(b.id)).toEqual(seededRows())
})

test('AT-12 saving the same address list is 200 and not journaled', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'contacts.addresses': [X, Y] })

  await saved(mgr.token, [{ key: 'contacts.addresses', site: a.slug, value: [X, Y] }])

  expect(await journalOf(mgr.login)).toEqual([])
})

test('AT-12 swapping two addresses is a change and the journal shows both orders', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'contacts.addresses': [X, Y] })

  const after = await saved(mgr.token, [{ key: 'contacts.addresses', site: a.slug, value: [Y, X] }])

  expect(entryOf(after, 'contacts.addresses').sites[a.slug]).toEqual([Y, X])
  expect(await journalWithChanges(mgr.login)).toEqual([
    {
      action: 'Поменял "Адреса"',
      scope: 'site',
      siteId: a.id,
      products: [],
      changes: [{ field: 'порядок', before: `${X.name}, ${Y.name}`, after: `${Y.name}, ${X.name}` }],
    },
  ])
})

test('AT-12 saving the same hours text of a site is 200 and not journaled', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'contacts.hours': H1 })

  await saved(mgr.token, [{ key: 'contacts.hours', site: a.slug, value: H1 }])

  expect(await journalOf(mgr.login)).toEqual([])
})

// AT-13

test('AT-13 a set price is stored as a number for one site, the other site and the common value are untouched, the journal has the number', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'cart.setPrice': 135 })
  const b = await makeSite({ 'cart.setPrice': 135 })

  const after = await saved(mgr.token, [{ key: 'cart.setPrice', site: a.slug, value: 140 }])

  const price = entryOf(after, 'cart.setPrice')
  expect(price.sites[a.slug]).toBe(140)
  expect(price.sites[b.slug]).toBe(135)
  expect(price.common).toBeNull()
  expect(await journalOf(mgr.login)).toEqual([
    {
      action: 'Поменял "Парфюмерный набор, цена" с 135 на 140',
      scope: 'site',
      siteId: a.id,
      products: [],
    },
  ])
})

test('AT-13 a string set price is type and nothing is written', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'cart.setPrice': 135 })

  const res = await put(mgr.token, [{ key: 'cart.setPrice', site: a.slug, value: '135' }])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_settings',
    problems: [{ key: 'cart.setPrice', site: a.slug, problem: 'type' }],
  })
  expect(await ownRows(a.id)).toEqual(seededRows({ 'cart.setPrice': 135 }))
})

test('AT-13 a manager changes the set price', async () => {
  const mgr = await makeActor(false)
  const a = await makeSite({ 'cart.setPrice': 135 })

  const res = await put(mgr.token, [{ key: 'cart.setPrice', site: a.slug, value: 141 }])

  expect(res.status).toBe(200)
})

test('AT-13 saving the set price a site already has is 200 and not journaled', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'cart.setPrice': 135 })

  await saved(mgr.token, [{ key: 'cart.setPrice', site: a.slug, value: 135 }])

  expect(await journalOf(mgr.login)).toEqual([])
})

// AT-23

test('AT-23 the timer minutes are stored as a number, the entry has no common value and the journal has the site scope', async () => {
  const own = await makeActor(true)
  const a = await makeSite({ 'sale.timerMinutes': 5 })

  const after = await saved(own.token, [{ key: 'sale.timerMinutes', site: a.slug, value: 10 }])

  const entry = entryOf(after, 'sale.timerMinutes')
  expect(entry.common).toBeNull()
  expect(entry.sites[a.slug]).toBe(10)
  expect((await ownRows(a.id)).find(row => row.key === 'sale.timerMinutes')).toEqual({
    key: 'sale.timerMinutes',
    value: 10,
  })
  expect(await journalOf(own.login)).toEqual([
    {
      action: 'Поменял "Супер скидка, минут на таймере" с 5 на 10',
      scope: 'site',
      siteId: a.id,
      products: [],
    },
  ])
})

test('AT-23 a string value of the timer minutes is type and the stored number stays', async () => {
  const own = await makeActor(true)
  const a = await makeSite({ 'sale.timerMinutes': 5 })

  const res = await put(own.token, [{ key: 'sale.timerMinutes', site: a.slug, value: '10' }])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_settings',
    problems: [{ key: 'sale.timerMinutes', site: a.slug, problem: 'type' }],
  })
  expect((await ownRows(a.id)).find(row => row.key === 'sale.timerMinutes')?.value).toBe(5)
})

test('AT-23 a manager changes the timer minutes', async () => {
  const mgr = await makeActor(false)
  const a = await makeSite({ 'sale.timerMinutes': 5 })

  const after = await saved(mgr.token, [{ key: 'sale.timerMinutes', site: a.slug, value: 6 }])

  expect(entryOf(after, 'sale.timerMinutes').sites[a.slug]).toBe(6)
})

test('AT-23 a null value of the timer minutes is invalid_request and the minutes stay', async () => {
  const own = await makeActor(true)
  const a = await makeSite({ 'sale.timerMinutes': 5 })

  const res = await put(own.token, [{ key: 'sale.timerMinutes', site: a.slug, value: null }])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect((await ownRows(a.id)).find(row => row.key === 'sale.timerMinutes')?.value).toBe(5)
})

// AT-15

test('AT-15 oils and longevity are stored as numbers for one site and journaled in request order', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'description.oils': 35, 'description.longevity': 28 })
  const b = await makeSite({ 'description.oils': 35, 'description.longevity': 28 })

  await saved(mgr.token, [
    { key: 'description.oils', site: a.slug, value: 40 },
    { key: 'description.longevity', site: a.slug, value: 24 },
  ])

  const after = await settingsOf(mgr.token)
  const oils = entryOf(after, 'description.oils')
  const longevity = entryOf(after, 'description.longevity')
  expect(oils.sites[a.slug]).toBe(40)
  expect(longevity.sites[a.slug]).toBe(24)
  expect(oils.common).toBeNull()
  expect(longevity.common).toBeNull()
  expect(oils.sites[b.slug]).toBe(35)
  expect(longevity.sites[b.slug]).toBe(28)
  expect(await journalOf(mgr.login)).toEqual([
    { action: 'Поменял "Масла, %" с 35 на 40', scope: 'site', siteId: a.id, products: [] },
    { action: 'Поменял "Стойкость, часов" с 28 на 24', scope: 'site', siteId: a.id, products: [] },
  ])
})

test('AT-15 values above the limits of each key are too_large and nothing is written', async () => {
  const mgr = await makeActor()
  const a = await makeSite()
  const b = await makeSite()

  const res = await put(mgr.token, [
    { key: 'description.oils', site: a.slug, value: 101 },
    { key: 'description.longevity', site: b.slug, value: 73 },
  ])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_settings',
    problems: [
      { key: 'description.oils', site: a.slug, problem: 'too_large' },
      { key: 'description.longevity', site: b.slug, problem: 'too_large' },
    ],
  })
  expect(await ownRows(a.id)).toEqual(seededRows())
  expect(await ownRows(b.id)).toEqual(seededRows())
})

test('AT-15 the limits 100 and 72 are accepted', async () => {
  const mgr = await makeActor()
  const a = await makeSite()

  const res = await put(mgr.token, [
    { key: 'description.oils', site: a.slug, value: 100 },
    { key: 'description.longevity', site: a.slug, value: 72 },
  ])

  expect(res.status).toBe(200)
})

test('AT-15 a fraction, a string and zero are listed with their problems in request order', async () => {
  const mgr = await makeActor()
  const a = await makeSite()
  const b = await makeSite()

  const res = await put(mgr.token, [
    { key: 'description.oils', site: a.slug, value: 35.5 },
    { key: 'description.longevity', site: a.slug, value: '24' },
    { key: 'description.oils', site: b.slug, value: 0 },
  ])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_settings',
    problems: [
      { key: 'description.oils', site: a.slug, problem: 'type' },
      { key: 'description.longevity', site: a.slug, problem: 'type' },
      { key: 'description.oils', site: b.slug, problem: 'not_positive' },
    ],
  })
})

test('AT-15 a manager changes the oils', async () => {
  const mgr = await makeActor(false)
  const a = await makeSite()

  const res = await put(mgr.token, [{ key: 'description.oils', site: a.slug, value: 40 }])

  expect(res.status).toBe(200)
})

// AT-17

test('AT-17 four common rates are stored as numbers with common entries and empty sites', async () => {
  const mgr = await makeActor()

  const after = await saved(mgr.token, [
    { key: 'cart.bottleFee', site: null, value: 12 },
    { key: 'cart.sprayFee', site: null, value: 13 },
    { key: 'cart.packingFee', site: null, value: 25 },
    { key: 'cart.fopDiscount', site: null, value: 10 },
  ])

  for (const [key, value] of [
    ['cart.bottleFee', 12],
    ['cart.sprayFee', 13],
    ['cart.packingFee', 25],
    ['cart.fopDiscount', 10],
  ] as const) {
    expect(entryOf(after, key)).toEqual({ key, common: value, sites: {} })
  }
  expect(await journalOf(mgr.login)).toEqual([
    { action: 'Поменял "Флакон, сбор за штуку" с 11 на 12', scope: 'common', siteId: null, products: [] },
    { action: 'Поменял "Спрей, сбор за штуку" с 11 на 13', scope: 'common', siteId: null, products: [] },
    { action: 'Поменял "Упаковка, сбор за заказ" с 23 на 25', scope: 'common', siteId: null, products: [] },
    { action: 'Поменял "Скидка при оплате на ФОП, %" с 7 на 10', scope: 'common', siteId: null, products: [] },
  ])
})

test('AT-17 a fraction, a string, zero and a negative percent are listed with their problems in request order', async () => {
  const mgr = await makeActor()
  const before = await commonRowsOf(['cart.bottleFee', 'cart.sprayFee', 'cart.packingFee', 'cart.fopDiscount'])

  const res = await put(mgr.token, [
    { key: 'cart.bottleFee', site: null, value: 11.5 },
    { key: 'cart.sprayFee', site: null, value: '11' },
    { key: 'cart.packingFee', site: null, value: 0 },
    { key: 'cart.fopDiscount', site: null, value: -7 },
  ])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_settings',
    problems: [
      { key: 'cart.bottleFee', site: null, problem: 'type' },
      { key: 'cart.sprayFee', site: null, problem: 'type' },
      { key: 'cart.packingFee', site: null, problem: 'not_positive' },
      { key: 'cart.fopDiscount', site: null, problem: 'not_positive' },
    ],
  })
  expect(await commonRowsOf(['cart.bottleFee', 'cart.sprayFee', 'cart.packingFee', 'cart.fopDiscount'])).toEqual(before)
})

test('AT-17 a manager changes the packing fee and the discount', async () => {
  const mgr = await makeActor(false)

  const res = await put(mgr.token, [
    { key: 'cart.packingFee', site: null, value: 30 },
    { key: 'cart.fopDiscount', site: null, value: 8 },
  ])

  expect(res.status).toBe(200)
  expect(await commonOf('cart.packingFee')).toBe(30)
  expect(await commonOf('cart.fopDiscount')).toBe(8)
})

test('AT-17 saving the common values already held is 200 and not journaled', async () => {
  const mgr = await makeActor()
  await setCommon('cart.bottleFee', 12)
  await setCommon('cart.fopDiscount', 10)

  await saved(mgr.token, [
    { key: 'cart.bottleFee', site: null, value: 12 },
    { key: 'cart.fopDiscount', site: null, value: 10 },
  ])

  expect(await journalOf(mgr.login)).toEqual([])
})

// AT-14, AT-18, AO-16 title

async function makeOrderSite(overrides: Record<string, SettingValue> = {}) {
  const a = await makeSite(overrides)
  const prefix = `at18-${uid()}`
  const [section] = await db
    .insert(sections)
    .values({ slug: `${prefix}-section`, title: `${prefix} title` })
    .returning({ id: sections.id })
  const [brand] = await db
    .insert(brands)
    .values({ title: `Brand ${prefix}` })
    .returning({ id: brands.id })
  const sku = `${prefix}-t`
  const [product] = await db
    .insert(products)
    .values({
      sku,
      sectionId: section!.id,
      title: `Title ${sku}`,
      brandId: brand!.id,
      descriptionHtml: `<p>${sku}</p>`,
    })
    .returning({ id: products.id })
  await db.insert(siteProducts).values({ siteId: a.id, productId: product!.id, price: 173 })
  await db.insert(images).values({ productId: product!.id, path: `${sku}.jpg`, width: 10, height: 10 })
  return { slug: a.slug, siteId: a.id, sku, project: `${prefix}-project`, sections: `${prefix}-section` }
}

async function postOrder(
  site: { slug: string; sku: string; project: string; sections: string },
  input: { attemptId?: string; premiumSet: boolean; fop: boolean; expectedTotal: number }
) {
  const res = await app.request('/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Site': site.slug,
      'X-Site-Sections': site.sections,
      'X-Gateway-Project': site.project,
      'X-Client-IP': uniqueIp(),
    },
    body: JSON.stringify({
      attemptId: input.attemptId ?? randomUUID(),
      customer: { name: 'Олена', surname: 'Коваль', phone: '+38 (063) 581-84-20' },
      delivery: { area: 'Київська', city: 'Київ', warehouse: 'Відділення №1', comment: '' },
      lines: [{ sku: site.sku, quantity: 1 }],
      prize: null,
      premiumSet: input.premiumSet,
      fop: input.fop,
      paymentScreenshot: input.fop ? 'data:image/jpeg;base64,/9j/4AAQ' : null,
      expectedTotal: input.expectedTotal,
      pageUrl: 'https://shop.example/catalog/women',
      attribution: { utm_source: 'fb' },
    }),
  })
  const bodies = (await (
    await fetch(`http://127.0.0.1:3191/control/${encodeURIComponent(site.project)}`)
  ).json()) as Record<string, unknown>[]
  return { status: res.status, bodies }
}

test('AT-14 a new set price of a site acts on its next order at once', async () => {
  const mgr = await makeActor()
  const site = await makeOrderSite({ 'cart.setPrice': 135 })

  await saved(mgr.token, [{ key: 'cart.setPrice', site: site.slug, value: 131 }])
  const { status, bodies } = await postOrder(site, { premiumSet: true, fop: false, expectedTotal: 349 })

  expect(status).toBe(200)
  expect(bodies).toHaveLength(1)
  expect(bodies[0]).toMatchObject({ premiumSet: 'Так, 131 грн', value: 349 })
  expect(bodies[0]!.ecommerceItems).toContainEqual(expect.objectContaining({ item_id: 'PREMIUM-SET', price: 131 }))
})

test('AT-18 new common rates act on the next order of any site', async () => {
  const mgr = await makeActor()
  const site = await makeOrderSite()

  await saved(mgr.token, [
    { key: 'cart.bottleFee', site: null, value: 12 },
    { key: 'cart.sprayFee', site: null, value: 13 },
    { key: 'cart.packingFee', site: null, value: 25 },
    { key: 'cart.fopDiscount', site: null, value: 10 },
  ])
  const { status, bodies } = await postOrder(site, { premiumSet: false, fop: true, expectedTotal: 201 })

  expect(status).toBe(200)
  expect(bodies).toHaveLength(1)
  expect(bodies[0]).toMatchObject({
    fees: 'Флакон: 1 × 12 = 12 грн; Спрей: 1 × 13 = 13 грн; Пакування: 25 грн',
    bottleFee: 12,
    sprayFee: 13,
    packingFee: 25,
    fopDiscount: '22 грн',
    value: 201,
  })
})

// AT-19

const SEEDED_SET_TITLE = 'Преміальний набір 3-4 пробники 5-10 мл'

test.each([
  { name: 'a value', value: 'Набір для сайту' },
  { name: 'null', value: null },
])(
  'AT-19 a per-site change of a common key with $name is invalid_request and nothing is written',
  async ({ value }) => {
    const mgr = await makeActor()
    const a = await makeSite()
    const before = await commonOf('contacts.viber')

    const res = await put(mgr.token, [{ key: 'contacts.viber', site: a.slug, value }])

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'invalid_request' })
    expect(await ownRows(a.id)).toEqual(seededRows())
    expect(await commonOf('contacts.viber')).toEqual(before)
    expect(await journalOf(mgr.login)).toEqual([])
  }
)

test('AT-19 a valid common change next to a per-site change of a common key writes nothing', async () => {
  const mgr = await makeActor()
  const a = await makeSite()
  const before = await commonOf('cart.setTitle')

  const res = await put(mgr.token, [
    { key: 'cart.setTitle', site: null, value: 'Інший набір' },
    { key: 'contacts.viber', site: a.slug, value: '+38 063 000 00 00' },
  ])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(await commonOf('cart.setTitle')).toEqual(before)
})

test('AT-19 a common title is stored as sent, journaled with the common scope and GET keeps sites empty', async () => {
  const mgr = await makeActor(false)
  await setCommon('cart.setTitle', SEEDED_SET_TITLE)

  const after = await saved(mgr.token, [{ key: 'cart.setTitle', site: null, value: 'Розкішний набір' }])

  const entry = entryOf(after, 'cart.setTitle')
  expect(entry.common).toBe('Розкішний набір')
  expect(entry.sites).toEqual({})
  expect(entryOf(await settingsOf(mgr.token), 'cart.setText').sites).toEqual({})
  expect(await commonOf('cart.setTitle')).toBe('Розкішний набір')
  expect(await journalOf(mgr.login)).toEqual([
    {
      action: `Поменял "Название набора" с ${SEEDED_SET_TITLE} на Розкішний набір`,
      scope: 'common',
      siteId: null,
      products: [],
    },
  ])
})

test('AT-19 wrong common values are listed with their problems in request order and nothing is written', async () => {
  const mgr = await makeActor()
  const titleBefore = await commonOf('cart.setTitle')
  const textBefore = await commonOf('cart.setText')

  const res = await put(mgr.token, [
    { key: 'cart.setTitle', site: null, value: '' },
    { key: 'cart.setText', site: null, value: 'a'.repeat(201) },
  ])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_settings',
    problems: [
      { key: 'cart.setTitle', site: null, problem: 'empty' },
      { key: 'cart.setText', site: null, problem: 'too_long' },
    ],
  })
  expect(await commonOf('cart.setTitle')).toEqual(titleBefore)
  expect(await commonOf('cart.setText')).toEqual(textBefore)
  expect(await journalOf(mgr.login)).toEqual([])
})

test('AT-19 a non-string common value is type', async () => {
  const mgr = await makeActor()

  const res = await put(mgr.token, [{ key: 'cart.setText', site: null, value: 5 }])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_settings',
    problems: [{ key: 'cart.setText', site: null, problem: 'type' }],
  })
})

test('AT-19 a site may have its own set title and text, the common ones stay', async () => {
  const mgr = await makeActor()
  const a = await makeSite()
  const titleBefore = await commonOf('cart.setTitle')
  const textBefore = await commonOf('cart.setText')

  const after = await saved(mgr.token, [
    { key: 'cart.setTitle', site: a.slug, value: 'Набір гелів для душу' },
    { key: 'cart.setText', site: a.slug, value: 'Додати набір гелів?' },
  ])

  expect(entryOf(after, 'cart.setTitle').sites).toEqual({ [a.slug]: 'Набір гелів для душу' })
  expect(entryOf(after, 'cart.setText').sites).toEqual({ [a.slug]: 'Додати набір гелів?' })
  expect(await commonOf('cart.setTitle')).toEqual(titleBefore)
  expect(await commonOf('cart.setText')).toEqual(textBefore)
})

// AT-20, AT-21

const IBAN_OLD = 'UA363220010000026008360023887'
const IBAN_NEW = 'UA213223130000026007233566001'
const CARD_OLD = '5408810041856260'
const CARD_NEW = '4111111111111111'

test('AT-20 four requisites are saved as sent for one site, the leading zero stays and the common values and other sites are untouched', async () => {
  const mgr = await makeActor()
  const a = await makeSite()
  const b = await makeSite()
  const keys = ['cart.fopName', 'cart.fopIban', 'cart.fopTaxId', 'cart.fopCard']
  const commonBefore = await commonRowsOf(keys)

  const after = await saved(mgr.token, [
    { key: 'cart.fopName', site: a.slug, value: 'ФОП Тест Тестович' },
    { key: 'cart.fopIban', site: a.slug, value: IBAN_NEW },
    { key: 'cart.fopTaxId', site: a.slug, value: '01234567' },
    { key: 'cart.fopCard', site: a.slug, value: CARD_NEW },
  ])

  expect(entryOf(after, 'cart.fopName').sites[a.slug]).toBe('ФОП Тест Тестович')
  expect(entryOf(after, 'cart.fopIban').sites[a.slug]).toBe(IBAN_NEW)
  expect(entryOf(after, 'cart.fopTaxId').sites[a.slug]).toBe('01234567')
  expect(entryOf(after, 'cart.fopCard').sites[a.slug]).toBe(CARD_NEW)
  expect(await commonRowsOf(keys)).toEqual(commonBefore)
  for (const key of keys) {
    expect(entryOf(after, key).sites[b.slug]).toBeUndefined()
  }
  expect(await ownRows(b.id)).toEqual(seededRows())
})

test.each([
  { who: 'a manager', isOwner: false },
  { who: 'an owner', isOwner: true },
])('AT-20 $who changes a requisite', async ({ isOwner }) => {
  const actor = await makeActor(isOwner)
  const a = await makeSite()

  const res = await put(actor.token, [{ key: 'cart.fopIban', site: a.slug, value: IBAN_NEW }])

  expect(res.status).toBe(200)
  expect(await ownRows(a.id)).toEqual(sortedByKey([...seededRows(), { key: 'cart.fopIban', value: IBAN_NEW }]))
})

test('AT-20 an IBAN that fails the checksum is invalid_settings with checksum, the old IBAN stays and nothing is journaled', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'cart.fopIban': IBAN_NEW })

  const res = await put(mgr.token, [{ key: 'cart.fopIban', site: a.slug, value: 'UA213223130000026007233566010' }])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_settings',
    problems: [{ key: 'cart.fopIban', site: a.slug, problem: 'checksum' }],
  })
  expect(await ownRows(a.id)).toEqual(seededRows({ 'cart.fopIban': IBAN_NEW }))
  expect(await journalOf(mgr.login)).toEqual([])
})

test.each([
  { name: 'an IBAN with spaces in groups', key: 'cart.fopIban', value: 'UA21 3223 1300 0002 6007 2335 6600 1' },
  { name: 'an IBAN in lower case', key: 'cart.fopIban', value: 'ua213223130000026007233566001' },
  { name: 'a card number with spaces in groups', key: 'cart.fopCard', value: '4111 1111 1111 1111' },
])('AT-20 $name is format and the route does not normalise it', async ({ key, value }) => {
  const mgr = await makeActor()
  const a = await makeSite()

  const res = await put(mgr.token, [{ key, site: a.slug, value }])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_settings',
    problems: [{ key, site: a.slug, problem: 'format' }],
  })
  expect(await ownRows(a.id)).toEqual(seededRows())
})

test('AT-20 four wrong requisites are listed in request order with checksum, format, checksum and empty', async () => {
  const mgr = await makeActor()
  const a = await makeSite()
  const b = await makeSite()

  const res = await put(mgr.token, [
    { key: 'cart.fopIban', site: a.slug, value: 'UA213223130000026007233566000' },
    { key: 'cart.fopTaxId', site: a.slug, value: '123456789' },
    { key: 'cart.fopCard', site: a.slug, value: '4111111111111112' },
    { key: 'cart.fopName', site: b.slug, value: '' },
  ])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_settings',
    problems: [
      { key: 'cart.fopIban', site: a.slug, problem: 'checksum' },
      { key: 'cart.fopTaxId', site: a.slug, problem: 'format' },
      { key: 'cart.fopCard', site: a.slug, problem: 'checksum' },
      { key: 'cart.fopName', site: b.slug, problem: 'empty' },
    ],
  })
  expect(await ownRows(a.id)).toEqual(seededRows())
  expect(await ownRows(b.id)).toEqual(seededRows())
})

test('AT-20 a too long recipient and non-string values are too_long, type and type', async () => {
  const mgr = await makeActor()
  const a = await makeSite()
  const b = await makeSite()

  const res = await put(mgr.token, [
    { key: 'cart.fopName', site: a.slug, value: 'x'.repeat(61) },
    { key: 'cart.fopTaxId', site: a.slug, value: 3460701547 },
    { key: 'cart.fopIban', site: b.slug, value: 5 },
  ])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_settings',
    problems: [
      { key: 'cart.fopName', site: a.slug, problem: 'too_long' },
      { key: 'cart.fopTaxId', site: a.slug, problem: 'type' },
      { key: 'cart.fopIban', site: b.slug, problem: 'type' },
    ],
  })
})

test('AT-20 a valid requisite next to a wrong one of the same request is not written', async () => {
  const mgr = await makeActor()
  const a = await makeSite()

  const res = await put(mgr.token, [
    { key: 'cart.fopName', site: a.slug, value: 'ФОП Новий' },
    { key: 'cart.fopIban', site: a.slug, value: 'UA213223130000026007233566000' },
  ])

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({
    error: 'invalid_settings',
    problems: [{ key: 'cart.fopIban', site: a.slug, problem: 'checksum' }],
  })
  expect(await ownRows(a.id)).toEqual(seededRows())
  expect(await journalOf(mgr.login)).toEqual([])
})

test('AT-21 a site IBAN change is journaled with both IBANs in full', async () => {
  const mgr = await makeActor()
  const a = await makeSite()
  await setCommon('cart.fopIban', IBAN_OLD)

  await saved(mgr.token, [{ key: 'cart.fopIban', site: a.slug, value: IBAN_NEW }])

  expect(await journalOf(mgr.login)).toEqual([
    {
      action: `Поменял "ФОП, IBAN" с ${IBAN_OLD} на ${IBAN_NEW}`,
      scope: 'site',
      siteId: a.id,
      products: [],
    },
  ])
})

test('AT-21 a common card change is a common entry with both numbers in full', async () => {
  const mgr = await makeActor()
  await setCommon('cart.fopCard', CARD_OLD)

  await saved(mgr.token, [{ key: 'cart.fopCard', site: null, value: CARD_NEW }])

  expect(await commonOf('cart.fopCard')).toBe(CARD_NEW)
  expect(await journalOf(mgr.login)).toEqual([
    {
      action: `Поменял "ФОП, номер карты" с ${CARD_OLD} на ${CARD_NEW}`,
      scope: 'common',
      siteId: null,
      products: [],
    },
  ])
})

test('AT-21 a recipient and a tax id change give two entries in request order with the previous own values', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'cart.fopName': 'ФОП Колишній', 'cart.fopTaxId': '3460701547' })

  await saved(mgr.token, [
    { key: 'cart.fopName', site: a.slug, value: 'ФОП Інший' },
    { key: 'cart.fopTaxId', site: a.slug, value: '12345678' },
  ])

  expect(await journalOf(mgr.login)).toEqual([
    { action: 'Поменял "ФОП, получатель" с ФОП Колишній на ФОП Інший', scope: 'site', siteId: a.id, products: [] },
    { action: 'Поменял "ФОП, ІПН / ЄДРПОУ" с 3460701547 на 12345678', scope: 'site', siteId: a.id, products: [] },
  ])
})

test('AT-21 a return of a site to the common IBAN names the dropped own IBAN in full', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'cart.fopIban': IBAN_NEW })

  const after = await saved(mgr.token, [{ key: 'cart.fopIban', site: a.slug, value: null }])

  expect(entryOf(after, 'cart.fopIban').sites[a.slug]).toBeUndefined()
  expect(await journalOf(mgr.login)).toEqual([
    { action: `Вернул "ФОП, IBAN" к общему, было ${IBAN_NEW}`, scope: 'site', siteId: a.id, products: [] },
  ])
})

test('AT-21 saving the requisites a cell already holds is 200 and not journaled', async () => {
  const mgr = await makeActor()
  const a = await makeSite({ 'cart.fopIban': IBAN_NEW, 'cart.fopCard': CARD_NEW })

  await saved(mgr.token, [
    { key: 'cart.fopIban', site: a.slug, value: IBAN_NEW },
    { key: 'cart.fopCard', site: a.slug, value: CARD_NEW },
  ])

  expect(await journalOf(mgr.login)).toEqual([])
})

// AO-16 title of the set. It lives here, not in orders.test.ts: the common title is one for the whole test
// database, and only this file changes common values, one test at a time.

async function gatewayControl(project: string, body: unknown) {
  await fetch(`http://127.0.0.1:3191/control/${encodeURIComponent(project)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

async function gatewayBodiesOf(project: string) {
  const res = await fetch(`http://127.0.0.1:3191/control/${encodeURIComponent(project)}`)
  return (await res.json()) as Record<string, unknown>[]
}

async function storedOrder(siteId: number, attemptId: string) {
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.siteId, siteId), eq(orders.attemptId, attemptId)))
  return order!
}

test('AO-16 a changed common set title reaches the order line, the products line and ecommerceItems', async () => {
  const site = await makeOrderSite({ 'cart.setPrice': 135 })
  const title = `Набір ${uid()}`
  const attemptId = randomUUID()
  await setCommon('cart.setTitle', title)

  const { status, bodies } = await postOrder(site, { attemptId, premiumSet: true, fop: false, expectedTotal: 353 })

  expect(status).toBe(200)
  const [gatewayBody] = bodies
  expect(gatewayBody!.products).toContain(`PREMIUM-SET — ${title} × 1 = 135 грн`)
  expect(gatewayBody!.ecommerceItems).toContainEqual({
    item_id: 'PREMIUM-SET',
    item_name: title,
    price: 135,
    quantity: 1,
  })
  const order = await storedOrder(site.siteId, attemptId)
  const lines = await db.select().from(orderLines).where(eq(orderLines.orderId, order.id))
  expect(lines).toContainEqual(expect.objectContaining({ kind: 'premium_set', sku: 'PREMIUM-SET', title }))
})

test('AO-16 a stored order keeps its set title on resend after the setting changed again', async () => {
  const site = await makeOrderSite({ 'cart.setPrice': 135 })
  const first = `Набір A ${uid()}`
  const second = `Набір B ${uid()}`
  const attemptId = randomUUID()
  await gatewayControl(site.project, { mode: 'fail' })
  await setCommon('cart.setTitle', first)
  const created = await postOrder(site, { attemptId, premiumSet: true, fop: false, expectedTotal: 353 })
  await setCommon('cart.setTitle', second)
  expect(created.status).toBe(502)
  const order = await storedOrder(site.siteId, attemptId)
  await gatewayControl(site.project, { mode: 'ok' })
  await db
    .update(orders)
    .set({ sentAt: new Date(Date.now() - 3 * 60_000) })
    .where(eq(orders.id, order.id))

  await resendFailedOrders()

  const bodies = await gatewayBodiesOf(site.project)
  expect(bodies).toHaveLength(2)
  expect(bodies[1]!.products).toContain(`PREMIUM-SET — ${first} × 1 = 135 грн`)
  expect(bodies[1]!.ecommerceItems).toContainEqual(
    expect.objectContaining({ item_id: 'PREMIUM-SET', item_name: first })
  )
  const lines = await db.select().from(orderLines).where(eq(orderLines.orderId, order.id))
  expect(lines).toContainEqual(expect.objectContaining({ kind: 'premium_set', title: first }))
})
