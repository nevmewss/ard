import { cardChanges, type CardChange, type CardValues } from './admin-card.ts'
import { cardPriceProblems, type CardPriceProblem } from './admin-price.ts'
import { cleanDescriptionHtml } from './description-html.ts'
import { gelCard } from './gel.ts'
import { volumeFromSku } from './volume.ts'

export type FileCell = string | number | boolean | null

export type FieldProblem = 'empty' | 'too_long' | 'has_space' | 'not_whole' | 'out_of_range'

const PRICE_LIMIT = 1_000_000
const TEXT_LIMITS = { sku: 32, title: 200, brand: 100, group: 60 } as const

export function cardFieldProblem(
  field: 'sku' | 'title' | 'brand' | 'group' | 'price',
  value: string | number
): FieldProblem | null {
  if (field === 'price') {
    const price = Number(value)
    if (!Number.isInteger(price)) {
      return 'not_whole'
    }
    return Math.abs(price) > PRICE_LIMIT ? 'out_of_range' : null
  }
  const text = String(value).trim()
  if (!text) {
    return 'empty'
  }
  if (text.length > TEXT_LIMITS[field]) {
    return 'too_long'
  }
  return field === 'sku' && /\s/.test(text) ? 'has_space' : null
}

export type ExportSite = {
  site: string
  price: number
}

export type ExportProduct = {
  sku: string
  title: string
  section: string
  brand: string
  aromaGroups: string[]
  descriptionHtml: string
  isTop: boolean
  sites: ExportSite[]
}

const SKU_COLUMN = 'Артикул'
const VOLUME_COLUMN = 'Объём, мл'

type CommonField = 'title' | 'section' | 'brand' | 'aromaGroups' | 'descriptionHtml' | 'isTop'
type SiteField = 'price'

const COMMON_COLUMNS: [string, CommonField][] = [
  ['Название', 'title'],
  ['Раздел', 'section'],
  ['Бренд', 'brand'],
  ['Группы аромата', 'aromaGroups'],
  ['Описание', 'descriptionHtml'],
  ['Топ', 'isTop'],
]

const SITE_COLUMNS: [string, SiteField][] = [['цена', 'price']]

const CREATE_REQUIRED: CommonField[] = ['title', 'section', 'brand', 'isTop']

type Column =
  | { name: string; kind: 'sku' }
  | { name: string; kind: 'volume' }
  | { name: string; kind: 'common'; field: CommonField }
  | { name: string; kind: 'site'; site: string; field: SiteField }

function siteColumnName(site: string, label: string): string {
  return `${site}: ${label}`
}

function commonColumnName(field: CommonField): string {
  return COMMON_COLUMNS.find(([, key]) => key === field)![0]
}

function siteFieldColumnName(site: string, field: SiteField): string {
  return siteColumnName(site, SITE_COLUMNS.find(([, key]) => key === field)![0])
}

function fileColumns(sites: string[]): Column[] {
  return [
    { name: SKU_COLUMN, kind: 'sku' },
    ...COMMON_COLUMNS.map(([name, field]): Column => ({ name, kind: 'common', field })),
    { name: VOLUME_COLUMN, kind: 'volume' },
    ...sites.flatMap(site =>
      SITE_COLUMNS.map(([label, field]): Column => ({ name: siteColumnName(site, label), kind: 'site', site, field }))
    ),
  ]
}

export function fileHeader(sites: string[]): string[] {
  return fileColumns(sites).map(column => column.name)
}

function yesNo(value: boolean): string {
  return value ? 'да' : 'нет'
}

function textCell(text: string): FileCell {
  return text ? text : null
}

function siteCells(site: ExportSite): FileCell[] {
  return [site.price]
}

export function exportCells(product: ExportProduct, sites: string[]): FileCell[] {
  return [
    product.sku,
    product.title,
    product.section,
    product.brand,
    textCell(product.aromaGroups.join('; ')),
    textCell(product.descriptionHtml),
    yesNo(product.isTop),
    volumeFromSku(product.sku),
    ...sites.flatMap(slug => siteCells(product.sites.find(site => site.site === slug)!)),
  ]
}

