import { randomInt, randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { afterAll, expect, test } from 'vitest'
import { createAccount } from '../src/admin/accounts.ts'
import { writeJournal } from '../src/admin/journal.ts'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { adminAccounts, adminJournal, sites } from '../src/db/schema.ts'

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

type Actor = { login: string; password: string; token: string; ip: string }

async function makeAccount(options: { isOwner?: boolean; name?: string; login?: string } = {}) {
  const login = options.login ?? `u${uid()}`
  const result = await createAccount({
    login,
    name: options.name ?? 'Влад',
    password: PASSWORD,
    isOwner: options.isOwner ?? false,
  })
  if (!result.ok) {
    throw new Error(`createAccount failed: ${JSON.stringify(result.problems)}`)
  }
  return { login, password: PASSWORD }
}

async function signIn(login: string, password = PASSWORD): Promise<Actor> {
  const ip = uniqueIp()
  const res = await app.request('/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client-IP': ip },
    body: JSON.stringify({ login, password }),
  })
  expect(res.status).toBe(200)
  const line = res.headers.getSetCookie().find(part => part.startsWith('admin_session='))
  if (!line) {
    throw new Error('no admin_session cookie in response')
  }
  return { login, password, token: line.split(';')[0]!.slice('admin_session='.length), ip }
}

async function makeActor(options: { isOwner?: boolean; name?: string } = {}) {
  const { login, password } = await makeAccount(options)
  return signIn(login, password)
}

function call(
  method: string,
  path: string,
  token: string | undefined,
  body?: unknown,
  extraHeaders: Record<string, string> = {}
) {
  const headers: Record<string, string> = { ...extraHeaders }
  if (token !== undefined) {
    headers.Cookie = `admin_session=${token}`
  }
  let payload: string | undefined
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  return app.request(path, { method, headers, body: payload })
}

type Change = { scope?: string; field: string; before?: string; after?: string }
type Product = { sku: string; title: string; changes: Change[] }
type Entry = {
  id: number
  at: string
  login: string
  name: string
  action: string
  scope: 'none' | 'common' | 'site'
  site: string | null
  products: Product[]
  changes: Change[]
}
type Listing = { entries: Entry[]; total: number; pageSize: number }

async function accountIdOf(login: string) {
  const [row] = await db.select({ id: adminAccounts.id }).from(adminAccounts).where(eq(adminAccounts.login, login))
  return row!.id
}

async function makeSite() {
  const slug = `s${uid()}`
  const [row] = await db
    .insert(sites)
    .values({ slug, title: `Title ${slug}` })
    .returning()
  return { id: row!.id, slug, title: row!.title }
}

async function write(
  login: string,
  action: string,
  scope: Parameters<typeof writeJournal>[0]['scope'],
  products?: Product[],
  changes?: Change[]
) {
  await writeJournal({ accountId: await accountIdOf(login), action, scope, products, changes })
}

function journal(token: string | undefined, query = '') {
  return call('GET', `/admin/journal${query ? `?${query}` : ''}`, token)
}

async function listOf(token: string, query: string): Promise<Listing> {
  const res = await journal(token, query)
  expect(res.status).toBe(200)
  return (await res.json()) as Listing
}

async function actionsOf(token: string, query: string) {
  return (await listOf(token, query)).entries.map(e => e.action).sort()
}

async function setCreatedAt(id: number, iso: string) {
  await db.execute(sql`update admin_journal set created_at = ${iso}::timestamptz where id = ${id}`)
}

// AJ-1

test('AJ-1 a manager cannot read the journal', async () => {
  const mgr = await makeActor()

  const res = await journal(mgr.token)

  expect(res.status).toBe(403)
  expect(await res.json()).toEqual({ error: 'owners_only' })
})

test('AJ-1 the journal without a session is 401', async () => {
  const res = await journal(undefined)

  expect(res.status).toBe(401)
  expect(await res.json()).toEqual({ error: 'unauthorized' })
})

