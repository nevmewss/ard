import { randomInt, randomUUID } from 'node:crypto'
import { and, eq, ne, sql } from 'drizzle-orm'
import { expect } from 'vitest'
import type { AdminCard, AdminCardOptions } from '@limans/contracts/admin-product-card'
import type { ImportPreview } from '@limans/contracts/admin-import'
import { createAccount } from '../src/admin/accounts.ts'
import { db } from '../src/db/client.ts'
import {
  adminJournal,
  aromaGroups,
  brands,
  productAromaGroups,
  products,
  sections,
  siteProducts,
  sites,
} from '../src/db/schema.ts'

// Shared by the files of the import tests. It never imports the app: the opencart files must set OPENCART_STOCK_URL before the app is loaded.
type App = { request: (input: string, init?: RequestInit) => Response | Promise<Response> }

export const PASSWORD = 'secret-pass-1'
export const VOLUME = 'Объём, мл'
export const MIB = 5 * 1024 * 1024

// Digits only: a SKU for 5 ml needs digits, and the same number inside every slug and title lets q find the rows of one test
export function uid() {
  return String(randomInt(100_000_000, 1_000_000_000))
}

function uniqueIp() {
  return `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`
}

export function cookieOf(token: string | undefined): Record<string, string> {
  return token === undefined ? {} : { Cookie: `admin_session=${token}` }
}

function firstId(rows: { id: number }[]) {
  const [row] = rows
  if (!row) {
    throw new Error('insert did not return a row')
  }
  return row.id
}

export type Sku = { sku: string; id: number }

// The example world of api-admin-import.md. The sites are created s-two first, so the id order differs from the alphabetical one.
// Runs in the all-sites project, alone in the database: it deletes every product first (site_products go by cascade), then creates its sites and products.
// Every product gets a row on every site of the table, the example values on the world's own sites, hidden at 100 on the others.
export async function makeWorld() {
  await db.delete(products)
  const u = uid()
  const sTwoSlug = `s-two-${u}`
  const sOneSlug = `s-one-${u}`
  const sTwoId = firstId(
    await db
      .insert(sites)
      .values({ slug: sTwoSlug, title: `Сайт ${sTwoSlug}` })
      .returning()
  )
  const sOneId = firstId(
    await db
      .insert(sites)
      .values({ slug: sOneSlug, title: `Сайт ${sOneSlug}` })
      .returning()
  )
  const secA = { slug: `sec-a-${u}`, title: 'Розділ А' }
  const secB = { slug: `sec-b-${u}`, title: 'Розділ Б' }
  const secAId = firstId(await db.insert(sections).values(secA).returning())
  const secBId = firstId(await db.insert(sections).values(secB).returning())
  const chanel = `Chanel ${u}`
  const lanvin = `Lanvin ${u}`
  const chanelId = firstId(await db.insert(brands).values({ title: chanel }).returning())
  const lanvinId = firstId(await db.insert(brands).values({ title: lanvin }).returning())
  const gOne = `g-one-${u}`
  const gTwo = `g-two-${u}`
  const gThree = `g-three-${u}`
  const gOneId = firstId(await db.insert(aromaGroups).values({ title: gOne }).returning())
  const gTwoId = firstId(await db.insert(aromaGroups).values({ title: gTwo }).returning())
  firstId(await db.insert(aromaGroups).values({ title: gThree }).returning())

  const foreignSiteIds = (
    await db
      .select({ id: sites.id })
      .from(sites)
      .where(and(ne(sites.id, sOneId), ne(sites.id, sTwoId)))
  ).map(row => row.id)

  async function addRows(productId: number, own: { siteId: number; price: number }[]) {
    await db
      .insert(siteProducts)
      .values([
        ...own.map(row => ({ ...row, productId })),
        ...foreignSiteIds.map(siteId => ({ siteId, productId, price: 100 })),
      ])
  }

  const ai1Sku = `AI1-${u}`
  const ai1Id = firstId(
    await db
      .insert(products)
      .values({
        sku: ai1Sku,
        sectionId: secAId,
        title: 'Парфуми №1',
        brandId: chanelId,
        descriptionHtml: '<p>A</p>',
        isTop: false,
      })
      .returning()
  )
  await db.insert(productAromaGroups).values({ productId: ai1Id, aromaGroupId: gTwoId })
  await db.insert(productAromaGroups).values({ productId: ai1Id, aromaGroupId: gOneId })
  await addRows(ai1Id, [
    { siteId: sOneId, price: 166 },
    { siteId: sTwoId, price: 175 },
  ])

  const ai2Sku = `0${randomInt(1, 10)}${u}`
  const ai2Id = firstId(
    await db
      .insert(products)
      .values({
        sku: ai2Sku,
        sectionId: secBId,
        title: 'Парфуми 5 мл',
        brandId: lanvinId,
        descriptionHtml: 'Масла - {масла}%<br />',
        isTop: true,
      })
      .returning()
  )
  await addRows(ai2Id, [
    { siteId: sOneId, price: 120 },
    { siteId: sTwoId, price: 100 },
  ])

  const ai9Sku = `AI9-${u}`
  const ai9Id = firstId(
    await db
      .insert(products)
      .values({
        sku: ai9Sku,
        sectionId: secAId,
        title: 'Видалений',
        brandId: chanelId,
        descriptionHtml: '<p>old</p>',
        isActive: false,
      })
      .returning()
  )
  await addRows(ai9Id, [
    { siteId: sOneId, price: 50 },
    { siteId: sTwoId, price: 50 },
  ])

  return {
    u,
    foreignSiteIds,
    sOne: { slug: sOneSlug, id: sOneId },
    sTwo: { slug: sTwoSlug, id: sTwoId },
    secA: { ...secA, id: secAId },
    secB: { ...secB, id: secBId },
    chanel,
    lanvin,
    brandIds: { chanel: chanelId, lanvin: lanvinId },
    gOne,
    gTwo,
    gThree,
    ai1: { sku: ai1Sku, id: ai1Id } as Sku,
    ai2: { sku: ai2Sku, id: ai2Id } as Sku,
    ai9: { sku: ai9Sku, id: ai9Id } as Sku,
  }
}

