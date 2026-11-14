import { and, eq } from 'drizzle-orm'
import { afterAll, afterEach, expect, test, vi } from 'vitest'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { images, siteProducts, products } from '../src/db/schema.ts'
import {
  MIB,
  VOLUME,
  brandRows,
  cookieOf,
  createApi,
  csvBytes,
  extraProduct,
  fileOf,
  groupRows,
  importEntries,
  journalCountOf,
  journalOf,
  makeWorld,
  readXlsx,
  rowOf,
  sheetOf,
  siteOf,
  siteRow,
  skusIn,
  tableOf,
  uid,
  xlsxBytes,
} from './admin-import-world.ts'
import type { World } from './admin-import-world.ts'

// the feed of stock.test.ts on the default port lists no SKU of these tests; this file creates no product, so the feed only has to exist
vi.hoisted(() => {
  process.env.OPENCART_STOCK_URL = 'http://127.0.0.1:9/stock'
})

const BOM = '﻿'
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const COMMON_HEADER = Object.freeze([
  'Артикул',
  'Название',
  'Раздел',
  'Бренд',
  'Группы аромата',
  'Описание',
  'Топ',
  VOLUME,
])

const api = createApi(app)
const { signInAs, exportOf, postPreview, postImport, previewOf, tokenOf, applyOf, cardOf, saveCard } = api

afterAll(async () => {
  await db.$client.end()
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.doUnmock('../src/admin/journal.ts')
})

// Only the columns of the sites of one test are compared, other tests add sites to the shared database at the same time
function ownColumns(w: World, header: string[]) {
  return header.filter(h => h.startsWith(`${w.sOne.slug}: `) || h.startsWith(`${w.sTwo.slug}: `))
}

async function limitedApi(limit = '3') {
  vi.stubEnv('PRODUCT_FILE_MAX_ROWS', limit)
  vi.resetModules()
  const { app: limited } = await import('../src/app.ts')
  return createApi(limited)
}

function priceFile(w: World, price: number | string = 170) {
  return fileOf(['Артикул', `${w.sOne.slug}: цена`], [[w.ai1.sku, price]])
}

// ---- IMP-1

test('IMP-1 a manager gets the export and a request without a session is 401', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)

  const allowed = await exportOf(manager.token, `q=${w.u}`)
  const anonymous = await exportOf(undefined, `q=${w.u}`)

  expect(allowed.status).toBe(200)
  expect(skusIn(await sheetOf(allowed))).toContain(w.ai1.sku)
  expect(anonymous.status).toBe(401)
  expect(await anonymous.json()).toEqual({ error: 'unauthorized' })
})

test('IMP-1 a manager gets 403 owners_only from the preview and the apply and nothing is written', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const manager = await signInAs(false)
  const file = await priceFile(w)
  const token = await tokenOf(owner, file)

  const previewed = await postPreview(manager.token, file)
  const applied = await postImport(manager.token, file, token)

  for (const res of [previewed, applied]) {
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'owners_only' })
  }
  expect(await siteRow(w.ai1.id, w.sOne.id)).toEqual({ price: 166 })
  expect(await journalCountOf(manager.login)).toBe(0)
})

test('IMP-1 the preview and the apply without a session are 401 unauthorized', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const file = await priceFile(w)
  const token = await tokenOf(owner, file)

  const previewed = await postPreview(undefined, file)
  const applied = await postImport(undefined, file, token)

  for (const res of [previewed, applied]) {
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'unauthorized' })
  }
  expect(await siteRow(w.ai1.id, w.sOne.id)).toEqual({ price: 166 })
})

test('IMP-1 the session and the role are checked before the form: a bad request is 401 anonymous and 403 for a manager', async () => {
  const manager = await signInAs(false)

  const anonymous = await postPreview(undefined, undefined)
  const forbidden = await postPreview(manager.token, undefined)

  expect(anonymous.status).toBe(401)
  expect(forbidden.status).toBe(403)
})

// ---- IMP-2

test('IMP-2 the sheet Товары has a row per active product in id order, a text SKU and a numeric price', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)

  const sheet = await sheetOf(await exportOf(manager.token, `q=${w.u}`))

  const skus = skusIn(sheet)
  expect(skus.indexOf(w.ai1.sku)).toBeGreaterThanOrEqual(0)
  expect(skus.indexOf(w.ai1.sku)).toBeLessThan(skus.indexOf(w.ai2.sku))
  expect(skus).not.toContain(w.ai9.sku)
  expect(rowOf(sheet, w.ai2.sku)['Артикул']).toEqual(expect.objectContaining({ t: 's', v: w.ai2.sku }))
  expect(rowOf(sheet, w.ai2.sku)['Объём, мл']).toEqual(expect.objectContaining({ t: 'n', v: 5 }))
  expect(rowOf(sheet, w.ai1.sku)[`${w.sOne.slug}: цена`]).toEqual(expect.objectContaining({ t: 'n', v: 166 }))
  expect(rowOf(sheet, w.ai2.sku)['Описание']).toEqual(expect.objectContaining({ t: 's', v: 'Масла - {масла}%<br />' }))
})

