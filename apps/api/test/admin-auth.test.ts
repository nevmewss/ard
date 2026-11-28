import { randomInt, randomUUID } from 'node:crypto'
import { count, eq, ilike, or } from 'drizzle-orm'
import { afterAll, afterEach, expect, test, vi } from 'vitest'
import { createAccount } from '../src/admin/accounts.ts'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { adminAccounts, adminSessions } from '../src/db/schema.ts'

const DAY = 86_400_000
const MINUTE = 60_000
const PASSWORD = 'secret-pass-1'

afterAll(async () => {
  await db.$client.end()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

function uid() {
  return randomUUID().slice(0, 8)
}

function uniqueIp() {
  return `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`
}

type Requester = { request: (path: string, init?: RequestInit) => Response | Promise<Response> }

async function makeAccount(options: { isOwner?: boolean; password?: string; name?: string } = {}) {
  const login = `u${uid()}`
  const password = options.password ?? PASSWORD
  const result = await createAccount({
    login,
    name: options.name ?? 'Влад',
    password,
    isOwner: options.isOwner ?? false,
  })
  if (!result.ok) {
    throw new Error(`createAccount failed: ${JSON.stringify(result.problems)}`)
  }
  return { login, password }
}

async function accountId(login: string) {
  const [row] = await db.select({ id: adminAccounts.id }).from(adminAccounts).where(eq(adminAccounts.login, login))
  if (!row) {
    throw new Error('account not found')
  }
  return row.id
}

async function sessionsOf(login: string) {
  return db
    .select()
    .from(adminSessions)
    .where(eq(adminSessions.accountId, await accountId(login)))
}

async function postLogin(body: unknown, headers: Record<string, string | undefined> = {}, target: Requester = app) {
  const finalHeaders: Record<string, string> = { 'Content-Type': 'application/json' }
  for (const [key, value] of Object.entries(headers)) {
    if (value !== undefined) {
      finalHeaders[key] = value
    }
  }
  return target.request('/admin/login', {
    method: 'POST',
    headers: finalHeaders,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

function login(loginValue: string, password: string, ip: string, target: Requester = app) {
  return postLogin({ login: loginValue, password }, { 'X-Client-IP': ip }, target)
}

function cookieHeader(res: Response) {
  return res.headers.getSetCookie().find(line => line.startsWith('admin_session='))
}

function cookieToken(res: Response) {
  const line = cookieHeader(res)
  if (!line) {
    throw new Error('no admin_session cookie in response')
  }
  return line.split(';')[0]!.slice('admin_session='.length)
}

function cookieAttributes(line: string) {
  return line
    .split(';')
    .slice(1)
    .map(part => part.trim())
}

function me(token: string, headers: Record<string, string> = {}) {
  return app.request('/admin/me', { headers: { Cookie: `admin_session=${token}`, ...headers } })
}

async function loginToken(loginValue: string, password: string) {
  const res = await login(loginValue, password, uniqueIp())
  expect(res.status).toBe(200)
  return cookieToken(res)
}

test('AU-1 valid login returns the normalized account, a cookie with all attributes and one session 30 days ahead', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-03-01T10:00:00Z'))
  const { login: name } = await makeAccount({ name: 'Влад' })

  const res = await login(` ${name.toUpperCase()} `, PASSWORD, uniqueIp())

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ account: { login: name, name: 'Влад', isOwner: false } })
  const line = cookieHeader(res)!
  expect(cookieAttributes(line).toSorted()).toEqual(
    ['HttpOnly', 'Max-Age=2592000', 'Path=/', 'SameSite=Lax'].toSorted()
  )
  const sessions = await sessionsOf(name)
  expect(sessions).toHaveLength(1)
  expect(sessions[0]!.expiresAt.getTime()).toBe(Date.now() + 30 * DAY)
})

test('AU-1 the cookie value is not stored in admin_sessions as is', async () => {
  const { login: name } = await makeAccount()

  const token = await loginToken(name, PASSWORD)

  const sessions = await sessionsOf(name)
  expect(sessions).toHaveLength(1)
  expect(sessions[0]!.tokenHash).not.toBe(token)
  expect(sessions[0]!.tokenHash).not.toContain(token)
  expect(token.length).toBeGreaterThan(0)
})

test('AU-1 an owner account is reported as isOwner true', async () => {
  const { login: name } = await makeAccount({ isOwner: true, name: 'Ольга' })

  const res = await login(name, PASSWORD, uniqueIp())

  expect(await res.json()).toEqual({ account: { login: name, name: 'Ольга', isOwner: true } })
})

test('AU-2 unknown login gets 401 invalid_credentials without cookie', async () => {
  const res = await login(`ghost-${uid()}`, PASSWORD, uniqueIp())

  expect(res.status).toBe(401)
  expect(await res.json()).toEqual({ error: 'invalid_credentials' })
  expect(res.headers.getSetCookie()).toEqual([])
})

test('AU-2 password is compared case-sensitively', async () => {
  const { login: name } = await makeAccount()

  const res = await login(name, PASSWORD.toUpperCase(), uniqueIp())

  expect(res.status).toBe(401)
  expect(await res.json()).toEqual({ error: 'invalid_credentials' })
  expect(res.headers.getSetCookie()).toEqual([])
  expect(await sessionsOf(name)).toHaveLength(0)
})

test('AU-2 correct password of a disabled account gets the same 401', async () => {
  const { login: name } = await makeAccount()
  await db.update(adminAccounts).set({ isActive: false }).where(eq(adminAccounts.login, name))

  const res = await login(name, PASSWORD, uniqueIp())

  expect(res.status).toBe(401)
  expect(await res.json()).toEqual({ error: 'invalid_credentials' })
  expect(res.headers.getSetCookie()).toEqual([])
  expect(await sessionsOf(name)).toHaveLength(0)
})

test.each([
  { title: 'password missing', body: { login: 'vlad' } },
  { title: 'login missing', body: { password: PASSWORD } },
  { title: 'body is not JSON', body: 'not json' },
  { title: 'login is not a string', body: { login: 123, password: PASSWORD } },
  { title: 'password is not a string', body: { login: 'vlad', password: 12345678 } },
  { title: 'password is 201 chars', body: { login: 'vlad', password: 'x'.repeat(201) } },
  { title: 'login is 201 chars', body: { login: 'v'.repeat(201), password: PASSWORD } },
])('AU-3 $title gets 400 invalid_request', async ({ body }) => {
  const res = await postLogin(body, { 'X-Client-IP': uniqueIp() })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(res.headers.getSetCookie()).toEqual([])
})

test('AU-3 a password of exactly 200 chars is a normal wrong attempt, 401', async () => {
  const { login: name } = await makeAccount()

  const res = await login(name, 'x'.repeat(200), uniqueIp())

  expect(res.status).toBe(401)
})

test('AU-3 ten invalid requests do not count as wrong attempts', async () => {
  const { login: name } = await makeAccount()
  const ip = uniqueIp()
  for (let i = 0; i < 10; i++) {
    const bad = await postLogin({ login: name }, { 'X-Client-IP': ip })
    expect(bad.status).toBe(400)
  }

  const res = await login(name, PASSWORD, ip)

  expect(res.status).toBe(200)
})

async function failTimes(loginValue: string, times: number, ips: () => string) {
  for (let i = 0; i < times; i++) {
    const res = await login(loginValue, 'wrong-password', ips())
    expect(res.status).toBe(401)
  }
}

test('AU-4 the window is sliding, Retry-After counts to the oldest attempt leaving it', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-03-01T00:00:00Z'))
  const { login: name } = await makeAccount()
  const ip = uniqueIp()
  await failTimes(name, 1, () => ip)
  vi.setSystemTime(new Date('2026-03-01T00:05:00Z'))
  await failTimes(name, 9, () => ip)

  const res = await login(name, PASSWORD, ip)

  expect(res.status).toBe(429)
  expect(await res.json()).toEqual({ error: 'too_many_attempts' })
  const retryAfter = res.headers.get('Retry-After')!
  expect(retryAfter).toMatch(/^\d+$/)
  expect(Number(retryAfter)).toBeGreaterThanOrEqual(595)
  expect(Number(retryAfter)).toBeLessThanOrEqual(600)
  expect(res.headers.getSetCookie()).toEqual([])
  expect(await sessionsOf(name)).toHaveLength(0)
})

test('AU-4 a wrong password during the pause also gets 429', async () => {
  const { login: name } = await makeAccount()
  const ip = uniqueIp()
  await failTimes(name, 10, () => ip)

  const res = await login(name, 'wrong-password', ip)

  expect(res.status).toBe(429)
})

test('AU-4 ten wrong attempts on one login from ten addresses block a valid login from a new address', async () => {
  const { login: name } = await makeAccount()
  await failTimes(` ${name.toUpperCase()}`, 10, uniqueIp)

  const res = await login(name, PASSWORD, uniqueIp())

  expect(res.status).toBe(429)
  expect(await res.json()).toEqual({ error: 'too_many_attempts' })
  expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)
  expect(await sessionsOf(name)).toHaveLength(0)
})