const FORMULA_START = /^[=+\-@]/
const PROTECTED_FORMULA = /^'[=+\-@]/
const NEEDS_QUOTES = /[;"\r\n]/
const CSV_DELIMITERS = [';', ',', '\t']

function csvCell(cell: FileCell): string {
  if (cell === null) {
    return ''
  }
  if (typeof cell !== 'string') {
    return String(cell)
  }
  const text = FORMULA_START.test(cell) ? `'${cell}` : cell
  return NEEDS_QUOTES.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function csvText(table: FileCell[][]): string {
  return `\uFEFF${table.map(row => `${row.map(csvCell).join(';')}\r\n`).join('')}`
}

function csvRecords(text: string, delimiter: string, firstOnly: boolean): string[][] {
  const records: string[][] = []
  let record: string[] = []
  let cell = ''
  let quoted = false
  let atStart = true
  let index = 0
  while (index < text.length) {
    const char = text[index]!
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"'
        index += 2
      } else if (char === '"') {
        quoted = false
        index += 1
      } else {
        cell += char
        index += 1
      }
      continue
    }
    if (char === '"' && atStart) {
      quoted = true
      atStart = false
      index += 1
      continue
    }
    if (char === delimiter) {
      record.push(cell)
      cell = ''
      atStart = true
      index += 1
      continue
    }
    if (char === '\n' || (char === '\r' && text[index + 1] === '\n')) {
      record.push(cell)
      records.push(record)
      if (firstOnly) {
        return records
      }
      record = []
      cell = ''
      atStart = true
      index += char === '\r' ? 2 : 1
      continue
    }
    cell += char
    atStart = false
    index += 1
  }
  if (record.length || cell || !atStart) {
    record.push(cell)
    records.push(record)
  }
  return records
}

export function parseCsv(text: string): FileCell[][] {
  const body = text.startsWith('\uFEFF') ? text.slice(1) : text
  const delimiter =
    CSV_DELIMITERS.find(candidate =>
      (csvRecords(body, candidate, true)[0] ?? []).some(cell => cell.trim().toLowerCase() === SKU_COLUMN.toLowerCase())
    ) ?? ';'
  return csvRecords(body, delimiter, false).map(record =>
    record.map(cell => (PROTECTED_FORMULA.test(cell) ? cell.slice(1) : cell))
  )
}

export type ImportColumnError = { code: 'missing_column' | 'unknown_column' | 'duplicate_column'; column: string }

export type ImportRowError = {
  row: number
  column: string | null
  code: string
  detail?: string | CardPriceProblem
}

export type ParsedSite = {
  price?: number
}

export type ParsedRow = {
  row: number
  blank: boolean
  sku: string
  common: {
    title?: string
    section?: string
    brand?: string
    aromaGroups?: string[]
    descriptionHtml?: string
    isTop?: boolean
  }
  sites: Record<string, ParsedSite>
  errors: ImportRowError[]
}

export type ParsedTable = { fileErrors: ImportColumnError[]; rows: ParsedRow[] }

// the public ParsedTable has no header, and planImport still has to order errors by the file's columns
const fileColumnOrder = new WeakMap<ParsedTable, string[]>()

type Read<T> = { value: T } | { error: string }

const WHOLE_NUMBER = /^-?\d+(?:[.,]0{1,2})?$/
const DECIMAL_NUMBER = /^-?\d+[.,]\d+$/

function isBlankCell(cell: FileCell | undefined): boolean {
  return cell === undefined || cell === null || (typeof cell === 'string' && cell.trim() === '')
}

function headerText(cell: FileCell | undefined): string {
  return cell === undefined || cell === null ? '' : String(cell).trim()
}

function unifyNewlines(text: string): string {
  return text.replace(/\r\n?/g, '\n')
}

function readText(cell: FileCell): Read<string> {
  if (typeof cell === 'boolean') {
    return { error: 'invalid_text' }
  }
  return { value: unifyNewlines(cell === null ? '' : String(cell)) }
}

function readPrice(cell: FileCell): Read<number> {
  let price: number
  if (typeof cell === 'number') {
    price = cell
  } else if (typeof cell === 'string') {
    const compact = cell.replace(/\s/g, '')
    if (WHOLE_NUMBER.test(compact)) {
      price = Number(compact.replace(/[.,]0+$/, ''))
    } else {
      return { error: DECIMAL_NUMBER.test(compact) ? 'not_whole' : 'invalid_number' }
    }
  } else {
    return { error: 'invalid_number' }
  }
  const problem = cardFieldProblem('price', price)
  return problem ? { error: problem } : { value: price }
}