test('IMP-2 the header is the eight common columns and one price column per site in the order of the site ids', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)

  const sheet = await sheetOf(await exportOf(manager.token, `q=${w.u}`))

  expect(sheet.header.slice(0, 8)).toEqual(COMMON_HEADER)
  expect(ownColumns(w, sheet.header)).toEqual([`${w.sTwo.slug}: цена`, `${w.sOne.slug}: цена`])
  expect(sheet.header).not.toContain('Цена')
  expect(sheet.header).not.toContain('Старая цена')
})

test('IMP-2 every site has its own price cell in the row of a product', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)

  const sheet = await sheetOf(await exportOf(manager.token, `q=${w.u}`))

  const one = rowOf(sheet, w.ai1.sku)
  const two = rowOf(sheet, w.ai2.sku)
  expect(one[`${w.sTwo.slug}: цена`]).toEqual(expect.objectContaining({ t: 'n', v: 175 }))
  expect(one[`${w.sOne.slug}: цена`]).toEqual(expect.objectContaining({ t: 'n', v: 166 }))
  expect(two[`${w.sTwo.slug}: цена`]).toEqual(expect.objectContaining({ t: 'n', v: 100 }))
  expect(two[`${w.sOne.slug}: цена`]).toEqual(expect.objectContaining({ t: 'n', v: 120 }))
})

test('IMP-2 the response is an xlsx attachment named products.xlsx', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)

  const res = await exportOf(manager.token, `format=xlsx&q=${w.u}`)

  expect(res.status).toBe(200)
  expect(res.headers.get('Content-Type')).toBe(XLSX_TYPE)
  expect(res.headers.get('Content-Disposition')).toBe('attachment; filename="products.xlsx"')
  expect(res.headers.get('Cache-Control')).toBe('no-store')
})

// ---- IMP-3

test('IMP-3 the sheet Справочник lists sections, brands, groups and sites under their own headings', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)

  const book = Buffer.from(await (await exportOf(manager.token, `q=${w.u}`)).arrayBuffer())
  const sheet = await readXlsx(book, 'Справочник')

  expect(sheet).toBeDefined()
  const cells = sheet!.aoa
  const find = (value: string) => {
    for (let r = 0; r < cells.length; r++) {
      const c = cells[r]!.findIndex(cell => cell?.v === value)
      if (c >= 0) {
        return { r, c }
      }
    }
    throw new Error(`${value} is not in the sheet`)
  }
  const section = find(w.secA.slug)
  expect(cells[section.r]![section.c + 1]?.v).toBe('Розділ А')
  const site = find(w.sOne.slug)
  expect(cells[site.r]![site.c + 1]?.v).toBe(`Сайт ${w.sOne.slug}`)
  for (const value of [w.secA.slug, w.chanel, w.gOne, w.sOne.slug]) {
    const at = find(value)
    expect(at.r).toBeGreaterThan(0)
    expect(String(cells[0]![at.c]?.v ?? '')).not.toBe('')
  }
})

// ---- IMP-4

test('IMP-4 the csv has a BOM, semicolons, CRLF and the SKU with its zeros', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)

  const res = await exportOf(manager.token, `format=csv&q=${w.u}`)

  expect(res.status).toBe(200)
  expect(res.headers.get('Content-Type')).toBe('text/csv; charset=utf-8')
  expect(res.headers.get('Content-Disposition')).toBe('attachment; filename="products.csv"')
  expect(res.headers.get('Cache-Control')).toBe('no-store')
  const bytes = Buffer.from(await res.arrayBuffer())
  expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  const lines = bytes.subarray(3).toString('utf8').split('\r\n')
  expect(lines.at(-1)).toBe('')
  const header = lines[0]!.split(';')
  expect(header.slice(0, 8)).toEqual(COMMON_HEADER)
  const cells = lines.find(l => l.startsWith(`${w.ai2.sku};`))!.split(';')
  expect(cells.slice(0, 8)).toEqual([
    w.ai2.sku,
    'Парфуми 5 мл',
    w.secB.slug,
    w.lanvin,
    '',
    'Масла - {масла}%<br />',
    'да',
    '5',
  ])
  expect(cells[header.indexOf(`${w.sOne.slug}: цена`)]).toBe('120')
  expect(cells[header.indexOf(`${w.sTwo.slug}: цена`)]).toBe('100')
})