test('AU-4 the login limit also covers an unknown login', async () => {
  const ghost = `ghost-${uid()}`
  await failTimes(ghost, 10, uniqueIp)

  const res = await login(ghost, PASSWORD, uniqueIp())

  expect(res.status).toBe(429)
})

test('AU-4 ten successful logins from one address are not counted', async () => {
  const { login: name } = await makeAccount()
  const ip = uniqueIp()
  for (let i = 0; i < 10; i++) {
    const ok = await login(name, PASSWORD, ip)
    expect(ok.status).toBe(200)
  }

  const res = await login(name, PASSWORD, ip)

  expect(res.status).toBe(200)
})

test('AU-4 nine wrong attempts are not enough to block', async () => {
  const { login: name } = await makeAccount()
  const ip = uniqueIp()
  await failTimes(name, 9, () => ip)

  const res = await login(name, PASSWORD, ip)

  expect(res.status).toBe(200)
})

test('AU-4 after 15 minutes and 1 second the block is over', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-03-01T00:00:00Z'))
  const { login: name } = await makeAccount()
  const ip = uniqueIp()
  await failTimes(name, 10, () => ip)
  vi.setSystemTime(new Date(Date.now() + 15 * MINUTE + 1000))

  const res = await login(name, PASSWORD, ip)

  expect(res.status).toBe(200)
})

