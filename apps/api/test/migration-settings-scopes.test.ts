import { randomBytes } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'

const drizzleDir = join(import.meta.dirname, '..', 'drizzle')
const suffix = randomBytes(4).toString('hex')
const dbName = `limans_ms_${suffix}`
const prefix = `ms${suffix}`

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  throw new Error('DATABASE_URL is missing')
}

const SITE_KEYS = Object.freeze([
  'home.visitors',
  'home.checkouts',
  'card.leftTop',
  'card.leftRegular',
  'card.orderedTop',
  'card.orderedRegular',
  'contacts.addresses',
  'cart.setPrice',
  'description.oils',
  'description.longevity',
])
const EYES_KEYS = Object.freeze(['card.watchingTop', 'card.watchingRegular'])
const COMMON_KEYS = Object.freeze([
  'contacts.phone1',
  'contacts.phone2',
  'contacts.viber',
  'cart.bottleFee',
  'cart.sprayFee',
  'cart.packingFee',
  'cart.fopDiscount',
  'cart.setTitle',
  'cart.setText',
])
const BOTH_KEYS = Object.freeze(['contacts.hours', 'cart.fopName', 'cart.fopIban', 'cart.fopTaxId', 'cart.fopCard'])

type Row = { site_id: number | null; key: string; value: unknown }

let admin: pg.Client
let client: pg.Client
let siteS0 = 0
let siteA = 0
let siteB = 0
let siteZ = 0
let before: Row[] = []

