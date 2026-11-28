import { randomInt, randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, expect, test } from 'vitest'
import { createAccount } from '../src/admin/accounts.ts'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { adminAccounts } from '../src/db/schema.ts'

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

async function makeAccount(options: { isOwner?: boolean; name?: string; password?: string } = {}) {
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

function postLogin(login: string, password: string, ip: string | undefined) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (ip !== undefined) {
    headers['X-Client-IP'] = ip
  }
  return app.request('/admin/login', { method: 'POST', headers, body: JSON.stringify({ login, password }) })
}

function tokenOf(res: Response) {
  const line = res.headers.getSetCookie().find(part => part.startsWith('admin_session='))
  if (!line) {
    throw new Error('no admin_session cookie in response')
  }
  return line.split(';')[0]!.slice('admin_session='.length)
}

async function signIn(login: string, password = PASSWORD, ip = uniqueIp()): Promise<Actor> {
  const res = await postLogin(login, password, ip)
  expect(res.status).toBe(200)
  return { login, password, token: tokenOf(res), ip }
}

async function makeActor(options: { isOwner?: boolean; name?: string; password?: string } = {}) {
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
    payload = typeof body === 'string' ? body : JSON.stringify(body)
  }
  return app.request(path, { method, headers, body: payload })
}

function listAccounts(token: string | undefined) {
  return call('GET', '/admin/accounts', token)
}

function patchAccount(token: string, login: string, body: unknown) {
  return call('PATCH', `/admin/accounts/${encodeURIComponent(login)}`, token, body)
}

function putPassword(token: string, login: string, password: unknown) {
  return call('PUT', `/admin/accounts/${encodeURIComponent(login)}/password`, token, { password })
}

function changeOwnPassword(actor: Actor, currentPassword: unknown, newPassword: unknown) {
  return call('POST', '/admin/me/password', actor.token, { currentPassword, newPassword }, { 'X-Client-IP': actor.ip })
}

function meStatus(token: string) {
  return app.request('/admin/me', { headers: { Cookie: `admin_session=${token}` } })
}

async function rowOf(login: string) {
  const [row] = await db.select().from(adminAccounts).where(eq(adminAccounts.login, login))
  return row
}

async function canLogIn(login: string, password: string) {
  const res = await postLogin(login, password, uniqueIp())
  return res.status
}

// AA-1

test('AA-1 a manager cannot create an account and nothing is created', async () => {
  const mgr = await makeActor()
  const login = `boss${uid()}`

  const res = await call('POST', '/admin/accounts', mgr.token, {
    login,
    name: 'X',
    password: 'boss2-pass',
    isOwner: true,
  })

  expect(res.status).toBe(403)
  expect(await res.json()).toEqual({ error: 'owners_only' })
  expect(await rowOf(login)).toBeUndefined()
})

test('AA-1 a manager cannot set another account password', async () => {
  const own = await makeAccount({ isOwner: true })
  const mgr = await makeActor()

  const res = await putPassword(mgr.token, own.login, 'mgr-owns-it')

  expect(res.status).toBe(403)
  expect(await res.json()).toEqual({ error: 'owners_only' })
  expect(await canLogIn(own.login, own.password)).toBe(200)
  expect(await canLogIn(own.login, 'mgr-owns-it')).toBe(401)
})

test('AA-1 a manager cannot disable an account', async () => {
  const olga = await makeAccount()
  const mgr = await makeActor()

  const res = await patchAccount(mgr.token, olga.login, { isActive: false })

  expect(res.status).toBe(403)
  expect(await res.json()).toEqual({ error: 'owners_only' })
  expect((await rowOf(olga.login))!.isActive).toBe(true)
})

test('AA-1 a manager cannot list accounts', async () => {
  const mgr = await makeActor()

  const res = await listAccounts(mgr.token)

  expect(res.status).toBe(403)
  expect(await res.json()).toEqual({ error: 'owners_only' })
})

