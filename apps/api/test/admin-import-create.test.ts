import { eq } from 'drizzle-orm'
import { afterAll, expect, test, vi } from 'vitest'
import type { AdminCardUpdate } from '@limans/contracts/admin-product-card'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { siteProducts } from '../src/db/schema.ts'
import {
  addSite,
  allSiteSlugs,
  brandRows,
  cookieOf,
  createApi,
  fileOf,
  fullFile,
  groupRows,
  importEntries,
  journalCountOf,
  makeWorld,
  readXlsx,
  rowOf,
  rowsOf,
  sheetOf,
  siteOf,
  uid,
} from './admin-import-world.ts'
import type { World } from './admin-import-world.ts'

// the feed of stock.test.ts lists no SKU of these tests, and a created SKU the feed definitely lacks is an error (IMP-22): a closed port gives null
vi.hoisted(() => {
  process.env.OPENCART_STOCK_URL = 'http://127.0.0.1:9/stock'
})

const { signInAs, exportOf, previewOf, tokenOf, applyOf, postImport, cardOf } = createApi(app)

afterAll(async () => {
  await db.$client.end()
})

async function makeFullWorld() {
  return makeWorld()
}

function newRow(w: World, sku: string) {
  return { common: [sku, 'Парфуми №3', w.secA.slug, w.lanvin, 'нет'], one: 150, two: 160 }
}

async function siteRowCount(sku: string) {
  const [row] = await rowsOf(sku)
  return (await db.select().from(siteProducts).where(eq(siteProducts.productId, row!.id))).length
}

// ---- IMP-2

test('IMP-2 the header is every site of the table in the order of the ids, and the cells of a product stand under the columns of their site', async () => {
  const w = await makeFullWorld()
  const extra = `s-extra-${uid()}`
  await addSite(extra)
  const manager = await signInAs(false)

  const sheet = await sheetOf(await exportOf(manager.token, `q=${w.u}`))

  const slugs = await allSiteSlugs()
  expect(slugs).toContain(extra)
  expect(sheet.header).toEqual([
    'Артикул',
    'Название',
    'Раздел',
    'Бренд',
    'Группы аромата',
    'Описание',
    'Топ',
    'Объём, мл',
    ...slugs.map(slug => `${slug}: цена`),
  ])
  const ai1 = rowOf(sheet, w.ai1.sku)
  const expected = new Map([
    [w.sOne.slug, 166],
    [w.sTwo.slug, 175],
  ])
  for (const slug of slugs) {
    expect(ai1[`${slug}: цена`]).toEqual(expect.objectContaining({ t: 'n', v: expected.get(slug) ?? 100 }))
  }
})

// ---- IMP-11

test('IMP-11 a SKU of a deleted product is a create that replaces it, a new SKU is not', async () => {
  const w = await makeFullWorld()
  const owner = await signInAs(true)
  const n1 = `N1-${w.u}`

  const preview = await previewOf(
    owner.token,
    await fullFile(w, [
      { common: [w.ai9.sku, 'Парфуми №9', w.secA.slug, w.chanel, 'нет'], one: 150, two: 160 },
      newRow(w, n1),
    ])
  )

  expect(preview.errors).toEqual([])
  expect(preview.creates.map(c => [c.row, c.sku, c.title, c.replacesDeleted])).toEqual([
    [2, w.ai9.sku, 'Парфуми №9', true],
    [3, n1, 'Парфуми №3', false],
  ])
  expect(Object.keys(preview.creates[1]!).sort()).toEqual(['opencart', 'replacesDeleted', 'row', 'sku', 'title'])
  expect(preview.updates).toEqual([])
})

test('IMP-11 a new product without the price column of one site of the table is a required error on that column', async () => {
  const w = await makeFullWorld()
  const extra = `s-extra-${uid()}`
  await addSite(extra)
  const owner = await signInAs(true)

  const preview = await previewOf(owner.token, await fullFile(w, [newRow(w, `N1-${w.u}`)], { skipSlug: extra }))

  expect(preview.errors).toEqual([{ row: 2, column: `${extra}: цена`, code: 'required' }])
  expect(preview.creates).toEqual([])
  expect(preview.token).toBeNull()
})

