import { randomBytes } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const drizzleDir = join(import.meta.dirname, '..', 'drizzle')
const suffix = randomBytes(4).toString('hex')
const dbName = `limans_mp_${suffix}`
const prefix = `mp${suffix}`

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  throw new Error('DATABASE_URL is missing')
}

type SiteRow = { id: number; slug: string; title: string }
type SiteProductRow = { site_id: number; product_id: number; is_published: boolean; price: number }

let admin: pg.Client
let client: pg.Client
let siteS0 = 0
let siteA = 0
let siteM: number[] = []
let productIds: Record<'P1' | 'P2' | 'P3', number> = { P1: 0, P2: 0, P3: 0 }
type Prices = Record<'P1' | 'P2' | 'P3', [boolean, number]>
const allMRows: Prices[] = [
  { P1: [true, 121], P2: [true, 12], P3: [false, 313] },
  { P1: [false, 131], P2: [true, 232], P3: [true, 323] },
  { P1: [true, 141], P2: [true, 242], P3: [true, 343] },
  { P1: [false, 151], P2: [true, 252], P3: [false, 353] },
]
const mRows = allMRows

let sitesBefore: SiteRow[] = []
let sitesAfter: SiteRow[] = []
let siteProductsBefore: SiteProductRow[] = []

function findMigrationFile(): string {
  const matches = readdirSync(drizzleDir).filter(name => name.endsWith('.sql') && name.startsWith('0036_'))
  if (matches.length !== 1) {
    throw new Error(`Expected exactly one 0036_*.sql, found ${matches.length}`)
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

async function insertProduct(sku: string, isActive: boolean, sectionId: number, brandId: number): Promise<number> {
  return scalarId(
    `insert into products (sku, section_id, title, brand_id, description_html, is_active)
     values ($1, $2, $3, $4, '', $5) returning id`,
    [`${prefix}-${sku}`, sectionId, `MP ${sku}`, brandId, isActive]
  )
}

async function insertSiteProduct(siteId: number, productId: number, isPublished: boolean, price: number) {
  await client.query('insert into site_products (site_id, product_id, is_published, price) values ($1, $2, $3, $4)', [
    siteId,
    productId,
    isPublished,
    price,
  ])
}

async function readSites(): Promise<SiteRow[]> {
  const { rows } = await client.query<SiteRow>('select id, slug, title from sites order by id')
  return rows
}

async function readSiteProducts(): Promise<SiteProductRow[]> {
  const { rows } = await client.query<SiteProductRow>(
    'select site_id, product_id, is_published, price from site_products order by site_id, product_id'
  )
  return rows
}

function newSiteId(): number {
  const known = new Set(sitesBefore.map(s => s.id))
  const added = sitesAfter.filter(s => !known.has(s.id))
  return added[0]!.id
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

  const { rows: existing } = await client.query<{ id: number }>('select id from sites')
  if (existing.length !== 5) {
    throw new Error(`Expected exactly 5 sites before the fixture, found ${existing.length}`)
  }
  const ordered = existing.map(r => r.id).sort((a, b) => a - b)
  siteS0 = ordered[0]!
  siteM = ordered.slice(1)
  siteA = await scalarId(
    'insert into sites (id, slug, title) overriding system value values (0, $1, $2) returning id',
    [`${prefix}a`, 'MP A']
  )

  const sectionId = await scalarId('insert into sections (slug, title) values ($1, $2) returning id', [
    `${prefix}-section`,
    'MP section',
  ])
  const brandId = await scalarId('insert into brands (title) values ($1) returning id', [`${prefix} brand`])
  productIds = {
    P1: await insertProduct('p1', true, sectionId, brandId),
    P2: await insertProduct('p2', true, sectionId, brandId),
    P3: await insertProduct('p3', false, sectionId, brandId),
  }

  await insertSiteProduct(siteA, productIds.P1, true, 111)
  await insertSiteProduct(siteA, productIds.P2, true, 22)
  await insertSiteProduct(siteA, productIds.P3, false, 333)
  await insertSiteProduct(siteS0, productIds.P1, true, 101)
  await insertSiteProduct(siteS0, productIds.P2, false, 202)
  await insertSiteProduct(siteS0, productIds.P3, true, 303)
  for (const [index, id] of siteM.entries()) {
    const row = mRows[index]!
    await insertSiteProduct(id, productIds.P1, row.P1[0], row.P1[1])
    await insertSiteProduct(id, productIds.P2, row.P2[0], row.P2[1])
    await insertSiteProduct(id, productIds.P3, row.P3[0], row.P3[1])
  }

  sitesBefore = await readSites()
  siteProductsBefore = await readSiteProducts()

  await runFile(migration)
  sitesAfter = await readSites()
})

afterAll(async () => {
  await client?.end()
  if (admin) {
    await admin.query(`drop database if exists "${dbName}" with (force)`)
    await admin.end()
  }
})

describe('MP-1 sites', () => {
  test('MP-1 exactly one site is added and the earlier sites are the same', () => {
    expect(sitesAfter).toHaveLength(sitesBefore.length + 1)
    expect(sitesAfter.filter(s => sitesBefore.some(b => b.id === s.id))).toEqual(sitesBefore)
  })
})

describe('MP-7 rows of the new site', () => {
  test.each([
    { name: 'P1 shown at the source', product: 'P1' as const, published: true, price: 101 },
    { name: 'P2 hidden at the source', product: 'P2' as const, published: false, price: 202 },
    { name: 'P3 removed product', product: 'P3' as const, published: true, price: 303 },
  ])('MP-7 $name has one row with the source visibility and price', async ({ product, published, price }) => {
    const { rows } = await client.query<SiteProductRow>(
      'select site_id, product_id, is_published, price from site_products where site_id = $1 and product_id = $2',
      [newSiteId(), productIds[product]]
    )

    expect(rows).toEqual([{ site_id: newSiteId(), product_id: productIds[product], is_published: published, price }])
  })
})

describe('MP-3 rows of the earlier sites', () => {
  test('MP-3 site_products rows of S0, A and the earlier new sites are the same as before', async () => {
    const after = await readSiteProducts()

    expect(after.filter(r => r.site_id === siteS0 || r.site_id === siteA || siteM.includes(r.site_id))).toEqual(
      siteProductsBefore
    )
  })
})
