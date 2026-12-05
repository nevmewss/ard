import { createHash } from 'node:crypto'
import type { ImportPreview } from '@limans/contracts/admin-import'
import {
  csvText,
  exportCells,
  fileHeader,
  parseCsv,
  parseProductTable,
  planImport,
  storedBefore,
  type ExportProduct,
  type ExportSite,
  type FileCell,
  type ImportPlan,
  type ParsedTable,
} from '@limans/domain/admin-import'
import { filterAdminList, type AdminListFilters } from '@limans/domain/admin-list'
import { skuInFeed } from '@limans/domain/stock'
import { and, asc, eq, inArray, notInArray, sql } from 'drizzle-orm'
import * as XLSX from 'xlsx'
import { db, type Tx } from '../db/client.ts'
import { ownSection } from '../own-sections.ts'
import { aromaGroups, brands, productAromaGroups, products, sections, siteProducts, sites } from '../db/schema.ts'
import { stockFeed } from '../stock-source.ts'
import { writeJournal } from './journal.ts'
import { createByTitle } from './product-card.ts'

const PRODUCTS_SHEET = 'Товары'
const REFERENCE_SHEET = 'Справочник'
const PREVIEW_ERRORS = 200
const IMPORT_LOCK_KEY = 833177012
const ZIP_START = [0x50, 0x4b, 0x03, 0x04]
const OLE_START = [0xd0, 0xcf, 0x11, 0xe0]
const COLUMN_WIDTHS: Record<string, number> = {
  Артикул: 12,
  Название: 40,
  Раздел: 12,
  Бренд: 18,
  'Группы аромата': 24,
  Описание: 50,
}

type Executor = Pick<Tx, 'select' | 'selectDistinct'>

type Named = { id: number; slug: string; title: string }

type StoredCatalog = {
  sites: Named[]
  sections: Named[]
  brands: string[]
  aromaGroups: string[]
  products: ExportProduct[]
  productIds: Map<string, number>
  deletedSkus: string[]
}

export class MissingSiteRow extends Error {}

async function storedCatalog(executor: Executor): Promise<StoredCatalog> {
  const active = eq(products.isActive, true)
  const [siteRows, sectionRows, brandRows, groupRows, productRows, groupLinks, siteLinks, deletedRows] =
    await Promise.all([
      executor.select({ id: sites.id, slug: sites.slug, title: sites.title }).from(sites).orderBy(asc(sites.id)),
      executor
        .select({ id: sections.id, slug: sections.slug, title: sections.title })
        .from(sections)
        .where(ownSection())
        .orderBy(asc(sections.id)),
      executor.select({ title: brands.title }).from(brands).orderBy(asc(brands.id)),
      executor.select({ title: aromaGroups.title }).from(aromaGroups).orderBy(asc(aromaGroups.id)),
      executor
        .select({
          id: products.id,
          sku: products.sku,
          title: products.title,
          section: sections.slug,
          brand: brands.title,
          descriptionHtml: products.descriptionHtml,
          isTop: products.isTop,
        })
        .from(products)
        .innerJoin(sections, eq(sections.id, products.sectionId))
        .innerJoin(brands, eq(brands.id, products.brandId))
        .where(active)
        .orderBy(asc(products.id)),
      executor
        .select({ productId: productAromaGroups.productId, title: aromaGroups.title })
        .from(productAromaGroups)
        .innerJoin(aromaGroups, eq(aromaGroups.id, productAromaGroups.aromaGroupId))
        .innerJoin(products, eq(products.id, productAromaGroups.productId))
        .where(active)
        .orderBy(asc(aromaGroups.id)),
      executor
        .select({
          productId: siteProducts.productId,
          siteId: siteProducts.siteId,
          price: siteProducts.price,
        })
        .from(siteProducts),
      executor
        .selectDistinct({ sku: products.sku })
        .from(products)
        .where(
          and(
            eq(products.isActive, false),
            notInArray(products.sku, executor.select({ sku: products.sku }).from(products).where(active))
          )
        ),
    ])
  const groupsOf = new Map<number, string[]>()
  for (const link of groupLinks) {
    groupsOf.set(link.productId, [...(groupsOf.get(link.productId) ?? []), link.title])
  }
  const siteRowOf = new Map(siteLinks.map(row => [`${row.productId}:${row.siteId}`, row]))
  return {
    sites: siteRows,
    sections: sectionRows,
    brands: brandRows.map(row => row.title),
    aromaGroups: groupRows.map(row => row.title),
    products: productRows.map(({ id, ...product }) => ({
      ...product,
      aromaGroups: groupsOf.get(id) ?? [],
      sites: siteRows.map((site): ExportSite => {
        const own = siteRowOf.get(`${id}:${site.id}`)
        if (!own) {
          throw new MissingSiteRow(`product ${id} has no row on site ${site.id}`)
        }
        return { site: site.slug, price: own.price }
      }),
    })),
    productIds: new Map(productRows.map(product => [product.sku, product.id])),
    deletedSkus: deletedRows.map(row => row.sku),
  }
}