test.each([{ format: 'xlsx' }, { format: 'csv' }])(
  'IMP-11 the $format export read back as the file is an empty plan with every row unchanged',
  async ({ format }) => {
    const w = await makeFullWorld()
    const owner = await signInAs(true)
    const res = await exportOf(owner.token, `format=${format}&q=${w.u}`)
    const exported = Buffer.from(await res.arrayBuffer())
    const rowCount = format === 'xlsx' ? (await readXlsx(exported, 'Товары'))!.rows.length : 2

    const preview = await previewOf(owner.token, exported, `products.${format}`)

    expect(rowCount).toBe(2)
    expect(preview.fileErrors).toEqual([])
    expect(preview.errors).toEqual([])
    expect(preview.updates).toEqual([])
    expect(preview.creates).toEqual([])
    expect(preview.unchanged).toBe(rowCount)
  }
)

// ---- IMP-12

test('IMP-12 a preview with a change, a create, a new brand and a new group writes nothing', async () => {
  const w = await makeFullWorld()
  const owner = await signInAs(true)
  const dior = `Dior ${w.u}`
  const gNew = `g-new-${w.u}`
  const n1 = `N1-${w.u}`
  const before = await cardOf(w.ai1.sku)
  const file = await fullFile(
    w,
    [
      { common: [w.ai1.sku, 'Парфуми №1', w.secA.slug, dior, gNew, 'нет'], one: 166, two: 175 },
      { common: [n1, 'Парфуми №3', w.secA.slug, dior, gNew, 'нет'], one: 150, two: 160 },
    ],
    { commonHeader: ['Артикул', 'Название', 'Раздел', 'Бренд', 'Группы аромата', 'Топ'] }
  )

  const preview = await previewOf(owner.token, file)

  expect(preview.errors).toEqual([])
  expect(preview.updates).toHaveLength(1)
  expect(preview.creates).toHaveLength(1)
  expect((await cardOf(w.ai1.sku)).product).toEqual(before.product)
  expect(await brandRows(dior)).toEqual([])
  expect(await groupRows(gNew)).toEqual([])
  expect(await rowsOf(n1)).toEqual([])
  expect(await journalCountOf(owner.login)).toBe(0)
})

// ---- IMP-13

test('IMP-13 a product created by the card under the SKU of a create row changes the token', async () => {
  const w = await makeFullWorld()
  const owner = await signInAs(true)
  const manager = await signInAs(false)
  const n1 = `N1-${w.u}`
  const file = await fullFile(w, [newRow(w, n1)])
  const first = await previewOf(owner.token, file)

  const body: AdminCardUpdate = {
    sku: n1,
    title: 'Парфуми №3',
    section: w.secA.slug,
    brand: w.lanvin,
    aromaGroups: [],
    descriptionHtml: '',
    isTop: false,
    sites: (await allSiteSlugs()).map(site => ({ site, price: 100 })),
  }
  const created = await app.request('/admin/products', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...cookieOf(manager.token) },
    body: JSON.stringify(body),
  })
  const second = await previewOf(owner.token, file)

  expect(created.status).toBe(201)
  expect(first.token).toEqual(expect.any(String))
  expect(second.token).toEqual(expect.any(String))
  expect(second.token).not.toBe(first.token)
})

// ---- IMP-15

test('IMP-15 a file with errors is never applied: the token of a clean file is 409 and nothing of the dirty file is written', async () => {
  const w = await makeFullWorld()
  const owner = await signInAs(true)
  const n1 = `N1-${w.u}`
  const dirty = await fullFile(w, [
    { common: [w.ai1.sku, 'Парфуми №1', w.secA.slug, w.chanel, 'нет'], one: 170, two: 175 },
    { common: [w.ai2.sku, 'Парфуми 5 мл', w.secB.slug, w.lanvin, 'да'], one: 'abc', two: 100 },
    newRow(w, n1),
  ])
  const preview = await previewOf(owner.token, dirty)
  const cleanToken = await tokenOf(owner, await fileOf(['Артикул', `${w.sOne.slug}: цена`], [[w.ai1.sku, 171]]))

  const res = await postImport(owner.token, dirty, cleanToken)

  expect(preview.token).toBeNull()
  expect(res.status).toBe(409)
  expect(await res.json()).toEqual({ error: 'preview_stale' })
  expect(siteOf((await cardOf(w.ai1.sku)).product, w.sOne.slug).price).toBe(166)
  expect(await rowsOf(n1)).toEqual([])
  expect(await importEntries(w.ai1.sku)).toEqual([])
})