export type World = Awaited<ReturnType<typeof makeWorld>>

export async function extraProduct(
  w: World,
  input: { sku: string; sectionId?: number; title?: string; price?: number }
) {
  const id = firstId(
    await db
      .insert(products)
      .values({
        sku: input.sku,
        sectionId: input.sectionId ?? w.secA.id,
        title: input.title ?? `Інший ${w.u}`,
        brandId: w.brandIds.chanel,
        descriptionHtml: '<p>x</p>',
      })
      .returning()
  )
  const siteIds = (await db.select({ id: sites.id }).from(sites)).map(row => row.id)
  await db.insert(siteProducts).values(
    siteIds.map(siteId => ({
      siteId,
      productId: id,
      price: input.price ?? 150,
    }))
  )
  return id
}

// A site a test creates after the world, with a row for every product of the table, as docs/new-site.md does
export async function addSite(slug: string) {
  const siteId = firstId(
    await db
      .insert(sites)
      .values({ slug, title: `Сайт ${slug}` })
      .returning()
  )
  const ids = await db.select({ id: products.id }).from(products)
  if (ids.length > 0) {
    await db.insert(siteProducts).values(ids.map(row => ({ siteId, productId: row.id, price: 100 })))
  }
  return siteId
}

// ---- files

export type Cell = { t: string; v?: unknown }
export type Sheet = { header: string[]; rows: Record<string, Cell | undefined>[]; aoa: (Cell | undefined)[][] }

export async function xlsxBytes(sheetsList: { name: string; aoa: unknown[][] }[]): Promise<Buffer> {
  const XLSX = await import('xlsx')
  const book = XLSX.utils.book_new()
  for (const { name, aoa } of sheetsList) {
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(aoa), name)
  }
  return Buffer.from(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Uint8Array)
}

