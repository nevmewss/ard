import type { JournalChange, JournalEntry, JournalProduct } from '@limans/contracts/admin-journal'
import { normalizeLogin } from '@limans/domain/admin-account'
import { and, count, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm'
import { db, type Tx } from '../db/client.ts'
import { adminAccounts, adminJournal, sites } from '../db/schema.ts'

export const JOURNAL_PAGE_SIZE = 50

export type JournalScope = { kind: 'none' } | { kind: 'common' } | { kind: 'site'; siteId: number }

export type JournalFilters = {
  page: number
  sku?: string
  sites?: string[]
  noSite: boolean
  from?: string
  to?: string
  tz?: string
  person?: string
}

export const DEFAULT_ZONE = 'Europe/Kyiv'

const SKU_PATH = '$[*] ? (@.sku == $sku || exists(@.changes[*] ? (@.field == "артикул" && @.before == $sku)))'

export async function writeJournal(
  input: {
    accountId: number
    action: string
    scope: JournalScope
    products?: JournalProduct[]
    changes?: JournalChange[]
  },
  executor: Pick<Tx, 'select' | 'insert'> = db
): Promise<void> {
  const [account] = await executor
    .select({ login: adminAccounts.login, name: adminAccounts.name })
    .from(adminAccounts)
    .where(eq(adminAccounts.id, input.accountId))
  if (!account) {
    throw new Error(`Journal entry for unknown admin account ${input.accountId}`)
  }
  await executor.insert(adminJournal).values({
    accountId: input.accountId,
    login: account.login,
    name: account.name,
    action: input.action,
    scope: input.scope.kind,
    siteId: input.scope.kind === 'site' ? input.scope.siteId : null,
    products: input.products ?? [],
    changes: input.changes ?? [],
  })
}

export function dayStart(day: string, zone: string, offsetDays = 0): SQL {
  return sql`((${day}::date + ${offsetDays}::int)::timestamp at time zone ${zone}::text)`
}

// tz is browser input, so only well-formed names that Postgres knows are used
export async function resolveZone(tz: string | undefined): Promise<string> {
  if (!tz || !/^[A-Za-z0-9_+\-/]{1,64}$/.test(tz)) {
    return DEFAULT_ZONE
  }
  const rows = await db.execute(sql`select 1 from pg_timezone_names where name = ${tz}::text limit 1`)
  return rows.rows.length > 0 ? tz : DEFAULT_ZONE
}

function conditions(filters: JournalFilters, zone: string): SQL | undefined {
  const sku = filters.sku?.trim()
  const siteScope = !filters.sites
    ? eq(adminJournal.scope, 'site')
    : filters.sites.length > 0
      ? and(eq(adminJournal.scope, 'site'), inArray(sites.slug, filters.sites))
      : undefined
  return and(
    or(siteScope, eq(adminJournal.scope, 'common'), filters.noSite ? eq(adminJournal.scope, 'none') : undefined),
    sku
      ? sql`jsonb_path_exists(${adminJournal.products}, ${SKU_PATH}::jsonpath, jsonb_build_object('sku', ${sku}::text))`
      : undefined,
    filters.from ? sql`${adminJournal.createdAt} >= ${dayStart(filters.from, zone)}` : undefined,
    filters.to ? sql`${adminJournal.createdAt} < ${dayStart(filters.to, zone, 1)}` : undefined,
    filters.person ? eq(adminJournal.login, normalizeLogin(filters.person)) : undefined
  )
}

export async function listJournal(filters: JournalFilters): Promise<{ entries: JournalEntry[]; total: number }> {
  const where = conditions(filters, filters.from || filters.to ? await resolveZone(filters.tz) : DEFAULT_ZONE)
  const rows = await db
    .select({
      id: adminJournal.id,
      createdAt: adminJournal.createdAt,
      login: adminJournal.login,
      name: adminJournal.name,
      action: adminJournal.action,
      scope: adminJournal.scope,
      site: sites.slug,
      products: adminJournal.products,
      changes: adminJournal.changes,
    })
    .from(adminJournal)
    .leftJoin(sites, eq(sites.id, adminJournal.siteId))
    .where(where)
    .orderBy(desc(adminJournal.createdAt), desc(adminJournal.id))
    .limit(JOURNAL_PAGE_SIZE)
    .offset((filters.page - 1) * JOURNAL_PAGE_SIZE)
  const [counted] = await db
    .select({ total: count() })
    .from(adminJournal)
    .leftJoin(sites, eq(sites.id, adminJournal.siteId))
    .where(where)
  return {
    entries: rows.map(({ createdAt, ...row }) => ({ ...row, at: createdAt.toISOString() })),
    total: counted?.total ?? 0,
  }
}
