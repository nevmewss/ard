import { randomBytes } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { afterAll, beforeAll, expect, test } from 'vitest'

const drizzleDir = join(import.meta.dirname, '..', 'drizzle')
const dbName = `limans_gel_${randomBytes(4).toString('hex')}`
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
  const target = files.filter(name => name.startsWith('0073_'))
  expect(target).toHaveLength(1)
  for (const name of files.filter(name => name < target[0]!)) {
    await runFile(name)
  }

  const women = await id(`insert into sections (slug, title) values ('women', 'Жіночі') returning id`)
  const mini = await id(`insert into sections (slug, title) values ('mini', '5 мл') returning id`)
  await client.query(
    `insert into sections (slug, title) values ('men', 'Чоловічі'), ('unisex', 'Унісекс'), ('mini10', '10 мл')`
  )
  const brand = await id(`insert into brands (title) values ('Lanvin') returning id`)
  const group = await id(`insert into aroma_groups (title) values ('Квіткові') returning id`)
  const add = (sku: string, section: number, title: string) =>
    id(
      `insert into products (sku, section_id, title, brand_id, description_html) values ($1, $2, $3, $4, '<p>Опис</p>') returning id`,
      [sku, section, title, brand]
    )
  const bottle = await add('144', women, "Парфуми №144 (аромат схожий на Eclat d'Arpège) Жіночі 100 мл")
  const sample = await add('0144', mini, "Пробник №0144 (аромат схожий на Eclat d'Arpège) Жіночий 5 мл")
  const ten = await add('00144', mini, "Пробник №00144 (аромат схожий на Eclat d'Arpège) Жіночий 10 мл")
  await client.query('insert into product_aroma_groups (product_id, aroma_group_id) values ($1, $2)', [bottle, group])
  const parfumer = await id(`select id from sites where slug = 'parfumer'`)
  for (const [product, price] of [
    [bottle, 200],
    [sample, 49],
    [ten, 79],
  ]) {
    await client.query('insert into site_products (site_id, product_id, price) values ($1, $2, $3)', [
      parfumer,
      product,
      price,
    ])
  }
  await client.query(
    `insert into site_settings (key, site_id, value) values ('labels.menuWomen', $1, '"Від 199 грн"'::jsonb)`,
    [parfumer]
  )
  await runFile(target[0]!)
})

afterAll(async () => {
  await client?.end()
  await admin?.query(`drop database if exists ${dbName} with (force)`)
  await admin?.end()
})

test('GEL-1 a 100 ml bottle gives a 250 ml gel G<number>, a 5 ml sample a 30 ml gel G0<number>, a 10 ml sample nothing', async () => {
  const { rows } = await client.query<{ sku: string; section: string; title: string }>(
    `select p.sku, s.slug as section, p.title from products p join sections s on s.id = p.section_id
     where p.sku like 'G%' order by p.sku`
  )
  expect(rows).toEqual([
    { sku: 'G0144', section: 'gel30', title: "Гель для душу №0144 (аромат схожий на Eclat d'Arpège) Жіночий 30 мл" },
    { sku: 'G144', section: 'gel250', title: "Гель для душу №144 (аромат схожий на Eclat d'Arpège) Жіночі 250 мл" },
  ])
})

test('GEL-2 a gel takes the aroma groups and the prices of its perfume', async () => {
  const { rows: groups } = await client.query(
    `select p.sku from product_aroma_groups g join products p on p.id = g.product_id where p.sku like 'G%'`
  )
  expect(groups).toEqual([{ sku: 'G144' }])
  const { rows: prices } = await client.query(
    `select s.slug, p.sku, sp.price from site_products sp join sites s on s.id = sp.site_id
     join products p on p.id = sp.product_id where p.sku like 'G%' order by s.slug, p.sku`
  )
  expect(prices).toEqual([
    { slug: 'parfumer', sku: 'G0144', price: 49 },
    { slug: 'parfumer', sku: 'G144', price: 200 },
    { slug: 'parfumer-gel', sku: 'G0144', price: 49 },
    { slug: 'parfumer-gel', sku: 'G144', price: 200 },
  ])
})

test('GEL-3 the copy has the sections of parfumer and the gels in the admin, notes of the menu come from its settings', async () => {
  const { rows } = await client.query(
    `select s.slug, ss.enabled, ss.position, ss.menu_note from site_sections ss
     join sections s on s.id = ss.section_id join sites on sites.id = ss.site_id
     where sites.slug = 'parfumer-gel' order by ss.position`
  )
  expect(rows).toEqual([
    { slug: 'gel250', enabled: true, position: 0, menu_note: '' },
    { slug: 'gel30', enabled: true, position: 1, menu_note: '' },
    { slug: 'women', enabled: true, position: 2, menu_note: 'Від 199 грн' },
    { slug: 'men', enabled: true, position: 3, menu_note: '' },
    { slug: 'unisex', enabled: true, position: 4, menu_note: '' },
    { slug: 'mini', enabled: true, position: 5, menu_note: '' },
    { slug: 'mini10', enabled: true, position: 6, menu_note: '' },
  ])
  const { rows: settings } = await client.query(
    `select key, value from site_settings join sites on sites.id = site_settings.site_id
     where sites.slug = 'parfumer-gel' and key like 'labels.%Alt' order by key`
  )
  expect(settings).toEqual([
    { key: 'labels.longevityAlt', value: 'Стійкість 3 год' },
    { key: 'labels.oilsAlt', value: 'Схожість з оригіналом 95%' },
  ])
})