export async function readXlsx(bytes: Buffer, name: string): Promise<Sheet | undefined> {
  const XLSX = await import('xlsx')
  const book = XLSX.read(bytes)
  const ws = book.Sheets[name]
  if (!ws) {
    return undefined
  }
  const range = XLSX.utils.decode_range(ws['!ref'] ?? 'A1:A1')
  const aoa: (Cell | undefined)[][] = []
  for (let r = 0; r <= range.e.r; r++) {
    const line: (Cell | undefined)[] = []
    for (let c = 0; c <= range.e.c; c++) {
      line.push(ws[XLSX.utils.encode_cell({ r, c })] as Cell | undefined)
    }
    aoa.push(line)
  }
  const header = (aoa[0] ?? []).map(cell => String(cell?.v ?? ''))
  const rows = aoa.slice(1).map(line => {
    const row: Record<string, Cell | undefined> = {}
    header.forEach((h, i) => {
      row[h] = line[i]
    })
    return row
  })
  return { header, rows, aoa }
}

export async function sheetOf(res: Response, name = 'Товары'): Promise<Sheet> {
  expect(res.status).toBe(200)
  const sheet = await readXlsx(Buffer.from(await res.arrayBuffer()), name)
  if (!sheet) {
    throw new Error(`no sheet ${name}`)
  }
  return sheet
}

export function isBlank(cell: Cell | undefined) {
  return cell === undefined || cell.v === '' || cell.v === null
}

export function skusIn(sheet: Sheet) {
  return sheet.rows.map(r => r['Артикул']?.v)
}

export function rowOf(sheet: Sheet, sku: string) {
  const row = sheet.rows.find(r => r['Артикул']?.v === sku)
  if (!row) {
    throw new Error(`no row for ${sku}`)
  }
  return row
}

// Every file of the tests names the volume column, empty
export function tableOf(header: string[], rows: unknown[][]): unknown[][] {
  return [[...header, VOLUME], ...rows.map(row => [...row, null])]
}

export async function fileOf(header: string[], rows: unknown[][]): Promise<Buffer> {
  return xlsxBytes([{ name: 'Товары', aoa: tableOf(header, rows) }])
}

export function csvBytes(text: string): Buffer {
  return Buffer.from(text, 'utf8')
}

export async function allSiteSlugs(): Promise<string[]> {
  return (await db.select({ slug: sites.slug }).from(sites).orderBy(sites.id)).map(row => row.slug)
}

export type FullRow = {
  common: unknown[]
  one: number | string
  two: number | string
}

// A file with the price column of every site of the table: the sites of the test take the values of the row, the others 100.
// skipSlug leaves one site column out.
export async function fullFile(
  w: World,
  rows: FullRow[],
  options: { commonHeader?: string[]; skipSlug?: string } = {}
): Promise<Buffer> {
  const commonHeader = options.commonHeader ?? ['Артикул', 'Название', 'Раздел', 'Бренд', 'Топ']
  const slugs = (await allSiteSlugs()).filter(slug => slug !== options.skipSlug)
  const header = [...commonHeader]
  for (const slug of slugs) {
    header.push(`${slug}: цена`)
  }
  const body = rows.map(row => {
    const cells = [...row.common]
    for (const slug of slugs) {
      const isOne = slug === w.sOne.slug
      const isTwo = slug === w.sTwo.slug
      cells.push(isOne ? row.one : isTwo ? row.two : 100)
    }
    return cells
  })
  return fileOf(header, body)
}

export function formOf(file: Buffer | string | undefined, name = 'p.xlsx', token?: string | Buffer) {
  const form = new FormData()
  if (typeof file === 'string') {
    form.append('file', file)
  } else if (file) {
    form.append('file', new Blob([new Uint8Array(file)]), name)
  }
  if (typeof token === 'string') {
    form.append('token', token)
  } else if (token) {
    form.append('token', new Blob([new Uint8Array(token)]), 'token.txt')
  }
  return form
}

// ---- requests against one app

export type CardResponse = { product: AdminCard; options: AdminCardOptions }