test('AA-1 a manager on an unknown login gets 403 owners_only, not 404', async () => {
  const mgr = await makeActor()

  const res = await patchAccount(mgr.token, `ghost${uid()}`, { name: 'X' })

  expect(res.status).toBe(403)
  expect(await res.json()).toEqual({ error: 'owners_only' })
})

test('AA-1 a manager with a broken body still gets 403 owners_only, not 400', async () => {
  const mgr = await makeActor()

  const res = await call('POST', '/admin/accounts', mgr.token, 'not json')

  expect(res.status).toBe(403)
  expect(await res.json()).toEqual({ error: 'owners_only' })
})

test.each([
  ['GET', '/admin/accounts', undefined],
  ['POST', '/admin/accounts', { login: 'x', name: 'X', password: 'long-enough', isOwner: false }],
  ['PATCH', '/admin/accounts/someone', { name: 'X' }],
  ['PUT', '/admin/accounts/someone/password', { password: 'long-enough' }],
])('AA-1 %s %s without a cookie is 401', async (method, path, body) => {
  const res = await call(method, path, undefined, body)

  expect(res.status).toBe(401)
  expect(await res.json()).toEqual({ error: 'unauthorized' })
})

// AA-2

test('AA-2 the list is in creation order, includes disabled accounts and has exactly the AccountRow fields', async () => {
  const zoe = await makeAccount({ name: 'Зоя' })
  await db.update(adminAccounts).set({ isActive: false }).where(eq(adminAccounts.login, zoe.login))
  const ann = await makeAccount({ isOwner: true, name: 'Анна' })
  const annSession = await signIn(ann.login, ann.password)

  const res = await listAccounts(annSession.token)

  expect(res.status).toBe(200)
  const body = (await res.json()) as { accounts: { login: string }[] }
  const mine = body.accounts.filter(row => row.login === zoe.login || row.login === ann.login)
  expect(mine).toEqual([
    { login: zoe.login, name: 'Зоя', isOwner: false, isActive: false },
    { login: ann.login, name: 'Анна', isOwner: true, isActive: true },
  ])
})

// AA-3

test('AA-3 an owner creates an account, the login is normalized and the new account can sign in', async () => {
  const own = await makeActor({ isOwner: true })
  const login = `nina${uid()}`

  const res = await call('POST', '/admin/accounts', own.token, {
    login: ` ${login.toUpperCase()} `,
    name: 'Нина',
    password: 'nina-pass-1',
    isOwner: true,
  })

  expect(res.status).toBe(201)
  expect(await res.json()).toEqual({ account: { login, name: 'Нина', isOwner: true, isActive: true } })
  expect(await canLogIn(login, 'nina-pass-1')).toBe(200)
})

test('AA-3 all field problems are returned at once', async () => {
  const own = await makeActor({ isOwner: true })
  const nina = await makeAccount()

  const res = await call('POST', '/admin/accounts', own.token, {
    login: nina.login.toUpperCase(),
    name: '',
    password: 'short',
    isOwner: false,
  })

  expect(res.status).toBe(422)
  expect(await res.json()).toEqual({
    error: 'invalid_account',
    problems: { login: 'taken', name: 'empty', password: 'too_short' },
  })
})

// AA-4

test('AA-4 a rename trims the name and leaves isOwner and isActive alone', async () => {
  const own = await makeActor({ isOwner: true })
  const own2 = await makeAccount({ isOwner: true, name: 'Олег' })
  await db.update(adminAccounts).set({ isActive: false }).where(eq(adminAccounts.login, own2.login))

  const res = await patchAccount(own.token, own2.login, { name: '  Олег Петрович ' })

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({
    account: { login: own2.login, name: 'Олег Петрович', isOwner: true, isActive: false },
  })
  expect((await rowOf(own2.login))!.name).toBe('Олег Петрович')
})

test('AA-4 a blank name is a 422 problem and the name stays', async () => {
  const own = await makeActor({ isOwner: true })
  const own2 = await makeAccount({ isOwner: true, name: 'Олег' })

  const res = await patchAccount(own.token, own2.login, { name: '  ' })

  expect(res.status).toBe(422)
  expect(await res.json()).toEqual({ error: 'invalid_account', problems: { name: 'empty' } })
  expect((await rowOf(own2.login))!.name).toBe('Олег')
})

