import { randomBytes } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { afterAll, beforeAll, expect, test } from 'vitest'

const drizzleDir = join(import.meta.dirname, '..', 'drizzle')
const dbName = `limans_evelin_stella_${randomBytes(4).toString('hex')}`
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

const setting = (key: string, site: number, value: unknown) =>
  client.query(
    `insert into site_settings (key, site_id, value) values ($1, $2, $3::jsonb)
     on conflict (key, site_id) do update set value = excluded.value`,
    [key, site, JSON.stringify(value)]
  )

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
  const target = files.filter(name => name.startsWith('0075_'))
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
  const evelin = await id(`select id from sites where slug = 'stella-gel'`)
  for (const [site, product, price] of [
    [stella, bottle, 130],
    [stella, gel, 100],
    [evelin, bottle, 999],
    [evelin, gel, 160],
  ]) {
    await client.query(
      `insert into site_products (site_id, product_id, price) values ($1, $2, $3)
       on conflict (site_id, product_id) do update set price = excluded.price`,
      [site, product, price]
    )
  }
  await setting('pixels.meta', stella, ['111'])
  await setting('contacts.addresses', stella, ['Київ'])
  await setting('home.visitors', stella, { min: 50 })
  await setting('labels.menuMen', stella, 'Чоловічі')
  await setting('cart.setPrice', stella, 129)
  await setting('contacts.addresses', evelin, ['Одеса'])
  await setting('cart.setPrice', evelin, 150)
  await setting('stock.staticSections', evelin, ['gel250', 'gel30'])
  await client.query(
    `insert into site_sections (site_id, section_id, enabled, position, menu_title, menu_volume, menu_note, page_title)
     values ($1, $2, true, 1, 'Гелі', '250 мл', '', 'ГЕЛІ 250 МЛ')
     on conflict (site_id, section_id) do update set menu_title = excluded.menu_title`,
    [evelin, gel250]
  )
  await client.query(
    `insert into images (product_id, site_id, path, width, height) values ($1, $2, 'stella-gel/g144.webp', 10, 10)`,
    [gel, evelin]
  )
  await client.query(
    `insert into visits (site_id, browser_id, started_at, last_mark_at) values ($1, gen_random_uuid(), now(), now())`,
    [evelin]
  )
  await runFile(target[0]!)
})

afterAll(async () => {
  await client?.end()
  await admin?.query(`drop database if exists ${dbName} with (force)`)
  await admin?.end()
})

test('ES-1 stella is EVELIN and the temporary stella-gel is gone with its photos', async () => {
  const { rows } = await client.query(`select slug, title from sites where slug in ('stella', 'stella-gel')`)
  expect(rows).toEqual([{ slug: 'stella', title: 'EVELIN' }])
  const images = await client.query(`select 1 from images where path like 'stella-gel/%'`)
  expect(images.rows).toEqual([])
})

test('ES-2 gels take the prices of EVELIN, perfumes keep the prices of stella', async () => {
  const { rows } = await client.query(
    `select p.sku, sp.price from site_products sp join sites s on s.id = sp.site_id
     join products p on p.id = sp.product_id where s.slug = 'stella' and p.sku in ('144', 'G144') order by p.sku`
  )
  expect(rows).toEqual([
    { sku: '144', price: 130 },
    { sku: 'G144', price: 160 },
  ])
})

test('ES-3 stella keeps its pixels, addresses and counters, the rest comes from EVELIN', async () => {
  const { rows } = await client.query<{ key: string; value: unknown }>(
    `select key, value from site_settings join sites on sites.id = site_settings.site_id
     where sites.slug = 'stella' order by key`
  )
  const settings = Object.fromEntries(rows.map(row => [row.key, row.value]))
  expect(settings['pixels.meta']).toEqual(['111'])
  expect(settings['contacts.addresses']).toEqual(['Київ'])
  expect(settings['home.visitors']).toEqual({ min: 50 })
  expect(settings['cart.setPrice']).toBe(150)
  expect(settings['stock.staticSections']).toEqual(['gel250', 'gel30'])
  expect(settings).not.toHaveProperty('labels.menuMen')
})

test('ES-4 the sections of EVELIN move to stella', async () => {
  const { rows } = await client.query(
    `select s.slug, ss.enabled, ss.menu_title from site_sections ss join sections s on s.id = ss.section_id
     join sites on sites.id = ss.site_id where sites.slug = 'stella' and s.slug = 'gel250'`
  )
  expect(rows).toEqual([{ slug: 'gel250', enabled: true, menu_title: 'Гелі' }])
})