function planned(
  table: FileCell[][],
  catalog: StoredCatalog,
  feed: unknown
): { parsed: ParsedTable; plan: ImportPlan } {
  const slugs = catalog.sites.map(site => site.slug)
  const parsed = parseProductTable(table, slugs)
  const plan = planImport(parsed, {
    sites: slugs,
    sections: catalog.sections,
    brands: catalog.brands,
    aromaGroups: catalog.aromaGroups,
    products: catalog.products,
    deletedSkus: catalog.deletedSkus,
    isOwner: true,
    opencartHasSku: sku => skuInFeed(feed, sku),
  })
  return { parsed, plan }
}

function fileSkus(parsed: ParsedTable): string[] {
  return [...new Set(parsed.rows.flatMap(row => (!row.blank && row.sku ? [row.sku] : [])))]
}

function previewToken(bytes: Uint8Array, parsed: ParsedTable, catalogProducts: ExportProduct[]): string {
  const bySku = new Map(catalogProducts.map(product => [product.sku, product]))
  const states = fileSkus(parsed)
    .sort()
    .map(sku => [sku, bySku.get(sku) ?? null])
  return createHash('sha256')
    .update(createHash('sha256').update(bytes).digest())
    .update(JSON.stringify(states))
    .digest('base64url')
}

function isBlankCell(cell: FileCell | undefined): boolean {
  return cell === undefined || cell === null || (typeof cell === 'string' && cell.trim() === '')
}

function startsWith(bytes: Uint8Array, prefix: number[]): boolean {
  return prefix.every((byte, index) => bytes[index] === byte)
}

function sheetTable(bytes: Uint8Array, maxRows: number): FileCell[][] | null {
  let book: XLSX.WorkBook
  try {
    book = XLSX.read(bytes, {
      type: 'array',
      sheetRows: maxRows + 2,
      cellFormula: false,
      cellHTML: false,
      cellText: false,
    })
  } catch {
    return null
  }
  const name = book.SheetNames.includes(PRODUCTS_SHEET) ? PRODUCTS_SHEET : book.SheetNames[0]
  const sheet = name === undefined ? undefined : book.Sheets[name]
  if (!sheet) {
    return null
  }
  const ref = sheet['!ref']
  if (!ref) {
    return []
  }
  // the used range may start below A1, and row numbers in errors must match the ones Excel shows
  const range = { s: { r: 0, c: 0 }, e: XLSX.utils.decode_range(ref).e }
  return XLSX.utils.sheet_to_json<FileCell[]>(sheet, { header: 1, raw: true, defval: null, blankrows: true, range })
}

export type FileReadFailure =
  | { status: 413; body: { error: 'too_many_rows'; limit: number; rows: number } }
  | { status: 415; body: { error: 'unsupported_file'; reason: 'xls' | 'not_utf8' | 'unreadable' } }

function unsupported(reason: 'xls' | 'not_utf8' | 'unreadable'): FileReadFailure {
  return { status: 415, body: { error: 'unsupported_file', reason } }
}

export function readProductFile(bytes: Uint8Array, maxRows: number): { table: FileCell[][] } | FileReadFailure {
  let table: FileCell[][]
  if (startsWith(bytes, ZIP_START)) {
    const read = sheetTable(bytes, maxRows)
    if (!read) {
      return unsupported('unreadable')
    }
    table = read
  } else if (startsWith(bytes, OLE_START)) {
    return unsupported('xls')
  } else {
    let text: string
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      return unsupported('not_utf8')
    }
    table = parseCsv(text)
  }
  let filled = table.length
  while (filled > 0 && table[filled - 1]!.every(cell => isBlankCell(cell))) {
    filled -= 1
  }
  const rows = Math.max(0, filled - 1)
  if (rows > maxRows) {
    return { status: 413, body: { error: 'too_many_rows', limit: maxRows, rows } }
  }
  return { table: table.slice(0, filled) }
}