function findMigrationFile(): string {
  const files = readdirSync(drizzleDir)
    .filter(name => name.endsWith('.sql'))
    .sort()
  const matches = files.filter(name => name.endsWith('_settings_scopes.sql'))
  if (matches.length !== 1) {
    throw new Error(`Expected exactly one *_settings_scopes.sql, found ${matches.length}`)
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

async function insertOwn(siteId: number, key: string, value: unknown) {
  await client.query('insert into site_settings (key, site_id, value) values ($1, $2, $3::jsonb)', [
    key,
    siteId,
    JSON.stringify(value),
  ])
}

async function allRows(): Promise<Row[]> {
  const { rows } = await client.query<Row>(
    'select site_id, key, value from site_settings order by site_id nulls first, key collate "C"'
  )
  return rows
}

async function rowsOf(siteId: number | null, keys: readonly string[]): Promise<Row[]> {
  const { rows } = await client.query<Row>(
    `select site_id, key, value from site_settings where site_id ${siteId === null ? 'is null' : '= $2'} and key = any($1) order by key collate "C"`,
    siteId === null ? [keys] : [keys, siteId]
  )
  return rows
}

function commonBefore(key: string): unknown {
  const row = before.find(r => r.site_id === null && r.key === key)
  if (!row) {
    throw new Error(`no common row for ${key} before the migration`)
  }
  return row.value
}

function ownBefore(siteId: number, key: string): { value: unknown } | undefined {
  const row = before.find(r => r.site_id === siteId && r.key === key)
  return row ? { value: row.value } : undefined
}

function valuesByKey(rows: Row[]): Record<string, unknown> {
  return Object.fromEntries(rows.map(r => [r.key, r.value]))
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
  if (existing.length !== 1) {
    throw new Error(`Expected exactly one site before the fixture, found ${existing.length}`)
  }
  siteS0 = existing[0]!.id
  siteA = await scalarId('insert into sites (slug, title) values ($1, $2) returning id', [`${prefix}a`, 'MS A'])
  siteB = await scalarId('insert into sites (slug, title) values ($1, $2) returning id', [`${prefix}b`, 'MS B'])
  siteZ = await scalarId(
    'insert into sites (id, slug, title) overriding system value values (0, $1, $2) returning id',
    [`${prefix}z`, 'MS Z']
  )

  await insertOwn(siteA, 'home.visitors', { min: 100, max: 200 })
  await insertOwn(siteA, 'contacts.addresses', [])
  await insertOwn(siteA, 'cart.setPrice', 140)
  await insertOwn(siteA, 'card.watchingTop', { min: 1, max: 2 })
  await insertOwn(siteA, 'contacts.hours', 'Пн-Пт 9-18')
  await insertOwn(siteA, 'cart.fopName', 'ФОП Тест Тестович')
  await insertOwn(siteA, 'cart.fopIban', 'UA213223130000026007233566001')
  await insertOwn(siteA, 'cart.fopTaxId', '12345678')
  await insertOwn(siteA, 'cart.fopCard', '4111111111111111')
  await insertOwn(siteA, 'contacts.phone1', '+380501112233')
  await insertOwn(siteA, 'contacts.phone2', '')
  await insertOwn(siteA, 'contacts.viber', '+380501112244')
  await insertOwn(siteA, 'cart.bottleFee', 12)
  await insertOwn(siteA, 'cart.sprayFee', 13)
  await insertOwn(siteA, 'cart.packingFee', 25)
  await insertOwn(siteA, 'cart.fopDiscount', 10)
  await insertOwn(siteA, 'cart.setTitle', 'Свій набір')
  await insertOwn(siteA, 'cart.setText', 'Свій текст набору')
  before = await allRows()

  await runFile(migration)
})

afterAll(async () => {
  await client?.end()
  if (admin) {
    await admin.query(`drop database if exists "${dbName}" with (force)`)
    await admin.end()
  }
})

describe('MS-1 keys of the site place', () => {
  test.each([
    { name: 'an own value stays', key: 'home.visitors', expected: { min: 100, max: 200 } },
    { name: 'an own empty list stays', key: 'contacts.addresses', expected: [] },
    { name: 'an own set price stays', key: 'cart.setPrice', expected: 140 },
  ])('MS-1 site A: $name for $key', async ({ key, expected }) => {
    const [row] = await rowsOf(siteA, [key])

    expect(row?.value).toEqual(expected)
  })

  test('MS-1 site A gets the former common value for a key it had no row for', async () => {
    const [row] = await rowsOf(siteA, ['home.checkouts'])

    expect(row?.value).toEqual(commonBefore('home.checkouts'))
  })

  test.each([
    { label: 'A', site: () => siteA },
    { label: 'B', site: () => siteB },
    { label: 'Z', site: () => siteZ },
    { label: 'S0', site: () => siteS0 },
  ])('MS-1 site $label has exactly one row per site key, own value or the former common one', async ({ site }) => {
    const rows = await rowsOf(site(), SITE_KEYS)

    expect(rows.map(r => r.key)).toEqual([...SITE_KEYS].sort())
    const expected = Object.fromEntries(
      SITE_KEYS.map(key => [key, ownBefore(site(), key)?.value ?? commonBefore(key)] as const)
    )
    expect(valuesByKey(rows)).toEqual(expected)
  })

  test('MS-1 site B without any own row gets all ten former common values', async () => {
    const rows = await rowsOf(siteB, SITE_KEYS)

    expect(valuesByKey(rows)).toEqual(Object.fromEntries(SITE_KEYS.map(key => [key, commonBefore(key)])))
  })
})

describe('MS-2 eyes ranges', () => {
  test('MS-2 site A keeps its own watchingTop and gets the former common watchingRegular', async () => {
    const rows = await rowsOf(siteA, EYES_KEYS)

    expect(valuesByKey(rows)).toEqual({
      'card.watchingTop': { min: 1, max: 2 },
      'card.watchingRegular': commonBefore('card.watchingRegular'),
    })
    expect(rows).toHaveLength(2)
  })

  test.each([
    { label: 'B', site: () => siteB },
    { label: 'Z with the lowest id in the database', site: () => siteZ },
  ])('MS-2 site $label gets both former common eyes ranges', async ({ site }) => {
    const rows = await rowsOf(site(), EYES_KEYS)

    expect(valuesByKey(rows)).toEqual({
      'card.watchingTop': commonBefore('card.watchingTop'),
      'card.watchingRegular': commonBefore('card.watchingRegular'),
    })
    expect(rows).toHaveLength(2)
  })

  test('MS-2 site S0 created by the migrations has no eyes rows', async () => {
    const rows = await rowsOf(siteS0, EYES_KEYS)

    expect(rows).toEqual([])
  })
})

describe('MS-3 keys of the common place', () => {
  test('MS-3 no site has a row of a common key', async () => {
    const { rows } = await client.query<Row>(
      'select site_id, key, value from site_settings where site_id is not null and key = any($1)',
      [COMMON_KEYS]
    )

    expect(rows).toEqual([])
  })

  test('MS-3 the nine common rows are the same as before', async () => {
    const rows = await rowsOf(null, COMMON_KEYS)

    expect(rows).toHaveLength(9)
    expect(rows).toEqual(before.filter(r => r.site_id === null && COMMON_KEYS.includes(r.key)))
  })
})

describe('MS-4 keys of the both place', () => {
  test('MS-4 the rows of the five both keys are the same as before, common and own', async () => {
    const { rows } = await client.query<Row>(
      'select site_id, key, value from site_settings where key = any($1) order by site_id nulls first, key collate "C"',
      [BOTH_KEYS]
    )

    expect(rows).toEqual(before.filter(r => BOTH_KEYS.includes(r.key)))
    expect(rows.filter(r => r.site_id === siteA)).toHaveLength(5)
  })
})