test('AU-4 the address counter is shared between logins', async () => {
  const vlad = await makeAccount()
  const olga = await makeAccount()
  const ip = uniqueIp()
  await failTimes(vlad.login, 10, () => ip)

  const res = await login(olga.login, olga.password, ip)

  expect(res.status).toBe(429)
})

test('AU-4 40 simultaneous wrong logins from one address give exactly 10 answers 401 and 30 answers 429', async () => {
  const { login: name } = await makeAccount()
  const ip = uniqueIp()

  const responses = await Promise.all(Array.from({ length: 40 }, () => login(name, 'wrong-password', ip)))

  const statuses = responses.map(res => res.status)
  expect(statuses.filter(status => status === 401)).toHaveLength(10)
  expect(statuses.filter(status => status === 429)).toHaveLength(30)
})

test.each([
  { title: 'three', blocked: 3 },
  { title: 'ten', blocked: 10 },
])(
  'AU-4 $title 429 answers at 10:00 do not enter the window, the valid password at 15:01 gets 200',
  async ({ blocked }) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-03-01T00:00:00Z'))
    const { login: name } = await makeAccount()
    const ip = uniqueIp()
    await failTimes(name, 10, () => ip)
    vi.setSystemTime(new Date('2026-03-01T00:10:00Z'))
    for (let i = 0; i < blocked; i++) {
      const res = await login(name, 'wrong-password', ip)
      expect(res.status).toBe(429)
    }
    vi.setSystemTime(new Date('2026-03-01T00:15:01Z'))

    const res = await login(name, PASSWORD, ip)

    expect(res.status).toBe(200)
  }
)

