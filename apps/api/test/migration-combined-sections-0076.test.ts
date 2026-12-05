import { randomBytes } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { afterAll, beforeAll, expect, test } from 'vitest'

const drizzleDir = join(import.meta.dirname, '..', 'drizzle')
const dbName = `limans_combined_${randomBytes(4).toString('hex')}`
const databaseUrl = process.env.DATABASE_URL!

let admin: pg.Client
let client: pg.Client

async function runFile(name: string) {
  const text = readFileSync(join(drizzleDir, name), 'utf8')
  for (const chunk of text.split('--> statement-breakpoint')) {
    if (chunk.trim() !== '') {
      await client.query(chunk)
    }
  }
}

async function id(sql: string, params: unknown[] = []): Promise<number> {
  const { rows } = await client.query<{ id: number }>(sql, params)
  return rows[0]!.id
}

beforeAll(async () => {
  admin = new pg.Client({ connectionString: databaseUrl })
  await admin.connect()
  await admin.query(`create database ${dbName}`)
  const url = new URL(databaseUrl)
  url.pathname = `/${dbName}`
  client = new pg.Client({ connectionString: url.toString() })
  await client.connect()
  const files = readdirSync(drizzleDir)
    .filter(name => name.endsWith('.sql'))
    .sort()
  const target = files.filter(name => name.startsWith('0076_'))
  expect(target).toHaveLength(1)
  for (const name of files.filter(name => name < target[0]!)) {
    await runFile(name)
  }
  for (const [slug, title] of [
    ['women', 'Жіночі 100 мл'],
    ['men', 'Чоловічі 100 мл'],
    ['unisex', 'Унісекс 100 мл'],
    ['mini', 'Парфуми 5 мл'],
  ]) {
    await client.query('insert into sections (slug, title) values ($1, $2) on conflict do nothing', [slug, title])
  }
  const stella = await id("select id from sites where slug = 'stella'")
  await client.query('delete from site_sections where site_id = $1', [stella])
  let position = 0
  for (const [slug, enabled] of [
    ['gel250', true],
    ['women', false],
    ['men', false],
    ['unisex', false],
    ['mini', true],
  ] as const) {
    await client.query(
      `insert into site_sections (site_id, section_id, enabled, position, menu_title, menu_volume, menu_note, page_title)
       select $1, id, $2, $3, title, '', '', upper(title) from sections where slug = $4`,
      [stella, enabled, position++, slug]
    )
  }
  await runFile(target[0]!)
})

afterAll(async () => {
  await client?.end()
  await admin?.query(`drop database if exists ${dbName} with (force)`)
  await admin?.end()
})

test('CS-1 the section Парфуми 100 мл gathers the women, men and unisex sections', async () => {
  const { rows } = await client.query("select title, parts from sections where slug = 'perfume100'")
  expect(rows).toEqual([{ title: 'Парфуми 100 мл', parts: ['women', 'men', 'unisex'] }])
  const others = await client.query('select slug from sections where cardinality(parts) > 0')
  expect(others.rows).toEqual([{ slug: 'perfume100' }])
})

test('CS-2 EVELIN gets it switched off right after the three 100 ml sections', async () => {
  const { rows } = await client.query(
    `select s.slug, ss.enabled, ss.menu_title, ss.menu_volume, ss.page_title from site_sections ss
     join sections s on s.id = ss.section_id join sites on sites.id = ss.site_id
     where sites.slug = 'stella' order by ss.position`
  )
  expect(rows.map(row => row.slug)).toEqual(['gel250', 'women', 'men', 'unisex', 'perfume100', 'mini'])
  expect(rows.find(row => row.slug === 'perfume100')).toEqual({
    slug: 'perfume100',
    enabled: false,
    menu_title: 'Парфуми',
    menu_volume: '100 мл',
    page_title: 'ПАРФУМИ 100 МЛ',
  })
})