test('AA-4 changing only isOwner leaves the name and isActive alone', async () => {
  const own = await makeActor({ isOwner: true })
  const mgr = await makeAccount({ name: 'Марк' })

  const res = await patchAccount(own.token, mgr.login, { isOwner: true })

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ account: { login: mgr.login, name: 'Марк', isOwner: true, isActive: true } })
})

// AA-5

test('AA-5 an owner cannot drop his own isOwner, even through another letter case', async () => {
  const own = await makeActor({ isOwner: true })

  const res = await patchAccount(own.token, own.login.toUpperCase(), { isOwner: false })

  expect(res.status).toBe(403)
  expect(await res.json()).toEqual({ error: 'not_for_self' })
  expect((await rowOf(own.login))!.isOwner).toBe(true)
})

test('AA-5 an owner cannot send his own isActive even with the same value', async () => {
  const own = await makeActor({ isOwner: true })

  const res = await patchAccount(own.token, own.login, { isActive: true })

  expect(res.status).toBe(403)
  expect(await res.json()).toEqual({ error: 'not_for_self' })
})

test('AA-5 an owner can rename himself', async () => {
  const own = await makeActor({ isOwner: true })

  const res = await patchAccount(own.token, own.login, { name: 'Сергей' })

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ account: { login: own.login, name: 'Сергей', isOwner: true, isActive: true } })
})

// AA-6

test('AA-6 disabling through PATCH closes its sessions and blocks its login, other sessions live', async () => {
  const own = await makeActor({ isOwner: true })
  const own2 = await makeActor({ isOwner: true })
  const kate = await makeActor()

  const res = await patchAccount(own.token, own2.login, { isActive: false })
  expect(res.status).toBe(200)

  expect((await listAccounts(own2.token)).status).toBe(401)
  expect((await meStatus(own2.token)).status).toBe(401)
  expect(await canLogIn(own2.login, own2.password)).toBe(401)
  expect((await meStatus(kate.token)).status).toBe(200)
  expect((await meStatus(own.token)).status).toBe(200)
})

test('AA-6 re-enabling lets the old password in but does not revive closed sessions', async () => {
  const own = await makeActor({ isOwner: true })
  const mgr = await makeActor()

  expect((await patchAccount(own.token, mgr.login, { isActive: false })).status).toBe(200)
  const res = await patchAccount(own.token, mgr.login, { isActive: true })

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ account: { login: mgr.login, name: 'Влад', isOwner: false, isActive: true } })
  expect((await meStatus(mgr.token)).status).toBe(401)
  expect(await canLogIn(mgr.login, mgr.password)).toBe(200)
})

// AA-7

test('AA-7 a demoted owner loses access at once and /admin/me shows the new role', async () => {
  const own = await makeActor({ isOwner: true })
  const own2 = await makeActor({ isOwner: true })

  const res = await patchAccount(own.token, own2.login, { isOwner: false })
  expect(res.status).toBe(200)

  const list = await listAccounts(own2.token)
  expect(list.status).toBe(403)
  expect(await list.json()).toEqual({ error: 'owners_only' })
  const meRes = await meStatus(own2.token)
  expect(meRes.status).toBe(200)
  expect(((await meRes.json()) as { account: { isOwner: boolean } }).account.isOwner).toBe(false)
})

test('AA-7 a promoted manager gets access on the next request', async () => {
  const own = await makeActor({ isOwner: true })
  const mgr = await makeActor()
  expect((await listAccounts(mgr.token)).status).toBe(403)

  await patchAccount(own.token, mgr.login, { isOwner: true })

  expect((await listAccounts(mgr.token)).status).toBe(200)
})

// AA-8