// ---- IMP-5

test.each([
  { name: 'an unknown format', query: 'format=pdf' },
  { name: 'no format', query: '' },
  { name: 'top outside 0 and 1', query: 'format=csv&top=2' },
])('IMP-5 $name is 400 invalid_request', async ({ query }) => {
  const manager = await signInAs(false)

  const res = await exportOf(manager.token, query, true)

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
})

test('IMP-5 more products under the filters than the limit is 413 with the limit and the total', async () => {
  const limited = await limitedApi()
  const w = await makeWorld()
  const owner = await signInAs(true)
  for (const n of [1, 2, 3]) {
    await extraProduct(w, { sku: `AI5-${n}-${w.u}` })
  }

  const res = await limited.exportOf(owner.token, `format=xlsx&section=${w.secA.slug}`)

  expect(res.status).toBe(413)
  expect(await res.json()).toEqual({ error: 'too_many_rows', limit: 3, total: 4 })
})

test('IMP-5 exactly the limit of products under the filters is 200 with all of them', async () => {
  const limited = await limitedApi()
  const w = await makeWorld()
  const owner = await signInAs(true)
  for (const n of [1, 2]) {
    await extraProduct(w, { sku: `AI5-${n}-${w.u}` })
  }

  const res = await limited.exportOf(owner.token, `format=xlsx&section=${w.secA.slug}`)

  expect(res.status).toBe(200)
  expect((await sheetOf(res)).rows).toHaveLength(3)
})

// ---- IMP-6

test('IMP-6 the section filter keeps the products of the section and the header stays full', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)

  const sheet = await sheetOf(await exportOf(manager.token, `section=${w.secB.slug}`))

  expect(skusIn(sheet)).toEqual([w.ai2.sku])
  expect(sheet.header.slice(0, 8)).toEqual(COMMON_HEADER)
  expect(ownColumns(w, sheet.header)).toHaveLength(2)
})

test('IMP-6 q finds a title', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)

  const sheet = await sheetOf(await exportOf(manager.token, `q=${encodeURIComponent('Парфуми 5')}`))

  expect(skusIn(sheet)).toContain(w.ai2.sku)
  expect(skusIn(sheet)).not.toContain(w.ai1.sku)
})

test('IMP-6 top=1 keeps the top products only', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)

  const sheet = await sheetOf(await exportOf(manager.token, 'top=1'))

  expect(skusIn(sheet)).toContain(w.ai2.sku)
  expect(skusIn(sheet)).not.toContain(w.ai1.sku)
})

test('IMP-6 top=0 is no filter', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false)

  const sheet = await sheetOf(await exportOf(manager.token, 'top=0'))

  expect(skusIn(sheet)).toEqual(expect.arrayContaining([w.ai1.sku, w.ai2.sku]))
})

test('IMP-6 an unknown section slug is a file with the header only', async () => {
  const manager = await signInAs(false)

  const res = await exportOf(manager.token, `section=ghost-${uid()}`)

  expect(res.status).toBe(200)
  const sheet = await sheetOf(res)
  expect(sheet.rows).toEqual([])
  expect(sheet.header.slice(0, 8)).toEqual(COMMON_HEADER)
})

// ---- IMP-7

test('IMP-7 an export writes no journal entry and every answer is no-store', async () => {
  const limited = await limitedApi()
  const w = await makeWorld()
  const owner = await signInAs(true)
  for (const n of [1, 2, 3]) {
    await extraProduct(w, { sku: `AI7-${n}-${w.u}` })
  }

  const ok = await exportOf(owner.token, `format=csv&section=${w.secB.slug}`)
  const bad = await exportOf(owner.token, 'format=pdf')
  const tooMany = await limited.exportOf(owner.token, `format=csv&section=${w.secA.slug}`)

  expect([ok.status, bad.status, tooMany.status]).toEqual([200, 400, 413])
  for (const res of [ok, bad, tooMany]) {
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  }
  expect(await journalCountOf(owner.login)).toBe(0)
})

// ---- IMP-8

function cp1251(text: string): Buffer {
  return Buffer.from(
    [...text].map(ch => {
      const code = ch.codePointAt(0)!
      if (code < 0x80) {
        return code
      }
      if (code >= 0x410 && code <= 0x44f) {
        return code - 0x350
      }
      return 0x3f
    })
  )
}