test('AJ-1 a manager gets the site list with the title', async () => {
  const mgr = await makeActor()
  const site = await makeSite()

  const res = await call('GET', '/admin/sites', mgr.token)

  expect(res.status).toBe(200)
  const body = (await res.json()) as { sites: { slug: string; title: string }[] }
  expect(body.sites).toContainEqual({ slug: site.slug, title: site.title })
})

test('AJ-1 the site list is ordered by id', async () => {
  const own = await makeActor({ isOwner: true })
  const first = await makeSite()
  const second = await makeSite()

  const res = await call('GET', '/admin/sites', own.token)

  const body = (await res.json()) as { sites: { slug: string; title: string }[] }
  const slugs = body.sites.map(s => s.slug)
  expect(slugs.indexOf(first.slug)).toBeGreaterThanOrEqual(0)
  expect(slugs.indexOf(first.slug)).toBeLessThan(slugs.indexOf(second.slug))
})

test('AJ-1 the site list without a session is 401', async () => {
  const res = await call('GET', '/admin/sites', undefined)

  expect(res.status).toBe(401)
  expect(await res.json()).toEqual({ error: 'unauthorized' })
})

// AJ-2

test('AJ-2 an entry keeps the name at write time and the products as passed after a rename', async () => {
  const own = await makeActor({ isOwner: true, name: 'Ольга' })
  const site = await makeSite()
  const products: Product[] = [
    { sku: 'T1', title: 'Товар', changes: [{ scope: site.slug, field: 'цена', before: '166', after: '170' }] },
  ]
  const before = Date.now()

  await write(own.login, 'Поменял цену', { kind: 'site', siteId: site.id }, products)
  await db.update(adminAccounts).set({ name: 'Оля' }).where(eq(adminAccounts.login, own.login))

  const listing = await listOf(own.token, `person=${own.login}`)
  expect(listing.total).toBe(1)
  expect(listing.pageSize).toBe(50)
  const entry = listing.entries[0]!
  expect(entry).toMatchObject({
    login: own.login,
    name: 'Ольга',
    action: 'Поменял цену',
    scope: 'site',
    site: site.slug,
    products,
    changes: [],
  })
  expect(Math.abs(new Date(entry.at).getTime() - before)).toBeLessThan(60_000)
})

test('AJ-2 products default to an empty list and a common scope has no site', async () => {
  const own = await makeActor({ isOwner: true })

  await write(own.login, 'Общее', { kind: 'common' })

  const listing = await listOf(own.token, `person=${own.login}`)
  expect(listing.entries).toHaveLength(1)
  expect(listing.entries[0]).toMatchObject({ scope: 'common', site: null, products: [] })
})

test('AJ-2 a bulk action is one entry with all products', async () => {
  const own = await makeActor({ isOwner: true })
  const products: Product[] = [
    { sku: 'B1', title: 'Один', changes: [{ field: 'цена', before: '1', after: '2' }] },
    { sku: 'B2', title: 'Два', changes: [{ field: 'цена', before: '3', after: '4' }] },
    { sku: 'B3', title: 'Три', changes: [] },
  ]

  await write(own.login, 'Массово', { kind: 'none' }, products)

  const listing = await listOf(own.token, `person=${own.login}`)
  expect(listing.total).toBe(1)
  expect(listing.entries[0]!.products).toEqual(products)
})

test('AJ-2 writeJournal throws when the database rejects the entry', async () => {
  await expect(
    writeJournal({ accountId: -1, action: 'Нет такого аккаунта', scope: { kind: 'none' } })
  ).rejects.toThrow()
})

test('AJ-2 the own changes of an entry come back as passed, in the same order, with no products', async () => {
  const own = await makeActor({ isOwner: true })
  const site = await makeSite()
  const changes: Change[] = [
    { field: 'Склад', after: 'Х2' },
    { field: 'Офіс', before: 'К1', after: 'К5' },
  ]

  await write(own.login, 'Поменял "Адреса"', { kind: 'site', siteId: site.id }, undefined, changes)

  const listing = await listOf(own.token, `person=${own.login}`)
  expect(listing.entries).toHaveLength(1)
  expect(listing.entries[0]!.changes).toEqual(changes)
  expect(listing.entries[0]!.products).toEqual([])
})