test('AU-5 valid login without X-Client-IP gets 500 client_ip_missing', async () => {
  const { login: name } = await makeAccount()

  const res = await postLogin({ login: name, password: PASSWORD })

  expect(res.status).toBe(500)
  expect(await res.json()).toEqual({ error: 'client_ip_missing' })
  expect(await sessionsOf(name)).toHaveLength(0)
})

test('AU-5 an empty X-Client-IP is the same as a missing one', async () => {
  const { login: name } = await makeAccount()

  const res = await postLogin({ login: name, password: PASSWORD }, { 'X-Client-IP': '' })

  expect(res.status).toBe(500)
  expect(await res.json()).toEqual({ error: 'client_ip_missing' })
  expect(await sessionsOf(name)).toHaveLength(0)
})

test('AU-6 a live session gets 200 with the account', async () => {
  const { login: name } = await makeAccount({ name: 'Влад' })
  const token = await loginToken(name, PASSWORD)

  const res = await me(token)

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ account: { login: name, name: 'Влад', isOwner: false } })
})

test('AU-6 no cookie gets 401 unauthorized', async () => {
  const res = await app.request('/admin/me')

  expect(res.status).toBe(401)
  expect(await res.json()).toEqual({ error: 'unauthorized' })
})

test('AU-6 an unknown token gets 401 unauthorized', async () => {
  const res = await me(`unknown-${uid()}`)

  expect(res.status).toBe(401)
  expect(await res.json()).toEqual({ error: 'unauthorized' })
})

test.each([
  { title: 'expired a day ago', offset: -DAY },
  { title: 'expires exactly now', offset: 0 },
])('AU-6 a session that $title gets 401', async ({ offset }) => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-03-01T00:00:00Z'))
  const { login: name } = await makeAccount()
  const token = await loginToken(name, PASSWORD)
  await db
    .update(adminSessions)
    .set({ expiresAt: new Date(Date.now() + offset) })
    .where(eq(adminSessions.accountId, await accountId(name)))

  const res = await me(token)

  expect(res.status).toBe(401)
  expect(await res.json()).toEqual({ error: 'unauthorized' })
})

test('AU-6 a session of an account disabled after login gets 401 at once', async () => {
  const { login: name } = await makeAccount()
  const token = await loginToken(name, PASSWORD)
  await db.update(adminAccounts).set({ isActive: false }).where(eq(adminAccounts.login, name))

  const res = await me(token)

  expect(res.status).toBe(401)
  expect(await res.json()).toEqual({ error: 'unauthorized' })
})

test('AU-7 a session with 28 days left is prolonged to 30 days and the cookie is set again', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-03-01T00:00:00Z'))
  const { login: name } = await makeAccount()
  const token = await loginToken(name, PASSWORD)
  await db
    .update(adminSessions)
    .set({ expiresAt: new Date(Date.now() + 28 * DAY) })
    .where(eq(adminSessions.accountId, await accountId(name)))

  const res = await me(token)

  expect(res.status).toBe(200)
  const line = cookieHeader(res)!
  expect(line.split(';')[0]).toBe(`admin_session=${token}`)
  expect(cookieAttributes(line).toSorted()).toEqual(
    ['HttpOnly', 'Max-Age=2592000', 'Path=/', 'SameSite=Lax'].toSorted()
  )
  const [session] = await sessionsOf(name)
  expect(session!.expiresAt.getTime()).toBe(Date.now() + 30 * DAY)
})

test('AU-7 a session with 29 days minus a minute left is still prolonged', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-03-01T00:00:00Z'))
  const { login: name } = await makeAccount()
  const token = await loginToken(name, PASSWORD)
  await db
    .update(adminSessions)
    .set({ expiresAt: new Date(Date.now() + 29 * DAY - MINUTE) })
    .where(eq(adminSessions.accountId, await accountId(name)))

  const res = await me(token)

  expect(cookieHeader(res)).toBeDefined()
  const [session] = await sessionsOf(name)
  expect(session!.expiresAt.getTime()).toBe(Date.now() + 30 * DAY)
})