test('IMP-8 an xlsx under the name p.csv is read as an xlsx', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)

  const preview = await previewOf(owner.token, await priceFile(w), 'p.csv')

  expect(preview.updates.map(u => u.sku)).toEqual([w.ai1.sku])
})

test('IMP-8 csv bytes under the name p.xlsx are read as a csv', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const csv = csvBytes(`Артикул;${w.sOne.slug}: цена;${VOLUME}\r\n${w.ai1.sku};170;\r\n`)

  const preview = await previewOf(owner.token, csv, 'p.xlsx')

  expect(preview.updates.map(u => u.sku)).toEqual([w.ai1.sku])
})

test('IMP-8 a csv with a BOM is read', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const csv = csvBytes(`${BOM}Артикул;${w.sOne.slug}: цена;${VOLUME}\r\n${w.ai1.sku};170;\r\n`)

  const preview = await previewOf(owner.token, csv, 'p.csv')

  expect(preview.fileErrors).toEqual([])
  expect(preview.updates.map(u => u.sku)).toEqual([w.ai1.sku])
})

test('IMP-8 an old xls is 415 unsupported_file with the reason xls', async () => {
  const owner = await signInAs(true)
  const xls = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0]), Buffer.alloc(100)])

  const res = await postPreview(owner.token, xls, 'p.xls')

  expect(res.status).toBe(415)
  expect(await res.json()).toEqual({ error: 'unsupported_file', reason: 'xls' })
})

test('IMP-8 a csv in windows-1251 is 415 not_utf8', async () => {
  const owner = await signInAs(true)

  const res = await postPreview(owner.token, cp1251('Артикул;Название\r\nIM1;Парфуми\r\n'), 'p.csv')

  expect(res.status).toBe(415)
  expect(await res.json()).toEqual({ error: 'unsupported_file', reason: 'not_utf8' })
})

test('IMP-8 an xlsx cut in the middle is 415 unreadable', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const whole = await priceFile(w)

  const res = await postPreview(owner.token, whole.subarray(0, Math.floor(whole.length / 2)))

  expect(res.status).toBe(415)
  expect(await res.json()).toEqual({ error: 'unsupported_file', reason: 'unreadable' })
})

test('IMP-8 an empty file is read as a table without the mandatory columns', async () => {
  const owner = await signInAs(true)

  const res = await postPreview(owner.token, Buffer.alloc(0), 'p.csv')

  expect(res.status).toBe(200)
  const { preview } = (await res.json()) as { preview: { fileErrors: unknown[] } }
  expect(preview.fileErrors).toEqual([
    { code: 'missing_column', column: 'Артикул' },
    { code: 'missing_column', column: VOLUME },
  ])
})

test('IMP-8 the sheet Товары is read even when it is the second one', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const file = await xlsxBytes([
    { name: 'Пусто', aoa: [[]] },
    { name: 'Товары', aoa: tableOf(['Артикул', `${w.sOne.slug}: цена`], [[w.ai1.sku, 170]]) },
  ])

  const preview = await previewOf(owner.token, file)

  expect(preview.updates.map(u => u.sku)).toEqual([w.ai1.sku])
})

test('IMP-8 a workbook with one sheet of another name is read from that sheet', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const file = await xlsxBytes([
    { name: 'Лист1', aoa: tableOf(['Артикул', `${w.sOne.slug}: цена`], [[w.ai1.sku, 170]]) },
  ])

  const preview = await previewOf(owner.token, file)

  expect(preview.updates.map(u => u.sku)).toEqual([w.ai1.sku])
})

// ---- IMP-9

test('IMP-9 a file of exactly 5 MiB is previewed', async () => {
  const owner = await signInAs(true)
  const head = `Артикул;${VOLUME}\r\nX1`
  const tail = ';\r\n'
  const padding = ' '.repeat(MIB - Buffer.byteLength(head) - Buffer.byteLength(tail))
  const file = csvBytes(`${head}${padding}${tail}`)
  expect(file.length).toBe(MIB)

  const res = await postPreview(owner.token, file, 'p.csv')

  expect(res.status).toBe(200)
})

test('IMP-9 a file of 5 MiB and one byte is 413 too_large even when it is not a table', async () => {
  const owner = await signInAs(true)

  const res = await postPreview(owner.token, Buffer.alloc(MIB + 1, 0x61), 'p.csv')

  expect(res.status).toBe(413)
  expect(await res.json()).toEqual({ error: 'too_large', limit: 5242880 })
})

