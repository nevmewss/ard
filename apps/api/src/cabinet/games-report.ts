import { GIFT_VOLUMES, kyivDay } from '@limans/domain/cabinet'
import { count, countDistinct, eq, sql } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'
import { db } from '../db/client.ts'
import { cabinetGamesReports, cabinetWins, orders, sites } from '../db/schema.ts'
import { env } from '../env.ts'
import { sendToGateway } from '../gateway.ts'

const REPORT_AFTER_MS = 15 * 60_000

let failureLoggedDay = ''

// the gateway project codes live in the storefront config of each site, the database does not know them
const GATEWAY_PROJECTS: Record<string, string> = {
  'lux-parfum': 'LUX-PARFUM',
  'top-parfum': 'TOP-PARFUM',
  parfumer: 'PARFUMER-1',
  beauty: 'BEAUTY-PARFUM',
  'best-parfum': 'BEST-PARFUM',
  'one-parfum': 'ONE-PARFUM',
  'aroma-parfum': 'AROMA-PARFUM',
  aromateka: 'AROMATEKA',
  frensis: 'FRENSIS',
  stella: 'STELLA',
  limans: 'LIMANS',
  'parfumer-gel': 'PARFUMER-GEL',
  'stella-gel': 'STELLA-GEL',
}

function previousDay(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
}

function kyivDate(column: PgColumn) {
  return sql`(${column} at time zone 'Europe/Kyiv')::date`
}

function between(column: PgColumn, from: string, to: string) {
  return sql`${kyivDate(column)} between ${from}::date and ${to}::date`
}

async function countsBySite(from: string, to: string) {
  const games = await db
    .select({ siteId: cabinetWins.siteId, value: count() })
    .from(cabinetWins)
    .where(between(cabinetWins.createdAt, from, to))
    .groupBy(cabinetWins.siteId)
  const ordered = await db
    .select({ siteId: orders.siteId, value: countDistinct(orders.id) })
    .from(cabinetWins)
    .innerJoin(orders, eq(orders.id, cabinetWins.orderId))
    .where(between(orders.createdAt, from, to))
    .groupBy(orders.siteId)
  const bySite = (rows: { siteId: number; value: number }[]) => new Map(rows.map(row => [row.siteId, row.value]))
  return { games: bySite(games), ordered: bySite(ordered) }
}

export async function cabinetGamesReportBody(day: string): Promise<Record<string, unknown>> {
  const monthStart = `${day.slice(0, 8)}01`
  const [allSites, dayCounts, monthCounts, gifts] = await Promise.all([
    db.select({ id: sites.id, slug: sites.slug }).from(sites).orderBy(sites.id),
    countsBySite(day, day),
    countsBySite(monthStart, day),
    db
      .select({ volumeMl: cabinetWins.volumeMl, value: count() })
      .from(cabinetWins)
      .where(between(cabinetWins.createdAt, day, day))
      .groupBy(cabinetWins.volumeMl),
  ])
  const sum = (map: Map<number, number>) => [...map.values()].reduce((total, value) => total + value, 0)
  return {
    type: 'cabinet-games',
    day,
    projects: allSites.flatMap(site => {
      const project = GATEWAY_PROJECTS[site.slug]
      return project
        ? [{ project, games: dayCounts.games.get(site.id) ?? 0, ordered: dayCounts.ordered.get(site.id) ?? 0 }]
        : []
    }),
    gifts: Object.fromEntries(
      GIFT_VOLUMES.map(volume => [String(volume), gifts.find(row => row.volumeMl === volume)?.value ?? 0])
    ),
    month: { games: sum(monthCounts.games), ordered: sum(monthCounts.ordered) },
  }
}

/** Sends yesterday's report once; a gateway failure leaves the day unsent, so the next tick retries. */
export async function sendCabinetGamesReport(now = new Date()): Promise<boolean> {
  if (!env.GATEWAY_LIVE) {
    return false
  }
  const today = kyivDay(new Date(now.getTime() - REPORT_AFTER_MS))
  if (today !== kyivDay(now)) {
    return false
  }
  try {
    const day = previousDay(today)
    const [sent] = await db.select().from(cabinetGamesReports).where(eq(cabinetGamesReports.day, day))
    if (sent) {
      return false
    }
    const result = await sendToGateway(await cabinetGamesReportBody(day))
    if (!result.ok) {
      if (failureLoggedDay !== day) {
        failureLoggedDay = day
        console.error('Cabinet games report not sent by the gateway, retrying every tick', day)
      }
      return false
    }
    await db.insert(cabinetGamesReports).values({ day }).onConflictDoNothing()
    return true
  } catch (error) {
    console.error('Cabinet games report failed', error)
    return false
  }
}