function readFlag(cell: FileCell): Read<boolean> {
  if (typeof cell === 'boolean') {
    return { value: cell }
  }
  const word = typeof cell === 'string' ? cell.trim().toLowerCase() : ''
  if (word === 'да' || word === 'нет') {
    return { value: word === 'да' }
  }
  return { error: 'invalid_flag' }
}

function readGroups(cell: FileCell): Read<string[]> {
  const text = readText(cell)
  if ('error' in text) {
    return text
  }
  const seen = new Set<string>()
  const groups = text.value
    .split(';')
    .map(name => name.trim())
    .filter(name => {
      const key = name.toLowerCase()
      if (!name || seen.has(key)) {
        return false
      }
      seen.add(key)
      return true
    })
  return groups.some(name => cardFieldProblem('group', name)) ? { error: 'too_long' } : { value: groups }
}

function readRequiredText(cell: FileCell, field: 'title' | 'section' | 'brand'): Read<string> {
  const text = readText(cell)
  if ('error' in text) {
    return text
  }
  const value = text.value.trim()
  if (!value) {
    return { error: 'required' }
  }
  return field === 'title' && cardFieldProblem('title', value) ? { error: 'too_long' } : { value }
}

function readCommon(field: CommonField, cell: FileCell): Read<string | string[] | boolean> {
  const blank = isBlankCell(cell)
  switch (field) {
    case 'title':
    case 'section':
    case 'brand':
      return readRequiredText(cell, field)
    case 'aromaGroups':
      return blank ? { value: [] } : readGroups(cell)
    case 'descriptionHtml':
      return readText(cell)
    case 'isTop':
      return blank ? { error: 'required' } : readFlag(cell)
  }
}

function readSite(cell: FileCell): Read<number> {
  if (isBlankCell(cell)) {
    return { error: 'required' }
  }
  return readPrice(cell)
}

function volumeMatches(cell: FileCell, sku: string): boolean {
  const volume = volumeFromSku(sku)
  if (volume === null) {
    return false
  }
  if (typeof cell === 'number') {
    return cell === volume
  }
  return typeof cell === 'string' && /^\d+$/.test(cell.trim()) && Number(cell.trim()) === volume
}

function parseRow(cells: FileCell[], row: number, columns: (Column | null)[]): ParsedRow {
  const parsed: ParsedRow = { row, blank: false, sku: '', common: {}, sites: {}, errors: [] }
  if (cells.every(cell => isBlankCell(cell))) {
    return { ...parsed, blank: true }
  }
  const skuCell = cells[columns.findIndex(column => column?.kind === 'sku')] ?? null
  if (typeof skuCell === 'number' || typeof skuCell === 'boolean') {
    return { ...parsed, errors: [{ row, column: SKU_COLUMN, code: 'sku_not_text' }] }
  }
  const sku = (skuCell ?? '').trim()
  const skuProblem = cardFieldProblem('sku', sku)
  const common: Record<string, unknown> = {}
  const sites: Record<string, Record<string, unknown>> = {}
  for (const [index, column] of columns.entries()) {
    const cell = cells[index] ?? null
    if (!column) {
      continue
    }
    if (column.kind === 'sku') {
      if (skuProblem) {
        parsed.errors.push({ row, column: column.name, code: skuProblem })
      }
      continue
    }
    if (column.kind === 'volume') {
      if (!skuProblem && !isBlankCell(cell) && !volumeMatches(cell, sku)) {
        parsed.errors.push({ row, column: column.name, code: 'volume_mismatch' })
      }
      continue
    }
    const read = column.kind === 'common' ? readCommon(column.field, cell) : readSite(cell)
    if ('error' in read) {
      parsed.errors.push({ row, column: column.name, code: read.error })
    } else if (column.kind === 'common') {
      common[column.field] = read.value
    } else {
      sites[column.site] = { ...sites[column.site], [column.field]: read.value }
    }
  }
  return { ...parsed, sku, common: common as ParsedRow['common'], sites: sites as ParsedRow['sites'] }
}