// ---- IMP-18

test('IMP-18 one journal entry names the counts, the new brand and group, and lists the updated product, then the created one', async () => {
  const w = await makeFullWorld()
  const owner = await signInAs(true)
  const n1 = `N1-${w.u}`
  const dior = `Dior ${w.u}`
  const gNew = `g-new-${w.u}`
  const file = await fullFile(
    w,
    [
      { common: [w.ai1.sku, 'Парфуми №2', w.secA.slug, w.chanel, `${w.gOne}; ${w.gTwo}`, 'нет'], one: 170, two: 175 },
      { common: [n1, 'Парфуми №3', w.secA.slug, dior, gNew, 'нет'], one: 150, two: 160 },
    ],
    { commonHeader: ['Артикул', 'Название', 'Раздел', 'Бренд', 'Группы аромата', 'Топ'] }
  )

  const res = await applyOf(owner, file)

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ updated: 1, created: 1 })
  const entries = await importEntries(w.ai1.sku)
  expect(entries).toHaveLength(1)
  const entry = entries[0]!
  expect(entry).toMatchObject({
    action: `Загрузил товары файлом, изменено 1, создано 1, новый бренд ${dior}, новая группа ${gNew}`,
    scope: 'none',
    siteId: null,
    login: owner.login,
  })
  expect(entry.products.map(p => p.sku)).toEqual([w.ai1.sku, n1])
  expect(entry.products[0]!.title).toBe('Парфуми №2')
  expect(entry.products[0]!.changes.map(c => [c.scope, c.field])).toEqual([
    ['common', 'название'],
    [w.sOne.slug, 'цена'],
  ])
  expect(entry.products[1]).toMatchObject({ title: 'Парфуми №3', changes: [] })
  expect((await importEntries(n1)).map(e => e.id)).toEqual([entry.id])
})

// ---- IMP-23

test('IMP-23 a new product is created active, with a row on every site of the table, the new brand and the new group', async () => {
  const w = await makeFullWorld()
  const owner = await signInAs(true)
  const n1 = `N1-${w.u}`
  const dior = `Dior ${w.u}`
  const gNew = `g-new-${w.u}`
  const file = await fullFile(w, [{ common: [n1, 'Парфуми №3', w.secA.slug, dior, gNew, 'нет'], one: 150, two: 160 }], {
    commonHeader: ['Артикул', 'Название', 'Раздел', 'Бренд', 'Группы аромата', 'Топ'],
  })

  const res = await applyOf(owner, file)

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ updated: 0, created: 1 })
  const { product, options } = await cardOf(n1)
  const slugs = await allSiteSlugs()
  expect(product).toMatchObject({
    sku: n1,
    title: 'Парфуми №3',
    section: w.secA.slug,
    brand: dior,
    aromaGroups: [gNew],
    isTop: false,
    photo: null,
  })
  expect(product.sites.map(s => s.site)).toEqual(slugs)
  expect(siteOf(product, w.sOne.slug)).toMatchObject({ price: 150 })
  expect(siteOf(product, w.sTwo.slug)).toMatchObject({ price: 160 })
  for (const slug of slugs.filter(s => s !== w.sOne.slug && s !== w.sTwo.slug)) {
    expect(siteOf(product, slug)).toMatchObject({ price: 100 })
  }
  expect(await siteRowCount(n1)).toBe(slugs.length)
  expect(await rowsOf(n1)).toMatchObject([{ isActive: true }])
  expect(options.brands).toContain(dior)
  expect(options.aromaGroups).toContain(gNew)
})

test('IMP-23 the SKU of a deleted product is taken by a new row and the old row stays inactive', async () => {
  const w = await makeFullWorld()
  const owner = await signInAs(true)

  const res = await applyOf(
    owner,
    await fullFile(w, [{ common: [w.ai9.sku, 'Парфуми №9', w.secA.slug, w.chanel, 'нет'], one: 150, two: 160 }])
  )

  expect(res.status).toBe(200)
  const rows = await rowsOf(w.ai9.sku)
  expect(rows).toHaveLength(2)
  expect(rows[0]).toMatchObject({ id: w.ai9.id, isActive: false, title: 'Видалений' })
  expect(rows[1]).toMatchObject({ isActive: true, title: 'Парфуми №9' })
  expect((await cardOf(w.ai9.sku)).product.title).toBe('Парфуми №9')
})
