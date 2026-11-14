import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { db } from '../src/db/client.ts'
import { createApi, fullFile, makeWorld, rowsOf } from './admin-import-world.ts'
import type { World } from './admin-import-world.ts'

vi.hoisted(() => {
  process.env.OPENCART_STOCK_URL = 'http://127.0.0.1:9/stock'
})

let api: ReturnType<typeof createApi>

beforeAll(async () => {
  const { app } = await import('../src/app.ts')
  api = createApi(app)
})

afterAll(async () => {
  await db.$client.end()
})

function newRow(w: World, sku: string) {
  return { common: [sku, 'Парфуми №3', w.secA.slug, w.lanvin, 'нет'], one: 150, two: 160 }
}

test('IMP-11 an unreachable feed gives opencart null and the creates and the token stay', async () => {
  const w = await makeWorld()
  const sku = `AIN-${w.u}`
  const owner = await api.signInAs(true)

  const preview = await api.previewOf(owner.token, await fullFile(w, [newRow(w, sku)]))

  expect(preview.errors).toEqual([])
  expect(preview.creates.map(c => [c.sku, c.opencart])).toEqual([[sku, null]])
  expect(preview.token).toEqual(expect.any(String))
})

test('IMP-22 an unreachable feed is no error, and the import of the previewed file creates the product', async () => {
  const w = await makeWorld()
  const sku = `AIQ-${w.u}`
  const owner = await api.signInAs(true)
  const file = await fullFile(w, [newRow(w, sku)])
  const preview = await api.previewOf(owner.token, file)

  const applied = await api.postImport(owner.token, file, preview.token!)

  expect(preview.errors).toEqual([])
  expect(applied.status).toBe(200)
  expect(await applied.json()).toEqual({ updated: 0, created: 1 })
  expect(await rowsOf(sku)).toHaveLength(1)
})