test('AA-8 an owner sets another password: old one is dead, only that account sessions are closed', async () => {
  const own = await makeActor({ isOwner: true })
  const mgr = await makeActor()
  const mgrSecond = await signIn(mgr.login, mgr.password)
  const kate = await makeActor()

  const res = await putPassword(own.token, mgr.login, 'new-mgr-pass')

  expect(res.status).toBe(204)
  expect(await res.text()).toBe('')
  expect((await meStatus(mgr.token)).status).toBe(401)
  expect((await meStatus(mgrSecond.token)).status).toBe(401)
  expect((await meStatus(kate.token)).status).toBe(200)
  expect((await meStatus(own.token)).status).toBe(200)
  expect(await canLogIn(mgr.login, mgr.password)).toBe(401)
  expect(await canLogIn(mgr.login, 'new-mgr-pass')).toBe(200)
})

test('AA-8 a too short password is a 422 problem and nothing changes', async () => {
  const own = await makeActor({ isOwner: true })
  const mgr = await makeActor()

  const res = await putPassword(own.token, mgr.login, 'short')

  expect(res.status).toBe(422)
  expect(await res.json()).toEqual({ error: 'invalid_account', problems: { password: 'too_short' } })
  expect(await canLogIn(mgr.login, mgr.password)).toBe(200)
  expect((await meStatus(mgr.token)).status).toBe(200)
})

test('AA-8 an owner cannot set his own password through this route', async () => {
  const own = await makeActor({ isOwner: true })

  const res = await putPassword(own.token, own.login.toUpperCase(), 'new-own-pass')

  expect(res.status).toBe(403)
  expect(await res.json()).toEqual({ error: 'not_for_self' })
  expect(await canLogIn(own.login, own.password)).toBe(200)
  expect(await canLogIn(own.login, 'new-own-pass')).toBe(401)
})

// AA-9

test('AA-9 own password change keeps the current session, closes the others of this account only', async () => {
  const deviceA = await makeActor()
  const deviceB = await signIn(deviceA.login, deviceA.password)
  const kate = await makeActor()

  const res = await changeOwnPassword(deviceA, deviceA.password, 'mgr-new-pass')

  expect(res.status).toBe(204)
  expect(await res.text()).toBe('')
  expect((await meStatus(deviceA.token)).status).toBe(200)
  expect((await meStatus(deviceB.token)).status).toBe(401)
  expect((await meStatus(kate.token)).status).toBe(200)
  expect(await canLogIn(deviceA.login, deviceA.password)).toBe(401)
  expect(await canLogIn(deviceA.login, 'mgr-new-pass')).toBe(200)
})

test('AA-9 a wrong current password is a 422 and nothing changes', async () => {
  const mgr = await makeActor()
  const other = await signIn(mgr.login, mgr.password)

  const res = await changeOwnPassword(mgr, 'wrong-pass-1', 'mgr-new-pass')

  expect(res.status).toBe(422)
  expect(await res.json()).toEqual({ error: 'wrong_current_password' })
  expect((await meStatus(other.token)).status).toBe(200)
  expect(await canLogIn(mgr.login, mgr.password)).toBe(200)
  expect(await canLogIn(mgr.login, 'mgr-new-pass')).toBe(401)
})

test('AA-9 a too short new password is a 422 problem and nothing changes', async () => {
  const mgr = await makeActor()
  const other = await signIn(mgr.login, mgr.password)

  const res = await changeOwnPassword(mgr, mgr.password, 'short')

  expect(res.status).toBe(422)
  expect(await res.json()).toEqual({ error: 'invalid_account', problems: { password: 'too_short' } })
  expect((await meStatus(other.token)).status).toBe(200)
  expect(await canLogIn(mgr.login, mgr.password)).toBe(200)
})

test('AA-9 without a cookie the change is 401', async () => {
  const res = await call(
    'POST',
    '/admin/me/password',
    undefined,
    { currentPassword: PASSWORD, newPassword: 'mgr-new-pass' },
    { 'X-Client-IP': uniqueIp() }
  )

  expect(res.status).toBe(401)
  expect(await res.json()).toEqual({ error: 'unauthorized' })
})

test('AA-9 an owner changes his own password the same way', async () => {
  const own = await makeActor({ isOwner: true })

  const res = await changeOwnPassword(own, own.password, 'owner-new-pass')

  expect(res.status).toBe(204)
  expect(await canLogIn(own.login, 'owner-new-pass')).toBe(200)
})

