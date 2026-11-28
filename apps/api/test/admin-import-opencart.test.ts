import { createServer } from 'node:http'
import type { Server } from 'node:http'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { db } from '../src/db/client.ts'
import { createApi, fileOf, fullFile, journalOf, makeWorld, rowsOf } from './admin-import-world.ts'
import type { World } from './admin-import-world.ts'

const PORT = vi.hoisted(() => {
  const port = 3198
  process.env.STOCK_TTL_SECONDS = '60'
  process.env.OPENCART_STOCK_URL = `http://127.0.0.1:${port}/stock`
  return port
})
const TTL_MS = 60_000

let server: Server
let api: ReturnType<typeof createApi>
let feedModels: string[] = []
let clock = 0

// The feed is one per process and keeps its answer for the ttl (AS-2), so each test moves the clock past it and then chooses what the fake OpenCart lists.
function listInFeed(models: string[]) {
  feedModels = models
  clock += TTL_MS + 1000
  vi.setSystemTime(clock)
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  clock = Date.now()
  server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ date: 'd', products: feedModels.map(model => ({ model, quantity: 5, available: true })) }))
  })
  await new Promise<void>(resolve => server.listen(PORT, resolve))
  const { app } = await import('../src/app.ts')
  api = createApi(app)
})

afterAll(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()))
  vi.useRealTimers()
  await db.$client.end()
})

function newRow(w: World, sku: string) {
  return { common: [sku, 'Парфуми №3', w.secA.slug, w.lanvin, 'нет'], one: 150, two: 160 }
}

test('IMP-11 a created SKU that the feed lists is opencart true', async () => {
  const w = await makeWorld()
  const sku = `AIK-${w.u}`
  listInFeed([sku])
  const owner = await api.signInAs(true)

  const result = await api.previewOf(owner.token, await fullFile(w, [newRow(w, sku)]))

  expect(result.errors).toEqual([])
  expect(result.creates.map(c => [c.sku, c.opencart])).toEqual([[sku, true]])
})

test('IMP-22 a new SKU that a reachable feed lacks is a not_in_opencart error on its row, with no creates and no token', async () => {
  const w = await makeWorld()
  const sku = `AIU-${w.u}`
  listInFeed([`OTHER-${w.u}`])
  const owner = await api.signInAs(true)

  const result = await api.previewOf(owner.token, await fullFile(w, [newRow(w, sku)]))

  expect(result.errors).toEqual([{ row: 2, column: 'Артикул', code: 'not_in_opencart' }])
  expect(result.creates).toEqual([])
  expect(result.token).toBeNull()
  expect(await rowsOf(sku)).toEqual([])
})

test('IMP-22 the error of one new SKU blocks the file, the other row stays in creates with opencart true and the import is 409', async () => {
  const w = await makeWorld()
  const missing = `AIM-${w.u}`
  const present = `AIP-${w.u}`
  listInFeed([present])
  const owner = await api.signInAs(true)
  const rows = [newRow(w, missing), newRow(w, present)]

  const result = await api.previewOf(owner.token, await fullFile(w, rows))
  const applied = await api.postImport(owner.token, await fullFile(w, rows), 'any-token')

  expect(result.errors).toEqual([{ row: 2, column: 'Артикул', code: 'not_in_opencart' }])
  expect(result.creates.map(c => [c.sku, c.opencart])).toEqual([[present, true]])
  expect(result.token).toBeNull()
  expect(applied.status).toBe(409)
  expect(await applied.json()).toEqual({ error: 'preview_stale' })
  expect(await rowsOf(present)).toEqual([])
})

test('IMP-22 an update of an existing product does not ask the feed', async () => {
  const w = await makeWorld()
  listInFeed([`OTHER-${w.u}`])
  const owner = await api.signInAs(true)

  const result = await api.previewOf(owner.token, await fileOf(['Артикул', `${w.sOne.slug}: цена`], [[w.ai1.sku, 170]]))

  expect(result.errors).toEqual([])
  expect(result.updates.map(u => u.sku)).toEqual([w.ai1.sku])
  expect(result.token).toEqual(expect.any(String))
})

test('IMP-22 a file that was clean at the preview is 409 preview_stale when the feed has lost the SKU by the import, and nothing is written', async () => {
  const w = await makeWorld()
  const sku = `AIS-${w.u}`
  const owner = await api.signInAs(true)
  listInFeed([sku])
  const clean = await api.previewOf(owner.token, await fullFile(w, [newRow(w, sku)]))
  expect(clean.token).toEqual(expect.any(String))
  listInFeed([`OTHER-${w.u}`])

  const applied = await api.postImport(owner.token, await fullFile(w, [newRow(w, sku)]), clean.token!)
  const again = await api.previewOf(owner.token, await fullFile(w, [newRow(w, sku)]))

  expect(applied.status).toBe(409)
  expect(await applied.json()).toEqual({ error: 'preview_stale' })
  expect(await rowsOf(sku)).toEqual([])
  expect(await journalOf(sku)).toEqual([])
  expect(again.errors).toEqual([{ row: 2, column: 'Артикул', code: 'not_in_opencart' }])
})
