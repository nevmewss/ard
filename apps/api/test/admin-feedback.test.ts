import { randomInt, randomUUID } from 'node:crypto'
import { desc, eq } from 'drizzle-orm'
import { afterAll, afterEach, expect, test, vi } from 'vitest'
import { createAccount } from '../src/admin/accounts.ts'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { adminJournal } from '../src/db/schema.ts'

// A13-n are the numbered rules of the admin feedback

const PASSWORD = 'secret-pass-1'
const TOKEN = 'tg-secret-token-123'
const CHAT = '-100777'

const extraClients: { end: () => Promise<void> }[] = []

afterAll(async () => {
  await db.$client.end()
  await Promise.all(extraClients.map(client => client.end()))
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function uid() {
  return randomUUID().slice(0, 8)
}

function uniqueIp() {
  return `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`
}

async function makeActor(options: { isOwner?: boolean; name?: string } = {}) {
  const login = `u${uid()}`
  const result = await createAccount({
    login,
    name: options.name ?? 'Влад',
    password: PASSWORD,
    isOwner: options.isOwner ?? false,
  })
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

type App = typeof app

// The env is parsed when the app module loads, so each env case needs its own module instance
async function freshApp(env: Record<string, string>): Promise<App> {
  for (const [key, value] of Object.entries(env)) {
    vi.stubEnv(key, value)
  }
  vi.resetModules()
  const fresh = await import('../src/app.ts')
  const freshDb = await import('../src/db/client.ts')
  extraClients.push(freshDb.db.$client)
  return fresh.app
}

function send(token: string | undefined, body: unknown, target: App = app) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token !== undefined) {
    headers.Cookie = `admin_session=${token}`
  }
  return target.request('/admin/feedback', { method: 'POST', headers, body: JSON.stringify(body) })
}

function rowsOf(login: string) {
  return db.select().from(adminJournal).where(eq(adminJournal.login, login)).orderBy(desc(adminJournal.id))
}

function stubTelegram(impl: () => Promise<Response> = async () => new Response('{"ok":true}', { status: 200 })) {
  const fetchMock = vi.fn(impl)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function enableTelegram() {
  return freshApp({ FEEDBACK_BOT_TOKEN: TOKEN, FEEDBACK_CHAT_ID: CHAT })
}

test('A13-1 text is trimmed at the edges before it is stored', async () => {
  const actor = await makeActor()
  const res = await send(actor.token, { text: '  привет  ', page: '/orders' })
  expect(res.status).toBe(200)
  const rows = await rowsOf(actor.login)
  expect(rows).toHaveLength(1)
  expect(rows[0]!.products[0]!.title).toBe('привет')
})

test.each([
  ['spaces only', '   '],
  ['empty', ''],
  ['whitespace and newlines', ' \n\t '],
])('A13-1 %s text is 400 and writes nothing', async (_name, text) => {
  const actor = await makeActor()
  const fetchMock = stubTelegram()
  const target = await enableTelegram()
  const res = await send(actor.token, { text, page: '/orders' }, target)
  expect(res.status).toBe(400)
  expect(await rowsOf(actor.login)).toHaveLength(0)
  expect(fetchMock).not.toHaveBeenCalled()
})

test('A13-2 2000 emoji characters pass and are stored whole', async () => {
  const actor = await makeActor()
  const text = '😀'.repeat(2000)
  const res = await send(actor.token, { text, page: '/orders' })
  expect(res.status).toBe(200)
  const rows = await rowsOf(actor.login)
  expect(rows[0]!.products[0]!.title).toBe(text)
})

test('A13-2 2001 characters is 400', async () => {
  const actor = await makeActor()
  const res = await send(actor.token, { text: 'я'.repeat(2001), page: '/orders' })
  expect(res.status).toBe(400)
  expect(await rowsOf(actor.login)).toHaveLength(0)
})

test('A13-2 200 character page passes, 201 is 400', async () => {
  const actor = await makeActor()
  const ok = await send(actor.token, { text: 'привет', page: '/' + 'a'.repeat(199) })
  expect(ok.status).toBe(200)
  const bad = await send(actor.token, { text: 'привет', page: '/' + 'a'.repeat(200) })
  expect(bad.status).toBe(400)
  expect(await rowsOf(actor.login)).toHaveLength(1)
})

test('A13-2 an extra field in the body is 400', async () => {
  const actor = await makeActor()
  const res = await send(actor.token, { text: 'привет', page: '/orders', extra: 1 })
  expect(res.status).toBe(400)
  expect(await rowsOf(actor.login)).toHaveLength(0)
})

test('A13-3 without a session it is 401 and writes nothing', async () => {
  const fetchMock = stubTelegram()
  const target = await enableTelegram()
  const res = await send(undefined, { text: 'привет', page: '/orders' }, target)
  expect(res.status).toBe(401)
  expect(fetchMock).not.toHaveBeenCalled()
})

test('A13-3 a non-owner account is accepted', async () => {
  const actor = await makeActor({ isOwner: false })
  const res = await send(actor.token, { text: 'привет', page: '/orders' })
  expect(res.status).toBe(200)
  expect(await rowsOf(actor.login)).toHaveLength(1)
})

test('A13-4 one request makes exactly one journal entry with the agreed shape', async () => {
  const actor = await makeActor({ name: 'Оля' })
  const res = await send(actor.token, { text: 'Всё сломалось', page: '/products/42' })
  expect(res.status).toBe(200)
  const rows = await rowsOf(actor.login)
  expect(rows).toHaveLength(1)
  const row = rows[0]!
  expect(row.action).toBe('Оставил отзыв')
  expect(row.scope).toBe('none')
  expect(row.siteId).toBeNull()
  expect(row.name).toBe('Оля')
  expect(row.products).toEqual([
    {
      sku: '-',
      title: 'Всё сломалось',
      changes: [{ field: 'страница', after: '/products/42' }],
    },
  ])
})

test('A13-4 an empty page is written as a dash', async () => {
  const actor = await makeActor()
  const res = await send(actor.token, { text: 'привет', page: '' })
  expect(res.status).toBe(200)
  const rows = await rowsOf(actor.login)
  expect(rows[0]!.products[0]!.changes[0]!.after).toBe('-')
})

test('A13-5 the fourth request in a minute is 429 and is not journaled', async () => {
  const actor = await makeActor()
  for (let i = 0; i < 3; i++) {
    expect((await send(actor.token, { text: `msg ${i}`, page: '/' })).status).toBe(200)
  }
  const res = await send(actor.token, { text: 'msg 3', page: '/' })
  expect(res.status).toBe(429)
  expect(await res.json()).toMatchObject({ error: 'too_many_requests' })
  expect(await rowsOf(actor.login)).toHaveLength(3)
})

test('A13-5 invalid requests do not use up the limit', async () => {
  const actor = await makeActor()
  for (let i = 0; i < 5; i++) {
    expect((await send(actor.token, { text: '   ', page: '/' })).status).toBe(400)
  }
  for (let i = 0; i < 3; i++) {
    expect((await send(actor.token, { text: `msg ${i}`, page: '/' })).status).toBe(200)
  }
})

test('A13-5 the limit is per account, a second account is not blocked', async () => {
  const first = await makeActor()
  const second = await makeActor()
  for (let i = 0; i < 3; i++) {
    await send(first.token, { text: `msg ${i}`, page: '/' })
  }
  expect((await send(first.token, { text: 'late', page: '/' })).status).toBe(429)
  expect((await send(second.token, { text: 'fine', page: '/' })).status).toBe(200)
})

test('A13-6 without both env vars fetch is not called', async () => {
  const actor = await makeActor()
  const fetchMock = stubTelegram()
  const target = await freshApp({ FEEDBACK_BOT_TOKEN: TOKEN })
  const res = await send(actor.token, { text: 'привет', page: '/orders' }, target)
  expect(res.status).toBe(200)
  expect(fetchMock).not.toHaveBeenCalled()
})

test('A13-6 with both env vars one POST goes to the bot with the message', async () => {
  const actor = await makeActor({ name: 'Оля' })
  const fetchMock = stubTelegram()
  const target = await enableTelegram()
  const res = await send(actor.token, { text: 'Всё сломалось', page: '/products/42' }, target)
  expect(res.status).toBe(200)
  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
  expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`)
  expect(init.method).toBe('POST')
  const sent = String(init.body)
  expect(sent).toContain(CHAT)
  expect(sent).toContain(`Обратная связь от Оля (${actor.login})`)
  expect(sent).toContain('Страница /products/42')
  expect(sent).toContain('Всё сломалось')
})

test.each([
  ['fetch rejects', () => Promise.reject(new Error(`boom ${TOKEN}`))],
  ['non-2xx answer', () => Promise.resolve(new Response('nope', { status: 500 }))],
])('A13-6 %s: request is still 200 and the entry is written', async (_name, impl) => {
  const actor = await makeActor()
  stubTelegram(impl)
  const target = await enableTelegram()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const res = await send(actor.token, { text: 'привет', page: '/orders' }, target)
  expect(res.status).toBe(200)
  expect(await rowsOf(actor.login)).toHaveLength(1)
})

test.each([
  ['fetch rejects with the token in the message', () => Promise.reject(new Error(`boom ${TOKEN}`))],
  ['non-2xx answer', () => Promise.resolve(new Response(`bad ${TOKEN}`, { status: 401 }))],
])('A13-7 %s: the token and the text never reach the log', async (_name, impl) => {
  const actor = await makeActor()
  stubTelegram(impl)
  const target = await enableTelegram()
  const spies = [
    vi.spyOn(console, 'error').mockImplementation(() => {}),
    vi.spyOn(console, 'warn').mockImplementation(() => {}),
    vi.spyOn(console, 'log').mockImplementation(() => {}),
  ]
  const res = await send(actor.token, { text: 'секретный текст', page: '/orders' }, target)
  expect(res.status).toBe(200)
  const logged = JSON.stringify(spies.flatMap(spy => spy.mock.calls))
  expect(logged).not.toContain(TOKEN)
  expect(logged).not.toContain('секретный текст')
})

test('A13-8 the owner sees the entry in the journal only with the no-site filter on', async () => {
  const owner = await makeActor({ isOwner: true })
  const res = await send(owner.token, { text: 'видно владельцу', page: '/orders' })
  expect(res.status).toBe(200)
  const list = async (query: string) => {
    const r = await app.request(`/admin/journal?person=${owner.login}&${query}`, {
      headers: { Cookie: `admin_session=${owner.token}` },
    })
    expect(r.status).toBe(200)
    return (await r.json()) as { entries: { action: string; scope: string }[] }
  }
  const shown = await list('noSite=1')
  expect(shown.entries.map(e => [e.action, e.scope])).toEqual([['Оставил отзыв', 'none']])
  expect((await list('noSite=0')).entries).toEqual([])
})