test.each([
  { title: 'just created by login', left: 30 * DAY },
  { title: 'with exactly 29 days left', left: 29 * DAY },
])('AU-7 a session $title is not rewritten and gets no cookie', async ({ left }) => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-03-01T00:00:00Z'))
  const { login: name } = await makeAccount()
  const token = await loginToken(name, PASSWORD)
  const expiresAt = new Date(Date.now() + left)
  await db
    .update(adminSessions)
    .set({ expiresAt })
    .where(eq(adminSessions.accountId, await accountId(name)))

  const res = await me(token)

  expect(res.status).toBe(200)
  expect(res.headers.getSetCookie()).toEqual([])
  const [session] = await sessionsOf(name)
  expect(session!.expiresAt.getTime()).toBe(expiresAt.getTime())
})

test('AU-8 logout removes only this session, clears the cookie, other sessions keep working', async () => {
  const { login: name } = await makeAccount()
  const first = await loginToken(name, PASSWORD)
  const second = await loginToken(name, PASSWORD)

  const res = await app.request('/admin/logout', { method: 'POST', headers: { Cookie: `admin_session=${first}` } })

  expect(res.status).toBe(204)
  expect(await res.text()).toBe('')
  const line = cookieHeader(res)!
  expect(line.split(';')[0]).toBe('admin_session=')
  expect(cookieAttributes(line).toSorted()).toEqual(['HttpOnly', 'Max-Age=0', 'Path=/', 'SameSite=Lax'].toSorted())
  expect(await sessionsOf(name)).toHaveLength(1)
  expect((await me(first)).status).toBe(401)
  expect((await me(second)).status).toBe(200)
})

test.each([
  { title: 'no cookie', headers: {} as Record<string, string> },
  { title: 'an unknown token', headers: { Cookie: 'admin_session=unknown-token' } },
])('AU-8 logout with $title is still 204', async ({ headers }) => {
  const res = await app.request('/admin/logout', { method: 'POST', headers })

  expect(res.status).toBe(204)
})

test.each([
  { title: 'login', path: '/admin/login', method: 'POST' },
  { title: 'me', path: '/admin/me', method: 'GET' },
  { title: 'logout', path: '/admin/logout', method: 'POST' },
])('AU-9 $title with X-Site gets 404 not_found', async ({ path, method }) => {
  const res = await app.request(path, { method, headers: { 'X-Site': 'some-site' } })

  expect(res.status).toBe(404)
  expect(await res.json()).toEqual({ error: 'not_found' })
})

test('AU-9 a valid login with X-Site creates no session', async () => {
  const { login: name } = await makeAccount()

  const res = await postLogin({ login: name, password: PASSWORD }, { 'X-Client-IP': uniqueIp(), 'X-Site': 'some-site' })

  expect(res.status).toBe(404)
  expect(await res.json()).toEqual({ error: 'not_found' })
  expect(res.headers.getSetCookie()).toEqual([])
  expect(await sessionsOf(name)).toHaveLength(0)
})

test('AU-9 a live session is refused with X-Site on /admin/me', async () => {
  const { login: name } = await makeAccount()
  const token = await loginToken(name, PASSWORD)

  const res = await me(token, { 'X-Site': 'some-site' })

  expect(res.status).toBe(404)
})

test('AU-10 in production the login cookie and the prolongation cookie carry Secure', async () => {
  const { login: name } = await makeAccount()
  vi.stubEnv('NODE_ENV', 'production')
  vi.resetModules()
  const { app: prodApp } = await import('../src/app.ts')

  const res = await login(name, PASSWORD, uniqueIp(), prodApp)

  expect(res.status).toBe(200)
  expect(cookieAttributes(cookieHeader(res)!)).toContain('Secure')
  const token = cookieToken(res)
  await db
    .update(adminSessions)
    .set({ expiresAt: new Date(Date.now() + 28 * DAY) })
    .where(eq(adminSessions.accountId, await accountId(name)))
  const prolonged = await prodApp.request('/admin/me', { headers: { Cookie: `admin_session=${token}` } })
  expect(prolonged.status).toBe(200)
  expect(cookieAttributes(cookieHeader(prolonged)!)).toContain('Secure')
})