function markDuplicates(rows: ParsedRow[]): void {
  const bySku = new Map<string, ParsedRow[]>()
  for (const row of rows) {
    if (row.blank || !row.sku || row.errors.some(error => error.column === SKU_COLUMN)) {
      continue
    }
    bySku.set(row.sku, [...(bySku.get(row.sku) ?? []), row])
  }
  for (const same of bySku.values()) {
    if (same.length < 2) {
      continue
    }
    for (const row of same) {
      const others = same.filter(other => other !== row).map(other => other.row)
      row.errors.push({ row: row.row, column: SKU_COLUMN, code: 'duplicate_sku', detail: others.join(', ') })
    }
  }
}

function byColumnOrder(order: string[]): (a: ImportRowError, b: ImportRowError) => number {
  const rank = (error: ImportRowError) => {
    const index = error.column === null ? -1 : order.indexOf(error.column)
    return index === -1 ? order.length + (error.column === null ? 1 : 0) : index
  }
  return (a, b) => a.row - b.row || rank(a) - rank(b)
}

export function parseProductTable(table: FileCell[][], sites: string[]): ParsedTable {
  const known = new Map(fileColumns(sites).map(column => [column.name.toLowerCase(), column]))
  const header = table[0] ?? []
  const data = table.slice(1)
  const width = data.reduce((widest, cells) => Math.max(widest, cells.length), header.length)
  const columns: (Column | null)[] = []
  const used = new Set<string>()
  const problems: ImportColumnError[] = []
  let emptyReported = false
  for (let index = 0; index < width; index += 1) {
    const name = headerText(header[index])
    const column = known.get(name.toLowerCase())
    columns.push(column && !used.has(column.name) ? column : null)
    if (!name) {
      if (!emptyReported && data.some(cells => !isBlankCell(cells[index]))) {
        emptyReported = true
        problems.push({ code: 'unknown_column', column: '' })
      }
    } else if (!column) {
      problems.push({ code: 'unknown_column', column: name })
    } else if (used.has(column.name)) {
      problems.push({ code: 'duplicate_column', column: name })
    } else {
      used.add(column.name)
    }
  }
  const missing = [SKU_COLUMN, VOLUME_COLUMN]
    .filter(name => !used.has(name))
    .map((column): ImportColumnError => ({ code: 'missing_column', column }))
  const fileErrors = [...missing, ...problems]
  if (fileErrors.length) {
    return { fileErrors, rows: [] }
  }
  const order = columns.flatMap(column => (column ? [column.name] : []))
  const rows = data.map((cells, offset) => parseRow(cells, offset + 2, columns))
  markDuplicates(rows)
  for (const row of rows) {
    row.errors.sort(byColumnOrder(order))
  }
  const parsed: ParsedTable = { fileErrors, rows }
  fileColumnOrder.set(parsed, order)
  return parsed
}

export type ImportCatalog = {
  sites: string[]
  sections: { slug: string; title: string }[]
  brands: string[]
  aromaGroups: string[]
  products: ExportProduct[]
  deletedSkus: string[]
  isOwner: boolean
  opencartHasSku?: (sku: string) => boolean | null
}

export type ImportChange = { scope?: string; field: string; before?: string; after?: string }

export type UpdatePlan = {
  row: number
  sku: string
  title: string
  changes: ImportChange[]
  journalChanges: ImportChange[]
  after: ExportProduct
}

export type CreatePlan = {
  row: number
  sku: string
  title: string
  replacesDeleted: boolean
  after: ExportProduct
}

export type ImportPlan = {
  errors: ImportRowError[]
  updates: UpdatePlan[]
  creates: CreatePlan[]
  unchanged: number
  blank: number
  absentFromFile: number
  newBrands: string[]
  newGroups: string[]
}

type Planning = {
  catalog: ImportCatalog
  products: Map<string, ExportProduct>
  sectionTitles: Map<string, string>
  brands: Map<string, string>
  groups: Map<string, string>
  groupRank: Map<string, number>
  deleted: Set<string>
  newBrands: Map<string, string>
  newGroups: Map<string, string>
  plan: ImportPlan
}

