import { randomInt, randomUUID } from 'node:crypto'
import { afterAll, beforeAll, expect, test } from 'vitest'

beforeAll(() => {
  process.env.OPENCART_STOCK_URL = 'http://127.0.0.1:9/stock'
})

afterAll(async () => {
  const { db } = await import('../src/db/client.ts')
  await db.$client.end()
})

async function signIn() {
  const { createAccount } = await import('../src/admin/accounts.ts')
  const { app } = await import('../src/app.ts')
  const login = `u${randomUUID().slice(0, 8)}`
  const created = await createAccount({ login, name: 'Влад', password: 'secret-pass-1', isOwner: false })
  if (!created.ok) {
    throw new Error(`createAccount failed: ${JSON.stringify(created.problems)}`)
  }
  const signed = await app.request('/admin/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Client-IP': `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`,
    },
    body: JSON.stringify({ login, password: 'secret-pass-1' }),
  })
  return signed.headers
    .getSetCookie()
    .find(part => part.startsWith('admin_session='))!
    .split(';')[0]!
}

test('AK-3 a feed that never answered gives at null and states null', async () => {
  const { app } = await import('../src/app.ts')

  const res = await app.request('/admin/stock', { headers: { Cookie: await signIn() } })

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ at: null, states: null })
})