test('IMP-9 the size is checked before the format: a big old xls is too_large and not unsupported_file', async () => {
  const owner = await signInAs(true)
  const big = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0]), Buffer.alloc(MIB)])

  const res = await postPreview(owner.token, big, 'p.xls')

  expect(res.status).toBe(413)
  expect(await res.json()).toEqual({ error: 'too_large', limit: 5242880 })
})

test('IMP-9 a file of the header and exactly the limit of rows is previewed, one more is 413 with the row count', async () => {
  const limited = await limitedApi()
  const owner = await signInAs(true)
  const three = await fileOf(['Артикул'], [['R1'], ['R2'], ['R3']])
  const four = await fileOf(['Артикул'], [['R1'], ['R2'], ['R3'], ['R4']])

  const allowed = await limited.postPreview(owner.token, three)
  const over = await limited.postPreview(owner.token, four)

  expect(allowed.status).toBe(200)
  expect(over.status).toBe(413)
  expect(await over.json()).toEqual({ error: 'too_many_rows', limit: 3, rows: 4 })
})

test('IMP-9 blank rows after the last filled one do not count', async () => {
  const limited = await limitedApi()
  const owner = await signInAs(true)
  const blanks = Array.from({ length: 50 }, () => ['', ''])
  const xlsx = await xlsxBytes([
    {
      name: 'Товары',
      aoa: [['Артикул', VOLUME], ['R1', null], ['R2', null], ['R3', null], ...blanks],
    },
  ])
  const csv = csvBytes(`Артикул;${VOLUME}\r\nR1;\r\nR2;\r\nR3;\r\n${';\r\n'.repeat(50)}`)

  const fromXlsx = await limited.postPreview(owner.token, xlsx, 'p.xlsx')
  const fromCsv = await limited.postPreview(owner.token, csv, 'p.csv')

  expect(fromXlsx.status).toBe(200)
  expect(fromCsv.status).toBe(200)
})

// ---- IMP-10

test('IMP-10 a preview without the file, with the file as a string and with a JSON body is 400 invalid_request', async () => {
  const owner = await signInAs(true)

  const withoutFile = await postPreview(owner.token, undefined)
  const asString = await postPreview(owner.token, 'Артикул;Название')
  const asJson = await app.request('/admin/products/import/preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...cookieOf(owner.token) },
    body: JSON.stringify({ file: 'Артикул;Название' }),
  })

  for (const res of [withoutFile, asString, asJson]) {
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'invalid_request' })
  }
})

test('IMP-10 an apply without a token and with the token as a file is 400 invalid_request', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const file = await priceFile(w)

  const withoutToken = await postImport(owner.token, file, undefined)
  const tokenAsFile = await postImport(owner.token, file, Buffer.from('token'))

  for (const res of [withoutToken, tokenAsFile]) {
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'invalid_request' })
  }
  expect((await siteRow(w.ai1.id, w.sOne.id))?.price).toBe(166)
})

test('IMP-10 an apply with a JSON body is 400 invalid_request', async () => {
  const owner = await signInAs(true)

  const res = await app.request('/admin/products/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...cookieOf(owner.token) },
    body: JSON.stringify({ token: 'x' }),
  })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
})

// ---- IMP-11

test('IMP-11 a changed price of one site is one update with one change, the row without a difference is counted and the token is set', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)

  const preview = await previewOf(
    owner.token,
    await fileOf(
      ['Артикул', `${w.sOne.slug}: цена`],
      [
        [w.ai1.sku, 170],
        [w.ai2.sku, 120],
      ]
    )
  )

  expect(preview.fileErrors).toEqual([])
  expect(preview.errors).toEqual([])
  expect(preview.updates).toEqual([
    {
      row: 2,
      sku: w.ai1.sku,
      title: 'Парфуми №1',
      changes: [{ scope: w.sOne.slug, field: 'цена', before: '166', after: '170' }],
    },
  ])
  expect(preview.unchanged).toBe(1)
  expect(preview.absentFromFile).toBe(0)
  expect(preview.creates).toEqual([])
  expect(typeof preview.token).toBe('string')
  expect(preview.token).not.toBe('')
})

test('IMP-11 a description change carries the cleaned texts before and after', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)

  const preview = await previewOf(owner.token, await fileOf(['Артикул', 'Описание'], [[w.ai1.sku, '<p>B</p>']]))

  expect(preview.updates[0]!.changes).toEqual([
    { scope: 'common', field: 'описание изменено', before: '<p>A</p>', after: '<p>B</p>' },
  ])
  expect(preview.absentFromFile).toBe(1)
})