type Fail = (column: string, code: string) => void

const DESCRIPTION_FIELD = 'описание изменено'

function normalizeDescription(html: string): string {
  return cleanDescriptionHtml(unifyNewlines(html))
}

export function storedBefore(product: ExportProduct, sites: string[]): ExportProduct {
  return {
    ...product,
    descriptionHtml: normalizeDescription(product.descriptionHtml),
    sites: sites.map(slug => product.sites.find(item => item.site === slug)!),
  }
}

function newBefore(sku: string, sites: string[]): ExportProduct {
  return {
    sku,
    title: '',
    section: '',
    brand: '',
    aromaGroups: [],
    descriptionHtml: '',
    isTop: false,
    sites: sites.map(site => ({ site, price: 0 })),
  }
}

function cardValues(product: ExportProduct, sectionTitles: Map<string, string>): CardValues {
  return {
    sku: product.sku,
    title: product.title,
    sectionTitle: sectionTitles.get(product.section) ?? product.section,
    brand: product.brand,
    aromaGroups: product.aromaGroups,
    descriptionHtml: product.descriptionHtml,
    isTop: product.isTop,
    sites: product.sites,
  }
}

function hasColumn(row: ParsedRow, field: CommonField): boolean {
  return field in row.common || row.errors.some(error => error.column === commonColumnName(field))
}

function describedChanges(changes: CardChange[], before: ExportProduct, after: ExportProduct): ImportChange[] {
  return changes.map(change =>
    change.field === DESCRIPTION_FIELD
      ? { ...change, before: before.descriptionHtml, after: after.descriptionHtml }
      : change
  )
}

function remember(known: Map<string, string>, list: string[], title: string): void {
  const key = title.toLowerCase()
  if (!known.has(key)) {
    known.set(key, title)
    list.push(title)
  }
}