export async function previewImport(bytes: Uint8Array, table: FileCell[][]): Promise<ImportPreview> {
  const catalog = await db.transaction(tx => storedCatalog(tx), {
    isolationLevel: 'repeatable read',
    accessMode: 'read only',
  })
  const feed = (await stockFeed.read())?.payload ?? null
  const { parsed, plan } = planned(table, catalog, feed)
  return {
    fileErrors: parsed.fileErrors,
    errors: plan.errors.slice(0, PREVIEW_ERRORS),
    errorsTotal: plan.errors.length,
    updates: plan.updates.map(({ row, sku, title, changes }) => ({ row, sku, title, changes })),
    creates: plan.creates.map(({ row, sku, title, replacesDeleted }) => ({
      row,
      sku,
      title,
      replacesDeleted,
      opencart: skuInFeed(feed, sku) ? true : null,
    })),
    unchanged: plan.unchanged,
    blank: plan.blank,
    absentFromFile: plan.absentFromFile,
    newBrands: plan.newBrands,
    newGroups: plan.newGroups,
    token: parsed.fileErrors.length || plan.errors.length ? null : previewToken(bytes, parsed, catalog.products),
  }
}

function idsByTitle(rows: { id: number; title: string }[]): Map<string, number> {
  return new Map(rows.map(row => [row.title.toLowerCase(), row.id]))
}

function sameGroups(before: string[], after: string[]): boolean {
  return before.length === after.length && before.every(title => after.includes(title))
}

function changedFields<T extends Record<string, unknown>>(was: T, now: T): Partial<T> {
  return Object.fromEntries(Object.entries(now).filter(([key, value]) => was[key] !== value)) as Partial<T>
}

function namesPart(one: string, many: string, names: string[]): string[] {
  return names.length ? [`${names.length === 1 ? one : many} ${names.join(', ')}`] : []
}

function importAction(plan: ImportPlan): string {
  return [
    `Загрузил товары файлом, изменено ${plan.updates.length}, создано ${plan.creates.length}`,
    ...namesPart('новый бренд', 'новые бренды', plan.newBrands),
    ...namesPart('новая группа', 'новые группы', plan.newGroups),
  ].join(', ')
}

async function writePlan(tx: Tx, plan: ImportPlan, catalog: StoredCatalog): Promise<void> {
  await createByTitle(tx, brands, plan.newBrands)
  await createByTitle(tx, aromaGroups, plan.newGroups)
  const [brandRows, groupRows] = await Promise.all([
    tx.select({ id: brands.id, title: brands.title }).from(brands),
    tx.select({ id: aromaGroups.id, title: aromaGroups.title }).from(aromaGroups),
  ])
  const brandId = idsByTitle(brandRows)
  const groupId = idsByTitle(groupRows)
  const sectionId = new Map(catalog.sections.map(section => [section.slug, section.id]))
  const siteId = new Map(catalog.sites.map(site => [site.slug, site.id]))
  const stored = new Map(catalog.products.map(product => [product.sku, product]))
  const columns = (product: ExportProduct) => ({
    title: product.title,
    sectionId: sectionId.get(product.section)!,
    brandId: brandId.get(product.brand.toLowerCase())!,
    descriptionHtml: product.descriptionHtml,
    isTop: product.isTop,
  })
  const groupLinks = (productId: number, product: ExportProduct) =>
    product.aromaGroups.map(title => ({ productId, aromaGroupId: groupId.get(title.toLowerCase())! }))
  const siteColumns = (site: ExportSite) => ({ price: site.price })

  const slugs = catalog.sites.map(site => site.slug)
  for (const { sku, after } of plan.updates) {
    const productId = catalog.productIds.get(sku)!
    const before = storedBefore(stored.get(sku)!, slugs)
    const common = changedFields(columns(before), columns(after))
    if (Object.keys(common).length) {
      await tx.update(products).set(common).where(eq(products.id, productId))
    }
    if (!sameGroups(before.aromaGroups, after.aromaGroups)) {
      await tx.delete(productAromaGroups).where(eq(productAromaGroups.productId, productId))
      if (after.aromaGroups.length) {
        await tx.insert(productAromaGroups).values(groupLinks(productId, after))
      }
    }
    for (const site of after.sites) {
      const was = before.sites.find(item => item.site === site.site)!
      const own = changedFields(siteColumns(was), siteColumns(site))
      if (Object.keys(own).length) {
        await tx
          .update(siteProducts)
          .set(own)
          .where(and(eq(siteProducts.productId, productId), eq(siteProducts.siteId, siteId.get(site.site)!)))
      }
    }
  }

  for (const { sku, after } of plan.creates) {
    const [created] = await tx
      .insert(products)
      .values({ sku, ...columns(after) })
      .returning({ id: products.id })
    if (!created) {
      throw new Error(`Product ${sku} was not created`)
    }
    if (after.aromaGroups.length) {
      await tx.insert(productAromaGroups).values(groupLinks(created.id, after))
    }
    await tx
      .insert(siteProducts)
      .values(
        after.sites.map(site => ({ siteId: siteId.get(site.site)!, productId: created.id, ...siteColumns(site) }))
      )
  }
}

