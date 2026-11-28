import { randomBytes } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const drizzleDir = join(import.meta.dirname, '..', 'drizzle')
const suffix = randomBytes(4).toString('hex')
const dbName = `limans_mg_${suffix}`
const prefix = `mg${suffix}`

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  throw new Error('DATABASE_URL is missing')
}

type SiteRow = { isPublished: boolean; price: number | null; oldPrice: number | null }
type Fixture = {
  label: string
  price: number
  oldPrice: number | null
  isTop: boolean
  isActive: boolean
  isPublished: boolean
  title: string
  description: string
  a: SiteRow
  b: SiteRow | null
}

const row = (isPublished: boolean, price: number | null, oldPrice: number | null): SiteRow => ({
  isPublished,
  price,
  oldPrice,
})

const fixtures: readonly Fixture[] = Object.freeze([
  {
    label: 'P1',
    price: 100,
    oldPrice: 150,
    isTop: true,
    isActive: true,
    isPublished: true,
    title: 'T1',
    description: '<p>D1</p>',
    a: row(true, null, null),
    b: row(true, null, null),
  },
  {
    label: 'P2',
    price: 100,
    oldPrice: null,
    isTop: false,
    isActive: true,
    isPublished: true,
    title: 'T2',
    description: '<p>D2<br /></p>',
    a: row(true, 120, null),
    b: row(true, null, null),
  },
  {
    label: 'P3',
    price: 100,
    oldPrice: null,
    isTop: false,
    isActive: true,
    isPublished: true,
    title: 'T3',
    description: 'D3',
    a: row(true, null, null),
    b: row(true, null, null),
  },
  {
    label: 'P4',
    price: 200,
    oldPrice: 300,
    isTop: false,
    isActive: true,
    isPublished: true,
    title: 'T4',
    description: '<p>D4</p>',
    a: row(true, 220, 400),
    b: row(true, null, null),
  },
  {
    label: 'P5',
    price: 80,
    oldPrice: null,
    isTop: false,
    isActive: true,
    isPublished: true,
    title: 'T5',
    description: '<p>D5</p>',
    a: row(false, 70, null),
    b: row(true, null, null),
  },
  {
    label: 'P6',
    price: 50,
    oldPrice: null,
    isTop: false,
    isActive: true,
    isPublished: true,
    title: 'T6',
    description: '<p>D6</p>',
    a: row(false, null, null),
    b: row(true, null, null),
  },
  {
    label: 'P7',
    price: 60,
    oldPrice: null,
    isTop: false,
    isActive: true,
    isPublished: false,
    title: 'T7',
    description: '<p>D7</p>',
    a: row(true, null, null),
    b: row(true, null, null),
  },
  {
    label: 'P8',
    price: 40,
    oldPrice: null,
    isTop: false,
    isActive: false,
    isPublished: true,
    title: 'T8',
    description: '<p>D8</p>',
    a: row(true, null, null),
    b: row(true, null, null),
  },
  {
    label: 'P9',
    price: 30,
    oldPrice: null,
    isTop: false,
    isActive: true,
    isPublished: true,
    title: 'T9',
    description: '<p>D9</p>',
    a: row(true, 35, null),
    b: null,
  },
])

const skuOf = (label: string) => `${prefix}${label}`
const labels = fixtures.map(f => f.label)

let admin: pg.Client
let client: pg.Client
let siteA = 0
let siteB = 0
const ids = new Map<string, number>()

