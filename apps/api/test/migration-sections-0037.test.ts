import { randomBytes } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const drizzleDir = join(import.meta.dirname, '..', 'drizzle')
const suffix = randomBytes(4).toString('hex')
const dbName = `limans_mn_${suffix}`
const prefix = `mn${suffix}`

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  throw new Error('DATABASE_URL is missing')
}

type SiteProductRow = { site_id: number; product_id: number; price: number }
type SectionRow = { id: number; slug: string; title: string }
type ProductRow = Record<string, unknown>

let admin: pg.Client
let client: pg.Client
let siteIds: number[] = []
let productIds: Record<'P1' | 'P2', number> = { P1: 0, P2: 0 }

let flagColumnBefore: { column_name: string }[] = []
let siteProductsBefore: SiteProductRow[] = []
let siteProductsAfter: SiteProductRow[] = []
let flagColumnAfter: { column_name: string }[] = []
let sectionsBefore: SectionRow[] = []
let sectionsAfter: SectionRow[] = []
let productsBefore: ProductRow[] = []
let productsAfter: ProductRow[] = []

function findMigrationFile(): string {
  const matches = readdirSync(drizzleDir).filter(name => name.endsWith('.sql') && name.startsWith('0037_'))
  if (matches.length !== 1) {
    throw new Error(`Expected exactly one 0037_*.sql, found ${matches.length}`)
  }
  return matches[0]!
}

async function runFile(name: string) {
  const text = readFileSync(join(drizzleDir, name), 'utf8')
  for (const chunk of text.split('--> statement-breakpoint')) {
    if (chunk.trim() !== '') {
      await client.query(chunk)
    }
  }
}

async function scalarId(sql: string, params: unknown[]): Promise<number> {
  const { rows } = await client.query<{ id: number }>(sql, params)
  return rows[0]!.id
}

async function readFlagColumn() {
  const { rows } = await client.query<{ column_name: string }>(
    `select column_name from information_schema.columns
     where table_name = 'site_products' and column_name = 'is_published'`
  )
  return rows
}

async function readSiteProducts(): Promise<SiteProductRow[]> {
  const { rows } = await client.query<SiteProductRow>(
    'select site_id, product_id, price from site_products order by site_id, product_id'
  )
  return rows
}

async function readSections(): Promise<SectionRow[]> {
  const { rows } = await client.query<SectionRow>('select id, slug, title from sections order by id')
  return rows
}

async function readProducts(): Promise<ProductRow[]> {
  const { rows } = await client.query<ProductRow>('select * from products order by id')
  return rows
}

beforeAll(async () => {
  const url = new URL(databaseUrl)
  admin = new pg.Client({ connectionString: new URL('/postgres', url).href })
  await admin.connect()
  await admin.query(`create database "${dbName}" template template0`)

  client = new pg.Client({ connectionString: new URL(`/${dbName}`, url).href })
  await client.connect()

  const migration = findMigrationFile()
  const earlier = readdirSync(drizzleDir)
    .filter(name => name.endsWith('.sql') && name < migration)
    .sort()
  for (const name of earlier) {
    await runFile(name)
  }

  const { rows: existing } = await client.query<{ id: number }>('select id from sites order by id')
  siteIds = existing.map(r => r.id)

  const sectionId = await scalarId('insert into sections (slug, title) values ($1, $2) returning id', [
    `${prefix}-section`,
    'MN section',
  ])
  const brandId = await scalarId('insert into brands (title) values ($1) returning id', [`${prefix} brand`])
  async function insertProduct(sku: string, isTop: boolean, isActive: boolean) {
    return scalarId(
      `insert into products (sku, section_id, title, brand_id, description_html, is_top, is_active)
       values ($1, $2, $3, $4, $5, $6, $7) returning id`,
      [`${prefix}-${sku}`, sectionId, `MN ${sku}`, brandId, `<p>${sku}</p>`, isTop, isActive]
    )
  }
  productIds = { P1: await insertProduct('p1', true, true), P2: await insertProduct('p2', false, false) }

  for (const [index, siteId] of siteIds.entries()) {
    await client.query('insert into site_products (site_id, product_id, is_published, price) values ($1, $2, $3, $4)', [
      siteId,
      productIds.P1,
      true,
      101 + index,
    ])
    await client.query('insert into site_products (site_id, product_id, is_published, price) values ($1, $2, $3, $4)', [
      siteId,
      productIds.P2,
      false,
      201 + index,
    ])
  }

  flagColumnBefore = await readFlagColumn()
  siteProductsBefore = await readSiteProducts()
  sectionsBefore = await readSections()
  productsBefore = await readProducts()

  await runFile(migration)

  flagColumnAfter = await readFlagColumn()
  siteProductsAfter = await readSiteProducts()
  sectionsAfter = await readSections()
  productsAfter = await readProducts()
})

afterAll(async () => {
  await client?.end()
  if (admin) {
    await admin.query(`drop database if exists "${dbName}" with (force)`)
    await admin.end()
  }
})

describe('MN-1 site_products', () => {
  test('MN-1 the is_published column is gone', () => {
    expect(flagColumnBefore).toEqual([{ column_name: 'is_published' }])
    expect(flagColumnAfter).toEqual([])
  })

  test('MN-1 every row keeps its site, product and price, hidden rows included, none added', () => {
    expect(siteProductsBefore.length).toBeGreaterThanOrEqual(siteIds.length * 2)
    expect(siteProductsAfter).toEqual(siteProductsBefore)
  })
})

describe('MN-2 sections', () => {
  test('MN-2 exactly two sections are added, oils35 and sets, with their titles', () => {
    const known = new Set(sectionsBefore.map(section => section.id))
    const added = sectionsAfter.filter(section => !known.has(section.id))

    expect(sectionsAfter).toHaveLength(sectionsBefore.length + 2)
    expect(added.map(({ slug, title }) => ({ slug, title })).sort((a, b) => a.slug.localeCompare(b.slug))).toEqual([
      { slug: 'oils35', title: 'Парфуми 35 мл' },
      { slug: 'sets', title: 'Парфумовані набори' },
    ])
  })

  test('MN-2 the earlier sections keep their id, slug and title', () => {
    const known = new Set(sectionsBefore.map(section => section.id))

    expect(sectionsAfter.filter(section => known.has(section.id))).toEqual(sectionsBefore)
  })
})

describe('MN-3 products', () => {
  test('MN-3 the products are the same in every column', () => {
    expect(productsBefore.length).toBeGreaterThanOrEqual(2)
    expect(productsAfter).toEqual(productsBefore)
  })
})