// AA-10

test('AA-10 the login in the address is matched after normalization', async () => {
  const own = await makeActor({ isOwner: true })
  const mgr = await makeAccount({ name: 'Влад' })

  const res = await call('PATCH', `/admin/accounts/%20${mgr.login.toUpperCase()}%20`, own.token, { name: 'Владислав' })

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({
    account: { login: mgr.login, name: 'Владислав', isOwner: false, isActive: true },
  })
})

test('AA-10 an unknown login is 404 account_not_found', async () => {
  const own = await makeActor({ isOwner: true })

  const res = await patchAccount(own.token, `ghost${uid()}`, { name: 'X' })

  expect(res.status).toBe(404)
  expect(await res.json()).toEqual({ error: 'account_not_found' })
})

test('AA-10 an unknown login on the password route is 404 account_not_found', async () => {
  const own = await makeActor({ isOwner: true })

  const res = await putPassword(own.token, `ghost${uid()}`, 'long-enough-pass')

  expect(res.status).toBe(404)
  expect(await res.json()).toEqual({ error: 'account_not_found' })
})

// AA-11

test('AA-11 PATCH without any field is 400', async () => {
  const own = await makeActor({ isOwner: true })
  const mgr = await makeAccount()

  const res = await patchAccount(own.token, mgr.login, {})

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
})

test('AA-11 a field of the wrong type is 400 and nothing changes', async () => {
  const own = await makeActor({ isOwner: true })
  const mgr = await makeAccount()

  const res = await patchAccount(own.token, mgr.login, { isActive: 'no' })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect((await rowOf(mgr.login))!.isActive).toBe(true)
})

test('AA-11 an extra login field is ignored and the login stays', async () => {
  const own = await makeActor({ isOwner: true })
  const mgr = await makeAccount()

  const res = await patchAccount(own.token, mgr.login, { name: 'Влад', login: 'hacker' })

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ account: { login: mgr.login, name: 'Влад', isOwner: false, isActive: true } })
  expect(await rowOf('hacker')).toBeUndefined()
})

test('AA-11 a POST body that is not JSON is 400', async () => {
  const own = await makeActor({ isOwner: true })

  const res = await call('POST', '/admin/accounts', own.token, 'not json')

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
})

test('AA-11 a non-string newPassword on own password change is 400', async () => {
  const mgr = await makeActor()

  const res = await changeOwnPassword(mgr, mgr.password, 12345678)

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(await canLogIn(mgr.login, mgr.password)).toBe(200)
})

test('AA-11 a non-string password on PUT is 400 and the old password still works', async () => {
  const own = await makeActor({ isOwner: true })
  const mgr = await makeAccount()

  const res = await putPassword(own.token, mgr.login, 12345678)

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(await canLogIn(mgr.login, mgr.password)).toBe(200)
})

test('AA-11 POST without isOwner is 400 and no account is created', async () => {
  const own = await makeActor({ isOwner: true })
  const login = `nina${uid()}`

  const res = await call('POST', '/admin/accounts', own.token, { login, name: 'Нина', password: 'nina-pass-1' })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(await rowOf(login)).toBeUndefined()
})

// AA-12