export type ImportApplied = { ok: true; updated: number; created: number } | { ok: false }

export async function applyImport(
  bytes: Uint8Array,
  table: FileCell[][],
  token: string,
  accountId: number
): Promise<ImportApplied> {
  const feed = (await stockFeed.read())?.payload ?? null
  return db.transaction(async (tx): Promise<ImportApplied> => {
    // two uploads that only create products lock no rows, so they queue here and the second sees the first
    await tx.execute(sql`select pg_advisory_xact_lock(${IMPORT_LOCK_KEY})`)
    const slugs = (await tx.select({ slug: sites.slug }).from(sites).orderBy(asc(sites.id))).map(site => site.slug)
    const skus = fileSkus(parseProductTable(table, slugs))
    if (skus.length) {
      await tx
        .select({ id: products.id })
        .from(products)
        .where(and(eq(products.isActive, true), inArray(products.sku, skus)))
        .for('update')
    }
    const catalog = await storedCatalog(tx)
    const { parsed, plan } = planned(table, catalog, feed)
    if (parsed.fileErrors.length || plan.errors.length || previewToken(bytes, parsed, catalog.products) !== token) {
      return { ok: false }
    }
    if (!plan.updates.length && !plan.creates.length) {
      return { ok: true, updated: 0, created: 0 }
    }
    await writePlan(tx, plan, catalog)
    await writeJournal(
      {
        accountId,
        action: importAction(plan),
        scope: { kind: 'none' },
        products: [
          ...plan.updates.map(update => ({ sku: update.sku, title: update.title, changes: update.journalChanges })),
          ...plan.creates.map(create => ({ sku: create.sku, title: create.title, changes: [] })),
        ],
      },
      tx
    )
    return { ok: true, updated: plan.updates.length, created: plan.creates.length }
  })
}

export type ProductExport = { catalog: StoredCatalog; table: FileCell[][] }

export async function exportTable(filters: Omit<AdminListFilters, 'outOfStockOnly'>): Promise<ProductExport> {
  const catalog = await db.transaction(tx => storedCatalog(tx), {
    isolationLevel: 'repeatable read',
    accessMode: 'read only',
  })
  const slugs = catalog.sites.map(site => site.slug)
  const rows = filterAdminList(catalog.products, { ...filters, outOfStockOnly: false }, null)
  return { catalog, table: [fileHeader(slugs), ...rows.map(product => exportCells(product, slugs))] }
}

export function productsCsv({ table }: ProductExport): string {
  return csvText(table)
}

function referenceTable(catalog: StoredCatalog): FileCell[][] {
  const lists: FileCell[][][] = [
    [['Раздел', 'Название раздела'], ...catalog.sections.map(section => [section.slug, section.title])],
    [['Бренд'], ...catalog.brands.map(brand => [brand])],
    [['Группа аромата'], ...catalog.aromaGroups.map(group => [group])],
    [['Сайт', 'Название сайта'], ...catalog.sites.map(site => [site.slug, site.title])],
  ]
  const height = Math.max(...lists.map(list => list.length))
  return Array.from({ length: height }, (_, index) =>
    lists.flatMap((list, position) => [
      ...(list[index] ?? list[0]!.map(() => null)),
      ...(position < lists.length - 1 ? [null] : []),
    ])
  )
}

export function productsWorkbook({ catalog, table }: ProductExport): Buffer {
  const book = XLSX.utils.book_new()
  const sheet = XLSX.utils.aoa_to_sheet(table)
  sheet['!cols'] = (table[0] ?? []).map(name => ({ wch: COLUMN_WIDTHS[String(name)] ?? 12 }))
  XLSX.utils.book_append_sheet(book, sheet, PRODUCTS_SHEET)
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(referenceTable(catalog)), REFERENCE_SHEET)
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx', compression: true })
}
