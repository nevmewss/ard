import { randomBytes } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { afterAll, beforeAll, expect, test } from 'vitest'

const drizzleDir = join(import.meta.dirname, '..', 'drizzle')
const dbName = `limans_evelin_${randomBytes(4).toString('hex')}`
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
  const target = files.filter(name => name.startsWith('0074_'))
  expect(target).toHaveLength(1)
  for (const name of files.filter(name => name < target[0]!)) {
    await runFile(name)
  }

  const women = await id(`insert into sections (slug, title) values ('women', 'Жіночі') returning id`)
  const gel250 = await id(`select id from sections where slug = 'gel250'`)
  const brand = await id(`insert into brands (title) values ('Lanvin') returning id`)
  const add = (sku: string, section: number, title: string) =>
    id(
      `insert into products (sku, section_id, title, brand_id, description_html) values ($1, $2, $3, $4, '<p>Опис</p>') returning id`,
      [sku, section, title, brand]
    )
  const bottle = await add('144', women, 'Парфуми №144 Жіночі 100 мл')
  const gel = await add('G144', gel250, 'Шампунь, Гель для душу 2в1 №144 Жіночі 250 мл')
  const stella = await id(`select id from sites where slug = 'stella'`)
  const emilora = await id(`select id from sites where slug = 'parfumer-gel'`)
  for (const [site, product, price] of [
    [stella, bottle, 130],
    [stella, gel, 100],
    [emilora, bottle, 200],
    [emilora, gel, 160],
  ]) {
    await client.query('insert into site_products (site_id, product_id, price) values ($1, $2, $3)', [
      site,
      product,
      price,
    ])
  }
  await client.query(
    `insert into site_settings (key, site_id, value) values ('pixels.meta', $1, '["1104238154433554"]'::jsonb)
     on conflict do nothing`,
    [emilora]
  )
  // the women section appears after 0073 here, so EMILORA gets its row by hand, switched off as the client did
  await client.query(
    `insert into site_sections (site_id, section_id, enabled, position, menu_title, menu_volume, menu_note, page_title)
     values ($1, $2, false, 2, 'Жіночі', '100 мл', '', 'ЖІНОЧІ ПАРФУМИ 100 МЛ')`,
    [emilora, women]
  )
  await runFile(target[0]!)
})

afterAll(async () => {
  await client?.end()
  await admin?.query(`drop database if exists ${dbName} with (force)`)
  await admin?.end()
})

test('EV-1 the site stella-gel is EVELIN', async () => {
  const { rows } = await client.query(`select title from sites where slug = 'stella-gel'`)
  expect(rows).toEqual([{ title: 'EVELIN' }])
})

test('EV-2 gels take the prices of EMILORA, perfumes the prices of stella', async () => {
  const { rows } = await client.query(
    `select p.sku, sp.price from site_products sp join sites s on s.id = sp.site_id
     join products p on p.id = sp.product_id where s.slug = 'stella-gel' and p.sku in ('144', 'G144') order by p.sku`
  )
  expect(rows).toEqual([
    { sku: '144', price: 130 },
    { sku: 'G144', price: 160 },
  ])
})

test('EV-3 the settings of EMILORA are copied without its pixels', async () => {
  const { rows } = await client.query<{ key: string }>(
    `select key from site_settings join sites on sites.id = site_settings.site_id where sites.slug = 'stella-gel'`
  )
  const keys = rows.map(row => row.key)
  expect(keys).toContain('labels.longevityAlt')
  expect(keys).toContain('stock.staticSections')
  expect(keys.filter(key => key.startsWith('pixels.'))).toEqual([])
})

test('EV-4 the sections are the ones of EMILORA as they are now, switched off ones too', async () => {
  const sectionsOf = async (slug: string) =>
    (
      await client.query(
        `select s.slug, ss.enabled, ss.position, ss.menu_title, ss.menu_volume, ss.menu_note, ss.page_title
         from site_sections ss join sections s on s.id = ss.section_id join sites on sites.id = ss.site_id
         where sites.slug = $1 order by ss.position`,
        [slug]
      )
    ).rows
  const evelin = await sectionsOf('stella-gel')
  expect(evelin).toEqual(await sectionsOf('parfumer-gel'))
  expect(evelin.find(row => row.slug === 'women')).toMatchObject({ enabled: false })
})