test('IMP-11 a file error is listed, nothing is planned and there is no token', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)

  const preview = await previewOf(owner.token, await fileOf(['Артикул', 'Цина'], [[w.ai1.sku, 170]]))

  expect(preview.fileErrors).toEqual([{ code: 'unknown_column', column: 'Цина' }])
  expect(preview.updates).toEqual([])
  expect(preview.token).toBeNull()
})

test('IMP-11 more than 200 errors are cut to the first 200 and counted in errorsTotal', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const rows = Array.from({ length: 101 }, () => [w.ai1.sku, 'abc'])

  const preview = await previewOf(owner.token, await fileOf(['Артикул', `${w.sOne.slug}: цена`], rows))

  expect(preview.errors).toHaveLength(200)
  expect(preview.errorsTotal).toBe(202)
  expect(preview.errors[0]!.row).toBe(2)
  expect(preview.token).toBeNull()
})

test('IMP-11 the changes of an update have no opencart field', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)

  const preview = await previewOf(owner.token, await priceFile(w))

  expect(Object.keys(preview.updates[0]!)).not.toContain('opencart')
})

test('IMP-11 a new brand and a new group are listed', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const dior = `Dior ${w.u}`
  const gNew = `g-new-${w.u}`

  const preview = await previewOf(
    owner.token,
    await fileOf(['Артикул', 'Бренд', 'Группы аромата'], [[w.ai1.sku, dior, gNew]])
  )

  expect(preview.errors).toEqual([])
  expect(preview.newBrands).toEqual([dior])
  expect(preview.newGroups).toEqual([gNew])
})

// ---- IMP-12

const SENTINEL = 'SENTINEL-TEXT-OF-THE-FILE'

test.each([
  {
    name: 'a preview that works',
    status: 200,
    send: async (owner: { token: string }) => postPreview(owner.token, await fileOf(['Артикул'], [['R1']])),
  },
  {
    name: 'a preview without the file',
    status: 400,
    send: async (owner: { token: string }) => postPreview(owner.token, undefined),
  },
  {
    name: 'a preview of a file that is too large',
    status: 413,
    send: async (owner: { token: string }) =>
      postPreview(owner.token, Buffer.concat([Buffer.from(SENTINEL), Buffer.alloc(MIB, 0x61)]), 'p.csv'),
  },
  {
    name: 'a preview of an old xls',
    status: 415,
    send: async (owner: { token: string }) =>
      postPreview(owner.token, Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0]), Buffer.from(SENTINEL)]), 'p.xls'),
  },
  {
    name: 'a preview of a windows-1251 file',
    status: 415,
    send: async (owner: { token: string }) => postPreview(owner.token, cp1251(`Артикул;${SENTINEL}\r\n`), 'p.csv'),
  },
  {
    name: 'an apply without a token',
    status: 400,
    send: async (owner: { token: string }) =>
      postImport(owner.token, csvBytes(`Артикул;${SENTINEL}\r\n`), undefined, 'p.csv'),
  },
  {
    name: 'an apply with a token that does not fit',
    status: 409,
    send: async (owner: { token: string }) =>
      postImport(owner.token, csvBytes(`Артикул;${VOLUME};${SENTINEL}\r\n`), 'wrong-token', 'p.csv'),
  },
])('IMP-12 $name answers $status, no-store, and does not repeat the file', async ({ status, send }) => {
  const owner = await signInAs(true)

  const res = await send(owner)

  expect(res.status).toBe(status)
  expect(res.headers.get('Cache-Control')).toBe('no-store')
  expect(await res.text()).not.toContain(SENTINEL)
})

test('IMP-12 an apply that works is no-store', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)

  const res = await applyOf(owner, await priceFile(w))

  expect(res.status).toBe(200)
  expect(res.headers.get('Cache-Control')).toBe('no-store')
})

// ---- IMP-13

test('IMP-13 the same file twice and under another name give the same token', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const other = await signInAs(true)
  const file = await priceFile(w)

  const first = await previewOf(owner.token, file, 'a.xlsx')
  const second = await previewOf(owner.token, file, 'b.xlsx')
  const third = await previewOf(other.token, file, 'a.xlsx')

  expect(first.token).toEqual(expect.any(String))
  expect(second.token).toBe(first.token)
  expect(third.token).toBe(first.token)
})

test('IMP-13 a file that differs in one value gives another token', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)

  const first = await previewOf(owner.token, await priceFile(w, 170))
  const second = await previewOf(owner.token, await priceFile(w, 171))

  expect(first.token).toEqual(expect.any(String))
  expect(second.token).toEqual(expect.any(String))
  expect(second.token).not.toBe(first.token)
})