function planRow(row: ParsedRow, planning: Planning): void {
  const { plan, catalog } = planning
  // the section cell of a gel row is not read at all, the SKU names the section (GEL-4)
  const gelRow = gelCard(row.sku, '') !== null
  const errors = row.errors.filter(error => !gelRow || error.column !== commonColumnName('section'))
  const failed = new Set(errors.map(error => error.column))
  const fail: Fail = (column, code) => {
    if (!failed.has(column)) {
      failed.add(column)
      errors.push({ row: row.row, column, code })
    }
  }
  if (!row.sku || row.errors.some(error => error.column === SKU_COLUMN)) {
    plan.errors.push(...errors)
    return
  }
  const stored = planning.products.get(row.sku)
  const before = stored ? storedBefore(stored, catalog.sites) : newBefore(row.sku, catalog.sites)
  // a gel SKU decides the section and the shape of the title itself (GEL-4, GEL-5)
  const gel = gelCard(row.sku, row.common.title ?? before.title)
  if (!stored) {
    for (const field of CREATE_REQUIRED) {
      if (gel && field === 'section') {
        continue
      }
      if (!hasColumn(row, field)) {
        fail(commonColumnName(field), 'required')
      }
    }
    for (const slug of catalog.sites) {
      if (row.sites[slug]?.price === undefined) {
        fail(siteFieldColumnName(slug, 'price'), 'required')
      }
    }
  }
  const common = row.common
  let section = before.section
  if (gel) {
    if (planning.sectionTitles.has(gel.section)) {
      section = gel.section
    } else {
      fail(commonColumnName('section'), 'unknown_section')
    }
  } else if (common.section !== undefined) {
    if (planning.sectionTitles.has(common.section)) {
      section = common.section
    } else {
      fail(commonColumnName('section'), 'unknown_section')
    }
  }
  let brand = before.brand
  let newBrand: string | null = null
  if (common.brand !== undefined) {
    const key = common.brand.toLowerCase()
    const known = planning.brands.get(key)
    if (known !== undefined) {
      brand = known
    } else if (cardFieldProblem('brand', common.brand)) {
      fail(commonColumnName('brand'), 'too_long')
    } else {
      brand = planning.newBrands.get(key) ?? common.brand
      newBrand = brand
    }
  }
  let aromaGroups = before.aromaGroups
  const newGroups: string[] = []
  if (common.aromaGroups !== undefined) {
    const titles: string[] = []
    for (const name of common.aromaGroups) {
      const key = name.toLowerCase()
      const known = planning.groups.get(key)
      if (known !== undefined) {
        titles.push(known)
      } else if (catalog.isOwner) {
        const title = planning.newGroups.get(key) ?? name
        titles.push(title)
        newGroups.push(title)
      } else {
        fail(commonColumnName('aromaGroups'), 'unknown_group')
      }
    }
    const rank = (title: string) => planning.groupRank.get(title.toLowerCase()) ?? Number.MAX_SAFE_INTEGER
    aromaGroups = titles.sort((a, b) => rank(a) - rank(b))
  }
  const after: ExportProduct = {
    ...before,
    descriptionHtml:
      common.descriptionHtml === undefined ? before.descriptionHtml : normalizeDescription(common.descriptionHtml),
    isTop: common.isTop ?? before.isTop,
    title: gel ? gel.title : (common.title ?? before.title),
    section,
    brand,
    aromaGroups,
    sites: before.sites.map(site => ({ ...site, ...row.sites[site.site] })),
  }
  const hadErrors = errors.length > 0
  // gels are on test without OpenCart (28.11), a new gel SKU is not looked up there
  const notInOpencart = !stored && !gel && catalog.opencartHasSku?.(row.sku) === false
  if (notInOpencart) {
    fail(SKU_COLUMN, 'not_in_opencart')
  }
  if (hadErrors) {
    plan.errors.push(...errors)
    return
  }
  const journalChanges = stored
    ? cardChanges(cardValues(before, planning.sectionTitles), cardValues(after, planning.sectionTitles))
    : []
  if (stored && !journalChanges.length) {
    plan.unchanged += 1
    return
  }
  const problems = cardPriceProblems(after)
  if (problems.length || notInOpencart) {
    plan.errors.push(
      ...errors,
      ...problems.map((detail): ImportRowError => ({ row: row.row, column: null, code: 'price_problem', detail }))
    )
    return
  }
  if (newBrand !== null) {
    remember(planning.newBrands, plan.newBrands, newBrand)
  }
  for (const title of newGroups) {
    remember(planning.newGroups, plan.newGroups, title)
  }
  if (stored) {
    plan.updates.push({
      row: row.row,
      sku: row.sku,
      title: after.title,
      changes: describedChanges(journalChanges, before, after),
      journalChanges,
      after,
    })
  } else {
    plan.creates.push({
      row: row.row,
      sku: row.sku,
      title: after.title,
      replacesDeleted: planning.deleted.has(row.sku),
      after,
    })
  }
}

function byLowerTitle(titles: string[]): Map<string, string> {
  return new Map(titles.map(title => [title.toLowerCase(), title]))
}

export function planImport(parsed: ParsedTable, catalog: ImportCatalog): ImportPlan {
  const plan: ImportPlan = {
    errors: [],
    updates: [],
    creates: [],
    unchanged: 0,
    blank: 0,
    absentFromFile: 0,
    newBrands: [],
    newGroups: [],
  }
  if (parsed.fileErrors.length) {
    return plan
  }
  const planning: Planning = {
    catalog,
    products: new Map(catalog.products.map(product => [product.sku, product])),
    sectionTitles: new Map(catalog.sections.map(section => [section.slug, section.title])),
    brands: byLowerTitle(catalog.brands),
    groups: byLowerTitle(catalog.aromaGroups),
    groupRank: new Map(catalog.aromaGroups.map((title, index) => [title.toLowerCase(), index])),
    deleted: new Set(catalog.deletedSkus),
    newBrands: new Map(),
    newGroups: new Map(),
    plan,
  }
  const seen = new Set<string>()
  for (const row of parsed.rows) {
    if (row.blank) {
      plan.blank += 1
      continue
    }
    if (row.sku) {
      seen.add(row.sku)
    }
    planRow(row, planning)
  }
  plan.absentFromFile = catalog.products.filter(product => !seen.has(product.sku)).length
  const header = fileHeader(catalog.sites)
  const inFile = fileColumnOrder.get(parsed) ?? header
  plan.errors.sort(byColumnOrder([...inFile, ...header.filter(name => !inFile.includes(name))]))
  return plan
}