test('AJ-2 an entry stored before the changes column existed reads with an empty list, not null', async () => {
  const own = await makeActor({ isOwner: true })
  await db.insert(adminJournal).values({
    accountId: await accountIdOf(own.login),
    login: own.login,
    name: 'Влад',
    action: 'Старая запись',
    scope: 'none',
  })

  const listing = await listOf(own.token, `person=${own.login}`)

  expect(listing.entries).toHaveLength(1)
  expect(listing.entries[0]!.changes).toEqual([])
})

// AJ-3

test('AJ-3 51 entries are 50 on page 1 and 1 on page 2, newest first', async () => {
  const own = await makeActor({ isOwner: true })
  for (let i = 1; i <= 51; i++) {
    await write(own.login, `Действие ${i}`, { kind: 'none' })
  }

  const page1 = await listOf(own.token, `person=${own.login}`)
  const page2 = await listOf(own.token, `person=${own.login}&page=2`)

  expect(page1.total).toBe(51)
  expect(page1.entries).toHaveLength(50)
  expect(page1.entries[0]!.action).toBe('Действие 51')
  expect(page1.entries[49]!.action).toBe('Действие 2')
  expect(page2.total).toBe(51)
  expect(page2.entries.map(e => e.action)).toEqual(['Действие 1'])
})

test('AJ-3 a page past the end is empty with the same total', async () => {
  const own = await makeActor({ isOwner: true })
  await write(own.login, 'Одно', { kind: 'none' })

  const listing = await listOf(own.token, `person=${own.login}&page=3`)

  expect(listing.entries).toEqual([])
  expect(listing.total).toBe(1)
})

// AJ-4

test('AJ-4 sku matches a whole article, not a substring', async () => {
  const own = await makeActor({ isOwner: true })
  const a = `${uid()}210`
  const b = `${uid()}2`
  await write(own.login, 'С длинным', { kind: 'none' }, [{ sku: a, title: 'Длинный', changes: [] }])
  await write(own.login, 'С коротким', { kind: 'none' }, [{ sku: b, title: 'Короткий', changes: [] }])

  const listing = await listOf(own.token, `sku=${encodeURIComponent(b)}`)
  const partial = await listOf(own.token, `sku=${encodeURIComponent(a.slice(1))}`)

  expect(listing.entries.map(e => e.action)).toEqual(['С коротким'])
  expect(partial.entries).toEqual([])
})

test('AJ-4 sku finds an entry by the before value of an article change', async () => {
  const own = await makeActor({ isOwner: true })
  const oldSku = `old${uid()}`
  await write(own.login, 'Сменил артикул', { kind: 'none' }, [
    { sku: `new${uid()}`, title: 'Товар', changes: [{ field: 'артикул', before: oldSku, after: 'x' }] },
  ])
  await write(own.login, 'Сменил цену', { kind: 'none' }, [
    { sku: `p${uid()}`, title: 'Товар', changes: [{ field: 'цена', before: oldSku, after: 'y' }] },
  ])

  const listing = await listOf(own.token, `sku=${oldSku}`)

  expect(listing.entries.map(e => e.action)).toEqual(['Сменил артикул'])
})

test('AJ-4 sku is trimmed before matching', async () => {
  const own = await makeActor({ isOwner: true })
  const t5 = `T5${uid()}`
  const t6 = `T6${uid()}`
  await write(own.login, 'Два товара', { kind: 'none' }, [
    { sku: t5, title: 'Пять', changes: [] },
    { sku: t6, title: 'Шесть', changes: [] },
  ])

  const listing = await listOf(own.token, `sku=%20${t6}%20`)

  expect(listing.entries.map(e => e.action)).toEqual(['Два товара'])
})

