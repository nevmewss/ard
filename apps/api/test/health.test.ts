import { expect, test } from 'vitest'
import { app } from '../src/app.ts'

test('GET /health answers ok', async () => {
  const res = await app.request('/health')

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ status: 'ok' })
})
