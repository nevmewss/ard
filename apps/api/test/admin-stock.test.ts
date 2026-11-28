import { randomInt, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import { afterAll, beforeAll, expect, test } from 'vitest'

const PORT = 3193
const PASSWORD = 'secret-pass-1'

type AdminStockResponse = {
  at: string | null
  states: Record<string, { state: string; quantity?: number | null }> | null
}

let server: Server
let answer: { status: number; body: string } = { status: 200, body: '{}' }

function answerA() {
  return {
    status: 200,
    body: JSON.stringify({
      date: 'd',
      products: [
        { model: 'AK-in', quantity: 36, available: true },
        { model: 'AK-zero', quantity: 0, available: true },
        { model: 'AK-off ', quantity: 7, available: false },
      ],
    }),
  }
}

function statesOfA() {
  return {
    'AK-in': { state: 'inStock', quantity: 36 },
    'AK-zero': { state: 'out' },
    'AK-off': { state: 'disabled', quantity: 7 },
  }
}

function failing() {
  return { status: 500, body: '{}' }
}

beforeAll(async () => {
  process.env.OPENCART_STOCK_URL = `http://127.0.0.1:${PORT}/stock`
  server = createServer((_req, res) => {
    res.writeHead(answer.status, { 'Content-Type': 'application/json' })
    res.end(answer.body)
  })
  await new Promise<void>(resolve => server.listen(PORT, resolve))
})

afterAll(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()))
  const { db } = await import('../src/db/client.ts')
  await db.$client.end()
})

async function signIn(isOwner: boolean) {
  const { createAccount } = await import('../src/admin/accounts.ts')
  const { app } = await import('../src/app.ts')
  const login = `u${randomUUID().slice(0, 8)}`
  const created = await createAccount({ login, name: 'Влад', password: PASSWORD, isOwner })
  if (!created.ok) {
    throw new Error(`createAccount failed: ${JSON.stringify(created.problems)}`)
  }
  const res = await app.request('/admin/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Client-IP': `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`,
    },
    body: JSON.stringify({ login, password: PASSWORD }),
  })
  expect(res.status).toBe(200)
  const line = res.headers.getSetCookie().find(part => part.startsWith('admin_session='))
  return line!.split(';')[0]!
}

async function askStock(cookie: string) {
  const { app } = await import('../src/app.ts')
  const res = await app.request('/admin/stock', { headers: { Cookie: cookie } })
  return { status: res.status, body: (await res.json()) as AdminStockResponse }
}

test('AK-1 a manager with a live session gets 200', async () => {
  answer = answerA()

  const res = await askStock(await signIn(false))

  expect(res.status).toBe(200)
})

test('AK-1 a request without a cookie is 401 unauthorized', async () => {
  answer = answerA()
  const { app } = await import('../src/app.ts')

  const res = await app.request('/admin/stock')

  expect(res.status).toBe(401)
  expect(await res.json()).toEqual({ error: 'unauthorized' })
})

test('AK-2 the owner gets the states of the whole answer and at inside the request window', async () => {
  answer = answerA()
  const cookie = await signIn(true)

  const start = Date.now()
  const res = await askStock(cookie)
  const end = Date.now()

  expect(res.status).toBe(200)
  expect(res.body.states).toEqual(statesOfA())
  expect(typeof res.body.at).toBe('string')
  const at = new Date(res.body.at!)
  expect(at.toISOString()).toBe(res.body.at)
  expect(at.getTime()).toBeGreaterThanOrEqual(start)
  expect(at.getTime()).toBeLessThanOrEqual(end)
})

test('AK-4 after the feed starts failing the route keeps the first states and the first at', async () => {
  answer = answerA()
  const cookie = await signIn(false)

  const first = await askStock(cookie)
  answer = failing()
  await new Promise(resolve => setTimeout(resolve, 20))
  const second = await askStock(cookie)

  expect(first.body.states).toEqual(statesOfA())
  expect(first.body.at).not.toBeNull()
  expect(second.body.states).toEqual(first.body.states)
  expect(second.body.at).toBe(first.body.at)
})

test('AK-4 the route gives the at of the GET /stock answer, which is the same feed', async () => {
  const { db } = await import('../src/db/client.ts')
  const { sections, sites } = await import('../src/db/schema.ts')
  const { app } = await import('../src/app.ts')
  const slug = `ak4-${randomUUID().slice(0, 8)}`
  await db.insert(sites).values({ slug, title: slug })
  await db.insert(sections).values({ slug: `${slug}-section`, title: slug })
  const cookie = await signIn(false)
  answer = answerA()

  const feed = await app.request('/stock', { headers: { 'X-Site': slug, 'X-Site-Sections': `${slug}-section` } })
  const feedBody = (await feed.json()) as { updatedAt: string | null }
  answer = failing()
  const res = await askStock(cookie)

  expect(feed.status).toBe(200)
  expect(feedBody.updatedAt).not.toBeNull()
  expect(res.body.states).toEqual(statesOfA())
  expect(res.body.at).toBe(feedBody.updatedAt)
})