test('AJ-4 sku does not look at the own changes of an entry', async () => {
  const own = await makeActor({ isOwner: true })
  const oldSku = `own${uid()}`
  await write(own.login, 'Своё изменение', { kind: 'none' }, undefined, [
    { field: 'артикул', before: oldSku, after: 'x' },
  ])

  const listing = await listOf(own.token, `sku=${oldSku}`)

  expect(listing.entries).toEqual([])
})

// AJ-5

async function fiveScopes() {
  const own = await makeActor({ isOwner: true })
  const alpha = await makeSite()
  const beta = await makeSite()
  await write(own.login, 'alpha', { kind: 'site', siteId: alpha.id })
  await write(own.login, 'beta', { kind: 'site', siteId: beta.id })
  await write(own.login, 'common', { kind: 'common' })
  await write(own.login, 'none', { kind: 'none' })
  return { own, alpha, beta }
}

test('AJ-5 sites keeps the chosen site, common and none', async () => {
  const { own, alpha } = await fiveScopes()

  expect(await actionsOf(own.token, `person=${own.login}&sites=${alpha.slug}`)).toEqual(['alpha', 'common', 'none'])
})

test('AJ-5 noSite=0 hides none but keeps common', async () => {
  const { own, alpha } = await fiveScopes()

  expect(await actionsOf(own.token, `person=${own.login}&sites=${alpha.slug}&noSite=0`)).toEqual(['alpha', 'common'])
})

test('AJ-5 an unknown slug is not an error and leaves common and none', async () => {
  const { own } = await fiveScopes()

  expect(await actionsOf(own.token, `person=${own.login}&sites=ghost${uid()}`)).toEqual(['common', 'none'])
})

test('AJ-5 several slugs keep each listed site', async () => {
  const { own, alpha, beta } = await fiveScopes()

  expect(await actionsOf(own.token, `person=${own.login}&sites=${alpha.slug},${beta.slug}&noSite=0`)).toEqual([
    'alpha',
    'beta',
    'common',
  ])
})

test('AJ-5 without sites every site is shown, and noSite=1 shows none', async () => {
  const { own } = await fiveScopes()

  expect(await actionsOf(own.token, `person=${own.login}&noSite=1`)).toEqual(['alpha', 'beta', 'common', 'none'])
})

// AJ-6

test('AJ-6 an entry at 00:30 Kyiv belongs to the Kyiv day, not the UTC day', async () => {
  const own = await makeActor({ isOwner: true })
  await write(own.login, 'Ночью', { kind: 'none' })
  const id = (await listOf(own.token, `person=${own.login}`)).entries[0]!.id
  await setCreatedAt(id, '2026-09-28T21:30:00Z')

  const onDay = await listOf(own.token, `person=${own.login}&from=2026-09-29&to=2026-09-29`)
  const before = await listOf(own.token, `person=${own.login}&to=2026-09-28`)

  expect(onDay.entries.map(e => e.action)).toEqual(['Ночью'])
  expect(before.entries).toEqual([])
})

test('AJ-6 the last Kyiv minute of a day is inside to, the next minute is outside', async () => {
  const own = await makeActor({ isOwner: true })
  await write(own.login, 'Поздно', { kind: 'none' })
  await write(own.login, 'Утро', { kind: 'none' })
  const entries = (await listOf(own.token, `person=${own.login}`)).entries
  await setCreatedAt(entries.find(e => e.action === 'Поздно')!.id, '2026-09-29T20:59:00Z')
  await setCreatedAt(entries.find(e => e.action === 'Утро')!.id, '2026-09-29T21:01:00Z')

  const day = await listOf(own.token, `person=${own.login}&from=2026-09-29&to=2026-09-29`)

  expect(day.entries.map(e => e.action)).toEqual(['Поздно'])
})