function findMigrationFile(): string {
  const files = readdirSync(drizzleDir)
    .filter(name => name.endsWith('.sql'))
    .sort()
  const matches = files.filter(name => name.endsWith('_product_values.sql'))
  if (matches.length !== 1) {
    throw new Error(`Expected exactly one *_product_values.sql, found ${matches.length}`)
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

async function loadFixture() {
  const sectionId = await scalarId('insert into sections (slug, title) values ($1, $2) returning id', [
    `${prefix}-sec`,
    'MG section',
  ])
  const brandId = await scalarId('insert into brands (title) values ($1) returning id', [`MG brand ${suffix}`])
  siteA = await scalarId('insert into sites (slug, title) values ($1, $2) returning id', [`${prefix}a`, 'MG A'])
  siteB = await scalarId('insert into sites (slug, title) values ($1, $2) returning id', [`${prefix}b`, 'MG B'])

  for (const f of fixtures) {
    const productId = await scalarId(
      `insert into products (sku, section_id, title, brand_id, description_html, price, old_price, is_top, is_published, is_active)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id`,
      [
        skuOf(f.label),
        sectionId,
        f.title,
        brandId,
        f.description,
        f.price,
        f.oldPrice,
        f.isTop,
        f.isPublished,
        f.isActive,
      ]
    )
    ids.set(f.label, productId)
    for (const [siteId, r] of [
      [siteA, f.a],
      [siteB, f.b],
    ] as const) {
      if (r) {
        await client.query(
          'insert into site_products (site_id, product_id, is_published, price, old_price) values ($1, $2, $3, $4, $5)',
          [siteId, productId, r.isPublished, r.price, r.oldPrice]
        )
      }
    }
  }

  const hits: [number | null, string, number][] = [
    [null, 'P1', 5],
    [null, 'P2', 9],
    [siteA, 'P2', 1],
    [siteA, 'P3', 2],
    [siteB, 'P1', 3],
  ]
  for (const [siteId, label, position] of hits) {
    await client.query('insert into hit_positions (site_id, product_id, position) values ($1, $2, $3)', [
      siteId,
      ids.get(label),
      position,
    ])
  }
}

async function createN1(): Promise<number> {
  const sectionId = await scalarId('select id from sections where slug = $1', [`${prefix}-sec`])
  const brandId = await scalarId('select id from brands where title = $1', [`MG brand ${suffix}`])
  return scalarId(
    `insert into products (sku, section_id, title, brand_id, description_html)
     values ($1, $2, 'N1', $3, '') returning id`,
    [`${prefix}N1-${randomBytes(3).toString('hex')}`, sectionId, brandId]
  )
}

async function columnsOf(table: string): Promise<string[]> {
  const { rows } = await client.query<{ column_name: string }>(
    `select column_name from information_schema.columns where table_schema = 'public' and table_name = $1 order by column_name`,
    [table]
  )
  return rows.map(r => r.column_name)
}

async function siteRows(label: string) {
  const { rows } = await client.query<{ slug: string; is_published: boolean; price: number }>(
    `select s.slug, sp.is_published, sp.price from site_products sp
     join sites s on s.id = sp.site_id
     join products p on p.id = sp.product_id
     where p.sku = $1 and s.slug in ($2, $3)`,
    [skuOf(label), `${prefix}a`, `${prefix}b`]
  )
  const bySlug = new Map(rows.map(r => [r.slug, r]))
  return { a: bySlug.get(`${prefix}a`), b: bySlug.get(`${prefix}b`), count: rows.length }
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
  await loadFixture()
  await runFile(migration)
})

afterAll(async () => {
  await client?.end()
  if (admin) {
    await admin.query(`drop database if exists "${dbName}" with (force)`)
    await admin.end()
  }
})

describe('migration product values', () => {
  test.each([
    { sku: 'P4', a: 220, b: 200 },
    { sku: 'P5', a: 70, b: 80 },
    { sku: 'P6', a: 50, b: 50 },
    { sku: 'P7', a: 60, b: 60 },
    { sku: 'P8', a: 40, b: 40 },
  ])('MG-1 $sku keeps the price each site traded at before', async ({ sku, a, b }) => {
    const rows = await siteRows(sku)
    expect({ a: rows.a?.price, b: rows.b?.price }).toEqual({ a, b })
  })

  test('MG-2 P9 gets a hidden row on B with the common price and keeps its own row on A', async () => {
    const rows = await siteRows('P9')
    expect(rows.a).toMatchObject({ is_published: true, price: 35 })
    expect(rows.b).toMatchObject({ is_published: false, price: 30 })
  })

  test.each(labels)('MG-2 %s has exactly one row per site', async label => {
    const rows = await siteRows(label)
    expect(rows.count).toBe(2)
  })

  test('MG-3 inserting a site row without a price fails with not_null_violation, with a price passes', async () => {
    const productId = await createN1()
    await expect(
      client.query('insert into site_products (site_id, product_id, is_published) values ($1, $2, true)', [
        siteA,
        productId,
      ])
    ).rejects.toMatchObject({ code: '23502' })
    await client.query(
      'insert into site_products (site_id, product_id, is_published, price) values ($1, $2, true, 10)',
      [siteA, productId]
    )
    const { rows } = await client.query('select price from site_products where product_id = $1', [productId])
    expect(rows).toEqual([{ price: 10 }])
  })

  test.each([
    {
      table: 'products',
      columns: ['brand_id', 'description_html', 'id', 'is_active', 'is_top', 'section_id', 'sku', 'title'],
    },
    { table: 'site_products', columns: ['is_published', 'price', 'product_id', 'site_id'] },
    { table: 'hit_positions', columns: ['id', 'position', 'product_id'] },
  ])('MG-4 $table has exactly the columns after the migration', async ({ table, columns }) => {
    expect(await columnsOf(table)).toEqual(columns)
  })

  test('MG-5 only the common hit rows are left and P3 gets none', async () => {
    const { rows } = await client.query<{ sku: string; position: number }>(
      `select p.sku, h.position from hit_positions h join products p on p.id = h.product_id
       where p.sku like $1 and p.sku not like $2 order by h.position`,
      [`${prefix}P%`, `${prefix}N1%`]
    )
    expect(rows.map(r => ({ sku: r.sku, position: r.position }))).toEqual([
      { sku: skuOf('P1'), position: 5 },
      { sku: skuOf('P2'), position: 9 },
    ])
  })

  test('MG-6 a second hit row of the same product fails with unique_violation', async () => {
    const productId = await createN1()
    await client.query('insert into hit_positions (product_id, position) values ($1, 98)', [productId])
    await expect(
      client.query('insert into hit_positions (product_id, position) values ($1, 99)', [productId])
    ).rejects.toMatchObject({ code: '23505' })
  })

  test.each([
    { label: 'P1', title: 'T1', description: '<p>D1</p>', isTop: true, isActive: true },
    { label: 'P2', title: 'T2', description: '<p>D2<br /></p>', isTop: false, isActive: true },
    { label: 'P7', title: 'T7', description: '<p>D7</p>', isTop: false, isActive: true },
    { label: 'P8', title: 'T8', description: '<p>D8</p>', isTop: false, isActive: false },
  ])(
    'MG-7 $label keeps title, description, top and active flag',
    async ({ label, title, description, isTop, isActive }) => {
      const { rows } = await client.query(
        'select title, description_html, is_top, is_active from products where sku = $1',
        [skuOf(label)]
      )
      expect(rows).toEqual([{ title, description_html: description, is_top: isTop, is_active: isActive }])
    }
  )

  test.each([
    { label: 'P7', a: false, b: false },
    { label: 'P5', a: false, b: true },
  ])('MG-8 $label gets A $a and B $b after the common flag is folded in', async ({ label, a, b }) => {
    const rows = await siteRows(label)
    expect({ a: rows.a?.is_published, b: rows.b?.is_published }).toEqual({ a, b })
  })
})