test('IMP-13 a card saved between two previews changes the token even for a row without a difference', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const file = await fileOf(
    ['Артикул', `${w.sOne.slug}: цена`],
    [
      [w.ai1.sku, 170],
      [w.ai2.sku, 120],
    ]
  )
  const first = await previewOf(owner.token, file)

  await saveCard(w.ai2.sku, card => {
    card.title = 'Інша назва'
  })
  const second = await previewOf(owner.token, file)

  expect(second.unchanged).toBe(1)
  expect(second.token).toEqual(expect.any(String))
  expect(second.token).not.toBe(first.token)
})

test('IMP-13 the price of a site that has no column in the file changes the token when it changes', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const file = await priceFile(w)
  const first = await previewOf(owner.token, file)

  await db
    .update(siteProducts)
    .set({ price: 180 })
    .where(and(eq(siteProducts.productId, w.ai1.id), eq(siteProducts.siteId, w.sTwo.id)))
  const second = await previewOf(owner.token, file)

  expect(second.token).toEqual(expect.any(String))
  expect(second.token).not.toBe(first.token)
})

test('IMP-13 a product that is not in the file does not change the token', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const file = await priceFile(w)
  const ai3 = await extraProduct(w, { sku: `AI3-${w.u}` })
  const first = await previewOf(owner.token, file)

  await db.update(siteProducts).set({ price: 160 }).where(eq(siteProducts.productId, ai3))
  await db.update(products).set({ title: 'Інша' }).where(eq(products.id, ai3))
  const second = await previewOf(owner.token, file)

  expect(first.token).toEqual(expect.any(String))
  expect(second.token).toBe(first.token)
})

test('IMP-13 a photo of a product of the file does not change the token', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const file = await priceFile(w)
  const first = await previewOf(owner.token, file)

  await db.insert(images).values({ productId: w.ai1.id, siteId: null, path: `${w.ai1.sku}.jpg`, width: 1, height: 1 })
  const second = await previewOf(owner.token, file)

  expect(first.token).toEqual(expect.any(String))
  expect(second.token).toBe(first.token)
})

// ---- IMP-14

test('IMP-14 an apply with the token of the same file writes the price of the site and leaves the other site', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const file = await priceFile(w)
  const token = await tokenOf(owner, file)

  const res = await postImport(owner.token, file, token)

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ updated: 1, created: 0 })
  const { product } = await cardOf(w.ai1.sku)
  expect(siteOf(product, w.sOne.slug).price).toBe(170)
  expect(siteOf(product, w.sTwo.slug).price).toBe(175)
})

test('IMP-14 the token of another file is 409 preview_stale and nothing is written', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const other = await tokenOf(owner, await priceFile(w, 171))

  const res = await postImport(owner.token, await priceFile(w), other)

  expect(res.status).toBe(409)
  expect(await res.json()).toEqual({ error: 'preview_stale' })
  expect((await siteRow(w.ai1.id, w.sOne.id))?.price).toBe(166)
})

test('IMP-14 a card saved after the preview, even one of a row without a difference, makes the apply 409', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const file = await fileOf(
    ['Артикул', `${w.sOne.slug}: цена`],
    [
      [w.ai1.sku, 170],
      [w.ai2.sku, 120],
    ]
  )
  const token = await tokenOf(owner, file)
  await saveCard(w.ai2.sku, card => {
    siteOf(card, w.sOne.slug).price = 110
  })

  const res = await postImport(owner.token, file, token)

  expect(res.status).toBe(409)
  expect(await res.json()).toEqual({ error: 'preview_stale' })
  expect((await siteRow(w.ai1.id, w.sOne.id))?.price).toBe(166)
  expect((await siteRow(w.ai2.id, w.sOne.id))?.price).toBe(110)
})

// ---- IMP-15

test('IMP-15 a failure of the journal write is 500 and the data of the file is not written', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const dior = `Dior ${w.u}`
  const gNew = `g-new-${w.u}`
  const file = await fileOf(
    ['Артикул', 'Бренд', 'Группы аромата', `${w.sOne.slug}: цена`],
    [[w.ai1.sku, dior, gNew, 170]]
  )
  const token = await tokenOf(owner, file)
  vi.doMock('../src/admin/journal.ts', async importOriginal => ({
    ...(await importOriginal<typeof import('../src/admin/journal.ts')>()),
    writeJournal: () => Promise.reject(new Error('journal is down')),
  }))
  vi.resetModules()
  const { app: broken } = await import('../src/app.ts')

  const res = await createApi(broken).postImport(owner.token, file, token)

  expect(res.status).toBe(500)
  expect(await res.json()).toEqual({ error: 'internal' })
  expect((await siteRow(w.ai1.id, w.sOne.id))?.price).toBe(166)
  expect(await brandRows(dior)).toEqual([])
  expect(await groupRows(gNew)).toEqual([])
})