export function createApi(target: App) {
  async function signInAs(isOwner: boolean) {
    const login = `u${randomUUID().slice(0, 8)}`
    const created = await createAccount({ login, name: 'Влад', password: PASSWORD, isOwner })
    if (!created.ok) {
      throw new Error(`createAccount failed: ${JSON.stringify(created.problems)}`)
    }
    const res = await target.request('/admin/login', {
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

  // The format is required (IMP-5), so a request that does not test it gets xlsx
  async function exportOf(token: string | undefined, query: string, raw = false) {
    const full = raw || query.includes('format=') ? query : `format=xlsx${query ? `&${query}` : ''}`
    return target.request(`/admin/products/export${full ? `?${full}` : ''}`, { headers: cookieOf(token) })
  }

  function postPreview(token: string | undefined, file: Buffer | string | undefined, name = 'p.xlsx') {
    return target.request('/admin/products/import/preview', {
      method: 'POST',
      headers: cookieOf(token),
      body: formOf(file, name),
    })
  }

  function postImport(
    token: string | undefined,
    file: Buffer | string | undefined,
    importToken: string | Buffer | undefined,
    name = 'p.xlsx'
  ) {
    return target.request('/admin/products/import', {
      method: 'POST',
      headers: cookieOf(token),
      body: formOf(file, name, importToken),
    })
  }

  async function previewOf(token: string, file: Buffer, name = 'p.xlsx'): Promise<ImportPreview> {
    const res = await postPreview(token, file, name)
    expect(res.status).toBe(200)
    return ((await res.json()) as { preview: ImportPreview }).preview
  }

  async function tokenOf(owner: { token: string }, file: Buffer): Promise<string> {
    const preview = await previewOf(owner.token, file)
    expect(preview.fileErrors).toEqual([])
    expect(preview.errors).toEqual([])
    if (!preview.token) {
      throw new Error('the clean file got no token')
    }
    return preview.token
  }

  async function applyOf(owner: { token: string }, file: Buffer) {
    return postImport(owner.token, file, await tokenOf(owner, file))
  }

  async function cardOf(sku: string): Promise<CardResponse> {
    const viewer = await signInAs(false)
    const res = await target.request(`/admin/products/${encodeURIComponent(sku)}`, { headers: cookieOf(viewer.token) })
    expect(res.status).toBe(200)
    return (await res.json()) as CardResponse
  }

  // Saves the card the way a person does, with one field changed; the product has rows on the sites of its card only
  async function saveCard(sku: string, change: (card: AdminCard) => void) {
    const { product } = await cardOf(sku)
    change(product)
    const actor = await signInAs(false)
    const res = await target.request(`/admin/products/${encodeURIComponent(sku)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...cookieOf(actor.token) },
      body: JSON.stringify({
        sku: product.sku,
        title: product.title,
        section: product.section,
        brand: product.brand,
        aromaGroups: product.aromaGroups,
        descriptionHtml: product.descriptionHtml,
        isTop: product.isTop,
        sites: product.sites.map(s => ({ site: s.site, price: s.price })),
      }),
    })
    expect(res.status).toBe(200)
  }

  return { signInAs, exportOf, postPreview, postImport, previewOf, tokenOf, applyOf, cardOf, saveCard }
}

export function siteOf(card: AdminCard, slug: string) {
  const found = card.sites.find(s => s.site === slug)
  if (!found) {
    throw new Error(`site ${slug} is not in the card`)
  }
  return found
}

// ---- database

export async function journalOf(sku: string) {
  return db
    .select()
    .from(adminJournal)
    .where(sql`${adminJournal.products} @> ${JSON.stringify([{ sku }])}::jsonb`)
    .orderBy(adminJournal.id)
}

export async function importEntries(sku: string) {
  return (await journalOf(sku)).filter(e => e.action.startsWith('Загрузил товары файлом'))
}

export async function journalCountOf(login: string) {
  return (await db.select().from(adminJournal).where(eq(adminJournal.login, login))).length
}

export async function siteRow(productId: number, siteId: number) {
  const [row] = await db
    .select({ price: siteProducts.price })
    .from(siteProducts)
    .where(and(eq(siteProducts.productId, productId), eq(siteProducts.siteId, siteId)))
  return row
}

export async function rowsOf(sku: string) {
  return db.select().from(products).where(eq(products.sku, sku)).orderBy(products.id)
}

export async function brandRows(title: string) {
  return db.select().from(brands).where(eq(brands.title, title))
}

export async function groupRows(title: string) {
  return db.select().from(aromaGroups).where(eq(aromaGroups.title, title))
}
