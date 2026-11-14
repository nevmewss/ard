import { randomBytes } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { afterAll, beforeAll, expect, test } from 'vitest'

// PX-7 is rule 7 of docs/specs/site-pixels.md

const drizzleDir = join(import.meta.dirname, '..', 'drizzle')
const suffix = randomBytes(4).toString('hex')
const dbName = `limans_px_${suffix}`

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  throw new Error('DATABASE_URL is missing')
}

let admin: pg.Client
let client: pg.Client

function migrationFile(): string {
  const matches = readdirSync(drizzleDir).filter(name => name.endsWith('.sql') && name.startsWith('0043_'))
  if (matches.length !== 1) {
    throw new Error(`Expected exactly one 0043_*.sql, found ${matches.length}`)
  }
  return matches[0]!
}

function migrationSlugs(name: string): string[] {
  const text = readFileSync(join(drizzleDir, name), 'utf8')
  const slugs = [...text.matchAll(/\('([a-z-]+)', 'pixels\./g)].map(match => match[1]!)
  return [...new Set(slugs)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

async function runFile(name: string) {
  const text = readFileSync(join(drizzleDir, name), 'utf8')
  for (const chunk of text.split('--> statement-breakpoint')) {
    if (chunk.trim() !== '') {
      await client.query(chunk)
    }
  }
}

beforeAll(async () => {
  const url = new URL(databaseUrl)
  admin = new pg.Client({ connectionString: new URL('/postgres', url).href })
  await admin.connect()
  await admin.query(`create database "${dbName}" template template0`)

  client = new pg.Client({ connectionString: new URL(`/${dbName}`, url).href })
  await client.connect()

  const migration = migrationFile()
  const earlier = readdirSync(drizzleDir)
    .filter(name => name.endsWith('.sql') && name < migration)
    .sort()
  for (const name of earlier) {
    await runFile(name)
  }
  for (const slug of migrationSlugs(migration)) {
    await client.query(
      `insert into sites (slug, title) select $1, $1 where not exists (select 1 from sites where slug = $1)`,
      [slug]
    )
  }
  await client.query(`insert into sites (slug, title) values ('px7-other-site', 'Other')`)
  await runFile(migration)
})

afterAll(async () => {
  await client?.end()
  if (admin) {
    await admin.query(`drop database if exists "${dbName}" with (force)`)
    await admin.end()
  }
})

test('PX-7 the migration leaves the current numbers of the eight sites as they are in nuxt.config.ts and no pixel row for any other site', async () => {
  const slugs = migrationSlugs(migrationFile())
  expect(slugs).toHaveLength(8)

  const parfumerTikTok = ['DAHF0DRC77U250DBOL5G', 'DAP9T13C77U9P1Q6CHT0', 'DB92VAJC77U57RLA36NG']
  const oneParfumTikTok = ['D9DT7KRC77UBS5FSGIBG', 'DAHF0DRC77U250DBOL5G']
  const oneParfumMeta = ['1104238154433554', '1413855910857120']
  const parfumerMeta = ['1104238154433554']
  // positions in the slugs list sorted in C collation, the same order as the query below
  const perSite = [
    [oneParfumMeta, oneParfumTikTok],
    [oneParfumMeta, oneParfumTikTok],
    [parfumerMeta, parfumerTikTok],
    [parfumerMeta, parfumerTikTok],
    [parfumerMeta, parfumerTikTok],
    [oneParfumMeta, oneParfumTikTok],
    [parfumerMeta, parfumerTikTok],
    [parfumerMeta, parfumerTikTok],
  ] as const
  const expected = slugs.flatMap((slug, index) => [
    [slug, 'pixels.meta', perSite[index]![0]],
    [slug, 'pixels.tiktok', perSite[index]![1]],
  ])

  const { rows } = await client.query<{ slug: string | null; key: string; value: string[] }>(
    `select s.slug, k.key, k.value from site_settings k left join sites s on s.id = k.site_id
     where k.key like 'pixels.%' order by s.slug collate "C", k.key`
  )

  expect(rows.map(row => [row.slug, row.key, row.value])).toEqual(expected)
})
