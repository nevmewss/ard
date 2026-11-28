import type { StatsDay, StatsPeriod, StatsPeriodDays, StatsValue } from '@limans/contracts/admin-stats'
import { VISIT_MIN_ACTIVE_SECONDS } from '@limans/domain/visit'
import { asc, sql, type SQL } from 'drizzle-orm'
import { db } from '../db/client.ts'
import { orders, sites, visits } from '../db/schema.ts'
import { DEFAULT_ZONE, dayStart } from './journal.ts'

type Row = {
  period: 'current' | 'previous'
  day: string | null
  site_id: number | null
  visits: number
  median: number
}

const NO_VISITS: StatsValue = { visits: 0, medianSeconds: null }

function addDays(day: string, offset: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

function value(row: Row): StatsValue {
  return { visits: row.visits, medianSeconds: row.median }
}

function period(rows: Row[], keys: string[], siteSlugs: Map<number, string>): StatsPeriod {
  const total = rows.find(row => row.day === null && row.site_id === null)
  const siteTotals = new Map(
    rows.flatMap(row => (row.day === null && row.site_id !== null ? [[row.site_id, row]] : []))
  )
  const days: StatsDay[] = keys.map(day => {
    const dayRows = rows.filter(row => row.day === day)
    const all = dayRows.find(row => row.site_id === null)
    return {
      day,
      all: all ? value(all) : NO_VISITS,
      sites: Object.fromEntries(
        dayRows.flatMap(row => {
          const slug = row.site_id === null ? undefined : siteSlugs.get(row.site_id)
          return slug ? [[slug, value(row)]] : []
        })
      ),
    }
  })
  return {
    from: keys[0]!,
    to: keys.at(-1)!,
    all: total ? value(total) : NO_VISITS,
    sites: Object.fromEntries(
      [...siteSlugs].map(([id, slug]) => {
        const row = siteTotals.get(id)
        return [slug, row ? value(row) : NO_VISITS]
      })
    ),
    days,
  }
}

export function kyivToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: DEFAULT_ZONE }).format(new Date())
}

export function isStatsDay(day: string): boolean {
  const today = kyivToday()
  // Date.parse rejects month 13, the round trip rejects February 30
  const real = /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day)) && addDays(day, 0) === day
  return real && day <= today && day >= addDays(today, -89)
}

function dateRange(from: string, to: string): string[] {
  const keys: string[] = []
  for (let day = from; day <= to; day = addDays(day, 1)) {
    keys.push(day)
  }
  return keys
}

async function loadSites() {
  const siteRows = await db
    .select({ id: sites.id, slug: sites.slug, title: sites.title })
    .from(sites)
    .orderBy(asc(sites.id))
  return {
    list: siteRows.map(({ slug, title }) => ({ slug, title })),
    slugs: new Map(siteRows.map(site => [site.id, site.slug])),
  }
}

// bucket is the to_char format of a visit's day or hour; rows split into previous and current at splitAt
async function groupedVisits(bucket: string, since: SQL, splitAt: SQL, until: SQL) {
  const result = await db.execute<Row>(sql`
    select period, day, site_id,
      count(*)::int as visits,
      (percentile_cont(0.5) within group (order by active_seconds))::float8 as median
    from (
      select
        case when ${visits.startedAt} >= ${splitAt} then 'current' else 'previous' end as period,
        to_char(${visits.startedAt} at time zone ${DEFAULT_ZONE}::text, ${bucket}::text) as day,
        ${visits.siteId} as site_id,
        ${visits.activeSeconds} as active_seconds
      from ${visits}
      where ${visits.startedAt} >= ${since}
        and ${visits.startedAt} < ${until}
        and ${visits.activeSeconds} >= ${VISIT_MIN_ACTIVE_SECONDS}
        and not exists (select 1 from ${orders} where ${orders.visitId} = ${visits.id})
    ) counted
    group by grouping sets ((period, day, site_id), (period, day), (period, site_id), (period))
  `)
  return result.rows
}

export async function visitStats(days: StatsPeriodDays) {
  const today = kyivToday()
  const from = addDays(today, 1 - days)
  const previousFrom = addDays(today, 1 - 2 * days)
  const known = await loadSites()
  const rows = await groupedVisits(
    'YYYY-MM-DD',
    dayStart(previousFrom, DEFAULT_ZONE),
    dayStart(from, DEFAULT_ZONE),
    dayStart(today, DEFAULT_ZONE, 1)
  )

  return {
    days,
    sites: known.list,
    current: period(
      rows.filter(row => row.period === 'current'),
      dateRange(from, today),
      known.slugs
    ),
    previous: period(
      rows.filter(row => row.period === 'previous'),
      dateRange(previousFrom, addDays(from, -1)),
      known.slugs
    ),
  }
}

const HOURS = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'))

export async function dayStats(date: string) {
  const known = await loadSites()
  const rows = await groupedVisits(
    'HH24',
    dayStart(date, DEFAULT_ZONE, -1),
    dayStart(date, DEFAULT_ZONE),
    dayStart(date, DEFAULT_ZONE, 1)
  )

  return {
    date,
    sites: known.list,
    current: period(
      rows.filter(row => row.period === 'current'),
      HOURS,
      known.slugs
    ),
    previous: period(
      rows.filter(row => row.period === 'previous'),
      HOURS,
      known.slugs
    ),
  }
}