// ---- IMP-16

test('IMP-16 a full row of changes is written like a card save', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const file = await fileOf(
    ['Артикул', 'Название', 'Раздел', 'Бренд', 'Группы аромата', 'Описание', 'Топ', `${w.sOne.slug}: цена`],
    [[w.ai1.sku, 'Парфуми №2', w.secB.slug, w.lanvin.toLowerCase(), w.gThree, '<div>B</div>', 'да', 180]]
  )

  const res = await applyOf(owner, file)

  expect(res.status).toBe(200)
  const { product } = await cardOf(w.ai1.sku)
  expect(product).toMatchObject({
    title: 'Парфуми №2',
    section: w.secB.slug,
    brand: w.lanvin,
    aromaGroups: [w.gThree],
    descriptionHtml: 'B',
    isTop: true,
  })
  expect(siteOf(product, w.sOne.slug)).toMatchObject({ price: 180 })
  expect(siteOf(product, w.sTwo.slug)).toMatchObject({ price: 175 })
})

test('IMP-16 the price of one site leaves the other site, the other product and the photo as they were', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const photo = `${w.ai2.sku}.jpg`
  await db.insert(images).values({ productId: w.ai2.id, siteId: null, path: photo, width: 1, height: 1 })
  const ai1Before = (await cardOf(w.ai1.sku)).product
  const ai2Before = (await cardOf(w.ai2.sku)).product

  const res = await applyOf(owner, await fileOf(['Артикул', `${w.sOne.slug}: цена`], [[w.ai2.sku, 130]]))

  expect(res.status).toBe(200)
  const ai2 = (await cardOf(w.ai2.sku)).product
  expect(siteOf(ai2, w.sOne.slug)).toMatchObject({ price: 130 })
  expect(siteOf(ai2, w.sTwo.slug)).toMatchObject({ price: 100 })
  expect(ai2.photo).toBe(photo)
  expect({ ...ai2, sites: [] }).toEqual({ ...ai2Before, sites: [] })
  expect((await cardOf(w.ai1.sku)).product).toEqual(ai1Before)
})

// ---- IMP-18

test('IMP-18 the products follow the order of the file and several new brands and groups are listed in plural', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const dior = `Dior ${w.u}`
  const gucci = `Gucci ${w.u}`
  const gX = `g-x-${w.u}`
  const gY = `g-y-${w.u}`
  const file = await fileOf(
    ['Артикул', 'Бренд', 'Группы аромата'],
    [
      [w.ai2.sku, dior, gX],
      [w.ai1.sku, gucci, gY],
    ]
  )

  const res = await applyOf(owner, file)

  expect(res.status).toBe(200)
  const entries = await importEntries(w.ai1.sku)
  expect(entries).toHaveLength(1)
  expect(entries[0]!.products.map(p => p.sku)).toEqual([w.ai2.sku, w.ai1.sku])
  expect(entries[0]!.action).toBe(
    `Загрузил товары файлом, изменено 2, создано 0, новые бренды ${dior}, ${gucci}, новые группы ${gX}, ${gY}`
  )
})

test('IMP-18 a description change is in the journal without the texts', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)

  const res = await applyOf(owner, await fileOf(['Артикул', 'Описание'], [[w.ai1.sku, '<p>B</p>']]))

  expect(res.status).toBe(200)
  const [entry] = await importEntries(w.ai1.sku)
  const [change] = entry!.products[0]!.changes
  expect(change).toMatchObject({ scope: 'common', field: 'описание изменено' })
  expect(Object.keys(change!)).not.toContain('before')
  expect(Object.keys(change!)).not.toContain('after')
})

// ---- IMP-19

test('IMP-19 a file equal to the base is 200 with zeros and no journal entry', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)

  const res = await applyOf(owner, await priceFile(w, 166))

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ updated: 0, created: 0 })
  expect(await journalOf(w.ai1.sku)).toEqual([])
})

// ---- IMP-20

test('IMP-20 the same file and token a second time is 409 and the journal keeps one entry', async () => {
  const w = await makeWorld()
  const owner = await signInAs(true)
  const file = await priceFile(w)
  const token = await tokenOf(owner, file)
  const first = await postImport(owner.token, file, token)

  const second = await postImport(owner.token, file, token)

  expect(first.status).toBe(200)
  expect(second.status).toBe(409)
  expect(await second.json()).toEqual({ error: 'preview_stale' })
  expect(await importEntries(w.ai1.sku)).toHaveLength(1)
})