test.each([
  { name: 'Kyiv zone keeps the entry on 29.09', query: 'from=2026-09-29&to=2026-09-29&tz=Europe/Kyiv', found: true },
  { name: 'Warsaw zone moves it off 29.09', query: 'from=2026-09-29&to=2026-09-29&tz=Europe/Warsaw', found: false },
  { name: 'Warsaw zone puts it on 28.09', query: 'from=2026-09-28&to=2026-09-28&tz=Europe/Warsaw', found: true },
  { name: 'an unknown zone falls back to Kyiv', query: 'from=2026-09-29&to=2026-09-29&tz=Not/AZone', found: true },
  {
    name: 'a malformed zone falls back to Kyiv',
    query: `from=2026-09-29&to=2026-09-29&tz=${encodeURIComponent("x';--")}`,
    found: true,
  },
  { name: 'no tz means Kyiv', query: 'from=2026-09-29&to=2026-09-29', found: true },
])('AJ-6 tz: $name', async ({ query, found }) => {
  const own = await makeActor({ isOwner: true })
  await write(own.login, 'Ночью', { kind: 'none' })
  const id = (await listOf(own.token, `person=${own.login}`)).entries[0]!.id
  await setCreatedAt(id, '2026-09-28T21:30:00Z')

  const res = await listOf(own.token, `person=${own.login}&${query}`)

  expect(res.entries.map(e => e.action)).toEqual(found ? ['Ночью'] : [])
})

test.each([
  { name: 'a 65-character zone falls back to Kyiv', tz: 'a'.repeat(65) },
  { name: 'a NUL in the zone falls back to Kyiv', tz: 'Europe/Kyiv%00' },
])('AJ-6 tz: $name', async ({ tz }) => {
  const own = await makeActor({ isOwner: true })
  await write(own.login, 'Ночью', { kind: 'none' })
  const id = (await listOf(own.token, `person=${own.login}`)).entries[0]!.id
  await setCreatedAt(id, '2026-09-28T21:30:00Z')

  const res = await listOf(own.token, `person=${own.login}&from=2026-09-29&to=2026-09-29&tz=${tz}`)

  expect(res.entries.map(e => e.action)).toEqual(['Ночью'])
})

test.each([
  {
    name: 'the 25-hour day 25.10.2026 in Warsaw keeps its 23:30 entry',
    at: '2026-10-25T22:30:00Z',
    to: '2026-10-25',
    found: true,
  },
  {
    name: 'the 23-hour day 28.03.2027 in Warsaw does not take the 00:30 entry of the next day',
    at: '2027-03-28T22:30:00Z',
    to: '2027-03-28',
    found: false,
  },
])('AJ-6 DST: $name', async ({ at, to, found }) => {
  const own = await makeActor({ isOwner: true })
  await write(own.login, 'Переход', { kind: 'none' })
  const id = (await listOf(own.token, `person=${own.login}`)).entries[0]!.id
  await setCreatedAt(id, at)

  const res = await listOf(own.token, `person=${own.login}&to=${to}&tz=Europe/Warsaw`)

  expect(res.entries.map(e => e.action)).toEqual(found ? ['Переход'] : [])
})

// AJ-7

test('AJ-7 person is trimmed, case-insensitive and exact', async () => {
  const own = await makeActor({ isOwner: true })
  const other = await makeAccount({ isOwner: true, login: `${own.login}2` })
  await write(own.login, 'Первый', { kind: 'none' })
  await write(other.login, 'Второй', { kind: 'none' })

  const listing = await listOf(own.token, `person=%20${other.login.toUpperCase()}`)
  const first = await listOf(own.token, `person=${own.login}`)

  expect(listing.entries.map(e => e.action)).toEqual(['Второй'])
  expect(first.entries.map(e => e.action)).toEqual(['Первый'])
})

// AJ-8

async function ownerAndNina(options: { name?: string } = {}) {
  const own = await makeActor({ isOwner: true })
  const nina = await makeAccount({ name: options.name ?? 'Нина' })
  return { own, nina }
}