test('AU-10 outside production neither cookie carries Secure', async () => {
  const { login: name } = await makeAccount()
  const res = await login(name, PASSWORD, uniqueIp())
  const token = cookieToken(res)
  await db
    .update(adminSessions)
    .set({ expiresAt: new Date(Date.now() + 28 * DAY) })
    .where(eq(adminSessions.accountId, await accountId(name)))

  const prolonged = await me(token)

  expect(cookieAttributes(cookieHeader(res)!)).not.toContain('Secure')
  expect(cookieAttributes(cookieHeader(prolonged)!)).not.toContain('Secure')
})

async function rowsWhere(condition: ReturnType<typeof ilike>) {
  const [row] = await db.select({ n: count() }).from(adminAccounts).where(condition)
  return row!.n
}

test('AU-11 createAccount stores a normalized login, trimmed name, active flag and allows login', async () => {
  const suffix = uid()

  const result = await createAccount({
    login: `Olga-${suffix}`,
    name: '  Ольга ',
    password: 'long-enough',
    isOwner: true,
  })

  expect(result).toEqual({ ok: true, account: { login: `olga-${suffix}`, name: 'Ольга', isOwner: true } })
  const rows = await db
    .select()
    .from(adminAccounts)
    .where(eq(adminAccounts.login, `olga-${suffix}`))
  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({ name: 'Ольга', isOwner: true, isActive: true })
  const res = await login(`olga-${suffix}`, 'long-enough', uniqueIp())
  expect(res.status).toBe(200)
})

test('AU-11 a login taken after normalization is reported as taken', async () => {
  const suffix = uid()
  await createAccount({ login: `olga-${suffix}`, name: 'Ольга', password: 'long-enough', isOwner: false })
  const ownRows = ilike(adminAccounts.login, `%olga-${suffix}%`)
  const before = await rowsWhere(ownRows)

  const result = await createAccount({
    login: ` OLGA-${suffix}`,
    name: 'Другая',
    password: 'long-enough',
    isOwner: false,
  })

  expect(result).toEqual({ ok: false, problems: { login: 'taken' } })
  expect(before).toBe(1)
  expect(await rowsWhere(ownRows)).toBe(1)
})

test('AU-11 all field problems come back at once and no row is created', async () => {
  const wouldBeCreated = or(ilike(adminAccounts.login, '%о%'), eq(adminAccounts.name, ''))!
  const before = await rowsWhere(wouldBeCreated)

  const result = await createAccount({ login: 'о', name: '', password: 'short', isOwner: false })

  expect(result).toEqual({ ok: false, problems: { login: 'format', name: 'empty', password: 'too_short' } })
  expect(await rowsWhere(wouldBeCreated)).toBe(before)
})

test('AU-12 two accounts with one password get different salted scrypt hashes without the password', async () => {
  const first = await makeAccount({ password: 'same-password' })
  const second = await makeAccount({ password: 'same-password' })

  const [a] = await db.select().from(adminAccounts).where(eq(adminAccounts.login, first.login))
  const [b] = await db.select().from(adminAccounts).where(eq(adminAccounts.login, second.login))

  expect(a!.passwordHash.startsWith('scrypt$')).toBe(true)
  expect(b!.passwordHash.startsWith('scrypt$')).toBe(true)
  expect(a!.passwordHash).not.toBe(b!.passwordHash)
  expect(a!.passwordHash).not.toContain('same-password')
  expect(b!.passwordHash).not.toContain('same-password')
})

test('AU-12 password_hash has six parts, scrypt, three integers, salt and key', async () => {
  const { login: name } = await makeAccount({ password: 'same-password' })

  const [row] = await db.select().from(adminAccounts).where(eq(adminAccounts.login, name))

  const parts = row!.passwordHash.split('$')
  expect(parts).toHaveLength(6)
  expect(parts[0]).toBe('scrypt')
  for (const part of parts.slice(1, 4)) {
    expect(part).toMatch(/^\d+$/)
  }
  expect(parts[4]!.length).toBeGreaterThan(0)
  expect(parts[5]!.length).toBeGreaterThan(0)
})
