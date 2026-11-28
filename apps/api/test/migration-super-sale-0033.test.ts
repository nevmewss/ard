import { randomBytes } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'

const drizzleDir = join(import.meta.dirname, '..', 'drizzle')
const suffix = randomBytes(4).toString('hex')
const dbName = `limans_mp_${suffix}`
const prefix = `mp${suffix}`

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  throw new Error('DATABASE_URL is missing')
}

type SettingRow = { id: number; key: string; site_id: number | null; value: unknown }
type ColumnRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null }

let admin: pg.Client
let client: pg.Client
let siteS0 = 0
let siteM3 = 0
let productP1 = 0
let productP2 = 0
let lineL0 = 0
let settingsBefore: SettingRow[] = []

function findMigrationFile(): string {
  const matches = readdirSync(drizzleDir).filter(name => name.endsWith('.sql') && name.startsWith('0033_'))
  if (matches.length !== 1) {
    throw new Error(`Expected exactly one 0033_*.sql, found ${matches.length}`)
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

async function readSettings(): Promise<SettingRow[]> {
  const { rows } = await client.query<SettingRow>('select id, key, site_id, value from site_settings order by id')
  return rows
}

async function columnsOf(table: string): Promise<ColumnRow[]> {
  const { rows } = await client.query<ColumnRow>(
    `select column_name, data_type, is_nullable, column_default
     from information_schema.columns where table_schema = 'public' and table_name = $1 order by column_name`,
    [table]
  )
  return rows
}

function insertListRow(siteId: number, productId: number, salePrice: number) {
  return client.query('insert into super_sale_products (site_id, product_id, sale_price) values ($1, $2, $3)', [
    siteId,
    productId,
    salePrice,
  ])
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
  if (existing.length !== 4) {
    throw new Error(`Expected exactly 4 sites before the fixture, found ${existing.length}`)
  }
  siteS0 = existing[0]!.id
  siteM3 = existing[3]!.id
  await scalarId('insert into sites (id, slug, title) overriding system value values (0, $1, $2) returning id', [
    `${prefix}a`,
    'MP A',
  ])

  const sectionId = await scalarId('insert into sections (slug, title) values ($1, $2) returning id', [
    `${prefix}-section`,
    'MP section',
  ])
  const brandId = await scalarId('insert into brands (title) values ($1) returning id', [`${prefix} brand`])
  productP1 = await scalarId(
    `insert into products (sku, section_id, title, brand_id, description_html)
     values ('470', $1, 'MP P1', $2, '') returning id`,
    [sectionId, brandId]
  )
  productP2 = await scalarId(
    `insert into products (sku, section_id, title, brand_id, description_html)
     values ($1, $2, 'MP P2', $3, '') returning id`,
    [`${prefix}-p2`, sectionId, brandId]
  )
  const orderId = await scalarId(
    `insert into orders (site_id, attempt_id, name, surname, phone, area, city, warehouse, comment,
       premium_set, fop, bottle, spray, packing, fop_discount, total, attribution, gateway_body, page_url)
     values ($1, gen_random_uuid(), 'Олена', 'Коваль', '0635818420', 'Київська', 'Київ', 'Відділення 1', '',
       false, false, 11, 11, 23, 0, 218, '{}'::jsonb, '{}'::jsonb, 'https://example.test/page') returning id`,
    [siteM3]
  )
  lineL0 = await scalarId(
    `insert into order_lines (order_id, kind, sku, title, price, quantity)
     values ($1, 'product', '470', 'MP P1', 173, 1) returning id`,
    [orderId]
  )

  settingsBefore = await readSettings()
  await runFile(migration)
})

afterEach(async () => {
  await client.query('rollback')
})

afterAll(async () => {
  await client?.end()
  if (admin) {
    await admin.query(`drop database if exists "${dbName}" with (force)`)
    await admin.end()
  }
})

describe('MP-4 super_sale_products', () => {
  test('MP-4 the table has the four columns and sale_price is a NOT NULL integer', async () => {
    const columns = await columnsOf('super_sale_products')

    expect(columns.map(c => c.column_name)).toEqual(['id', 'product_id', 'sale_price', 'site_id'])
    expect(columns.find(c => c.column_name === 'sale_price')).toMatchObject({
      data_type: 'integer',
      is_nullable: 'NO',
    })
  })

  test('MP-4 the migration leaves the list empty', async () => {
    const { rows } = await client.query<{ count: string }>('select count(*) from super_sale_products')

    expect(rows[0]!.count).toBe('0')
  })

  test('MP-4 a second row of the same site and product violates uniqueness', async () => {
    await client.query('begin')
    await insertListRow(siteM3, productP1, 113)
    await client.query('savepoint duplicate')

    await expect(insertListRow(siteM3, productP1, 118)).rejects.toMatchObject({ code: '23505' })
  })

  test('MP-4 the same product at another site and another product at the same site are plain inserts', async () => {
    await client.query('begin')
    await insertListRow(siteM3, productP1, 113)

    await insertListRow(siteS0, productP1, 113)
    await insertListRow(siteM3, productP2, 113)

    const { rows } = await client.query<{ count: string }>('select count(*) from super_sale_products')
    expect(rows[0]!.count).toBe('3')
  })
})

describe('MP-5 sale.timerMinutes of the lux site', () => {
  test('MP-5 exactly one row of the key exists, at the site M3, a JSON number 5', async () => {
    const { rows } = await client.query<{ site_id: number; kind: string; text: string }>(
      `select site_id, jsonb_typeof(value) as kind, value::text as text
       from site_settings where key = 'sale.timerMinutes'`
    )

    expect(rows).toEqual([{ site_id: siteM3, kind: 'number', text: '5' }])
  })

  test('MP-5 the table has one row more than before and every earlier row is unchanged', async () => {
    const after = await readSettings()

    expect(after).toHaveLength(settingsBefore.length + 1)
    expect(after.filter(row => settingsBefore.some(before => before.id === row.id))).toEqual(settingsBefore)
  })
})

describe('MP-6 order_lines.sale', () => {
  test('MP-6 the column is a boolean NOT NULL with the default false', async () => {
    const columns = await columnsOf('order_lines')

    expect(columns.find(c => c.column_name === 'sale')).toEqual({
      column_name: 'sale',
      data_type: 'boolean',
      is_nullable: 'NO',
      column_default: 'false',
    })
  })

  test('MP-6 a line inserted before the file reads sale false', async () => {
    const { rows } = await client.query<{ sale: boolean }>('select sale from order_lines where id = $1', [lineL0])

    expect(rows).toEqual([{ sale: false }])
  })
})