test('AJ-8 creating an account is one entry with scope none and no products', async () => {
  const own = await makeActor({ isOwner: true })
  const login = `nina${uid()}`

  const res = await call('POST', '/admin/accounts', own.token, {
    login,
    name: 'Нина',
    password: 'nina-pass-1',
    isOwner: false,
  })
  expect(res.status).toBe(201)

  const listing = await listOf(own.token, `person=${own.login}`)
  expect(listing.total).toBe(1)
  expect(listing.entries[0]).toMatchObject({
    login: own.login,
    action: 'Завёл аккаунт Нина',
    scope: 'none',
    site: null,
    products: [],
  })
})

test('AJ-8 a rename and a disable in one PATCH are two entries', async () => {
  const { own, nina } = await ownerAndNina()

  const res = await call('PATCH', `/admin/accounts/${nina.login}`, own.token, { name: 'Нина К', isActive: false })
  expect(res.status).toBe(200)

  const listing = await listOf(own.token, `person=${own.login}`)
  expect(listing.entries.map(e => e.action).sort()).toEqual(
    ['Переименовал аккаунт Нина в Нина К', 'Отключил аккаунт Нина'].sort()
  )
  expect(listing.entries.every(e => e.scope === 'none' && e.products.length === 0)).toBe(true)
})

test.each([
  { title: 'disable', start: { isActive: true }, patch: { isActive: false }, text: 'Отключил аккаунт Нина' },
  { title: 'enable', start: { isActive: false }, patch: { isActive: true }, text: 'Включил аккаунт Нина' },
  { title: 'grant owner', start: { isOwner: false }, patch: { isOwner: true }, text: 'Сделал владельцем Нина' },
  { title: 'revoke owner', start: { isOwner: true }, patch: { isOwner: false }, text: 'Снял владельца у Нина' },
])('AJ-8 $title writes its own text', async ({ start, patch, text }) => {
  const { own, nina } = await ownerAndNina()
  await db.update(adminAccounts).set(start).where(eq(adminAccounts.login, nina.login))

  const res = await call('PATCH', `/admin/accounts/${nina.login}`, own.token, patch)
  expect(res.status).toBe(200)

  expect(await actionsOf(own.token, `person=${own.login}`)).toEqual([text])
})

test('AJ-8 a PATCH that changes nothing writes no entry', async () => {
  const { own, nina } = await ownerAndNina()

  const res = await call('PATCH', `/admin/accounts/${nina.login}`, own.token, { isActive: true, name: 'Нина' })
  expect(res.status).toBe(200)

  const listing = await listOf(own.token, `person=${own.login}`)
  expect(listing.entries).toEqual([])
  expect(listing.total).toBe(0)
})

test('AJ-8 setting a password is an entry of the owner with the account name', async () => {
  const { own, nina } = await ownerAndNina()

  const res = await call('PUT', `/admin/accounts/${nina.login}/password`, own.token, { password: 'new-pass-77' })
  expect(res.status).toBe(204)

  expect(await actionsOf(own.token, `person=${own.login}`)).toEqual(['Поставил пароль для Нина'])
})

test('AJ-8 changing your own password is an entry of the same account', async () => {
  const { own, nina } = await ownerAndNina()
  const ninaActor = await signIn(nina.login)

  const res = await call(
    'POST',
    '/admin/me/password',
    ninaActor.token,
    {
      currentPassword: PASSWORD,
      newPassword: 'nina-new-pass-2',
    },
    { 'X-Client-IP': ninaActor.ip }
  )
  expect(res.status).toBe(204)

  const listing = await listOf(own.token, `person=${nina.login}`)
  expect(listing.entries.map(e => e.action)).toEqual(['Сменил свой пароль'])
  expect(listing.entries[0]).toMatchObject({ login: nina.login, scope: 'none', products: [] })
})

// AJ-9

test.each([
  ['page=0'],
  ['page=x'],
  ['page=1.5'],
  ['noSite=yes'],
  ['noSite=2'],
  ['from=2026-02-30'],
  ['to=29.09.2026'],
  ['from=2026-9-1'],
])('AJ-9 %s is 400 invalid_request', async query => {
  const own = await makeActor({ isOwner: true })

  const res = await journal(own.token, query)

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
})