test('AA-12 after 10 wrong current passwords even the right one gets 429 with Retry-After and the hash stays', async () => {
  const mgr = await makeActor()
  const hashBefore = (await rowOf(mgr.login))!.passwordHash
  for (let i = 0; i < 10; i++) {
    const wrong = await changeOwnPassword(mgr, `wrong-pass-${i}`, 'mgr-new-pass')
    expect(wrong.status).toBe(422)
  }

  const res = await changeOwnPassword(mgr, mgr.password, 'mgr-new-pass')

  expect(res.status).toBe(429)
  expect(await res.json()).toEqual({ error: 'too_many_attempts' })
  expect(Number(res.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1)
  expect((await rowOf(mgr.login))!.passwordHash).toBe(hashBefore)
})

test('AA-12 the login counter is common with sign-in, from another address too', async () => {
  const mgr = await makeActor()
  for (let i = 0; i < 10; i++) {
    await changeOwnPassword(mgr, `wrong-pass-${i}`, 'mgr-new-pass')
  }

  const res = await postLogin(mgr.login, mgr.password, uniqueIp())

  expect(res.status).toBe(429)
  expect(await res.json()).toEqual({ error: 'too_many_attempts' })
})

test('AA-12 without X-Client-IP the password change is 500 client_ip_missing', async () => {
  const mgr = await makeActor()

  const res = await call('POST', '/admin/me/password', mgr.token, {
    currentPassword: mgr.password,
    newPassword: 'mgr-new-pass',
  })

  expect(res.status).toBe(500)
  expect(await res.json()).toEqual({ error: 'client_ip_missing' })
  expect(await canLogIn(mgr.login, mgr.password)).toBe(200)
})

async function burnAttempts(actor: Actor, count = 10) {
  for (let i = 0; i < count; i++) {
    const res = await changeOwnPassword(actor, `wrong-pass-${i}`, 'mgr-new-pass')
    expect(res.status).toBe(422)
  }
}

test('AA-12 after 10 wrong attempts the right current password from another address is 429 and the hash stays', async () => {
  const mgr = await makeActor()
  const hashBefore = (await rowOf(mgr.login))!.passwordHash
  await burnAttempts(mgr)

  const res = await changeOwnPassword({ ...mgr, ip: uniqueIp() }, mgr.password, 'mgr-new-pass')

  expect(res.status).toBe(429)
  expect(await res.json()).toEqual({ error: 'too_many_attempts' })
  expect(res.headers.get('Retry-After')).not.toBeNull()
  expect((await rowOf(mgr.login))!.passwordHash).toBe(hashBefore)
})

test('AA-12 the address counter is common with sign-in of another login', async () => {
  const mgr = await makeActor()
  const kate = await makeAccount()
  await burnAttempts(mgr)

  const res = await postLogin(kate.login, kate.password, mgr.ip)

  expect(res.status).toBe(429)
  expect(await res.json()).toEqual({ error: 'too_many_attempts' })
})

test('AA-12 40 simultaneous wrong changes give exactly 10 answers 422 and 30 answers 429', async () => {
  const mgr = await makeActor()

  const results = await Promise.all(
    Array.from({ length: 40 }, () => changeOwnPassword(mgr, 'wrong-pass-1', 'mgr-new-pass'))
  )

  const statuses = results.map(res => res.status)
  expect(statuses.filter(status => status === 422)).toHaveLength(10)
  expect(statuses.filter(status => status === 429)).toHaveLength(30)
  for (const res of results.filter(res => res.status === 422)) {
    expect(await res.json()).toEqual({ error: 'wrong_current_password' })
  }
})

test('AA-12 a wrong current password with an invalid new one is 422 wrong_current_password and counts as an attempt', async () => {
  const mgr = await makeActor()

  const res = await changeOwnPassword(mgr, 'wrong-pass-1', 'short')

  expect(res.status).toBe(422)
  expect(await res.json()).toEqual({ error: 'wrong_current_password' })
  await burnAttempts(mgr, 9)
  expect((await changeOwnPassword(mgr, mgr.password, 'mgr-new-pass')).status).toBe(429)
})

test('AA-12 the owner PUT of a password does not touch the attempt counters', async () => {
  const own = await makeActor({ isOwner: true })
  const mgr = await makeActor()
  for (let i = 0; i < 12; i++) {
    const put = await call(
      'PUT',
      `/admin/accounts/${encodeURIComponent(mgr.login)}/password`,
      own.token,
      { password: 'short' },
      { 'X-Client-IP': mgr.ip }
    )
    expect(put.status).toBe(422)
  }

  expect((await postLogin(mgr.login, mgr.password, mgr.ip)).status).toBe(200)
  expect((await changeOwnPassword(mgr, mgr.password, 'mgr-new-pass')).status).toBe(204)
})
