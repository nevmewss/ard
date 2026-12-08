import type { StatsPeriodDays, StatsResponse } from '@limans/contracts/admin-stats'
import { Hono } from 'hono'
import { customStats, dayStats, isStatsDay, isStatsRange, visitStats } from '../admin/stats.ts'
import { requireAccount, requireOwner, type AdminEnv } from '../middleware/admin-session.ts'

const PERIODS = new Map<string, StatsPeriodDays>([
  ['7', 7],
  ['30', 30],
  ['90', 90],
])

export const statsRoute = new Hono<AdminEnv>().use(requireAccount, requireOwner).get('/', async c => {
  // the chosen site chips, through a comma: the selection numbers are of them together
  const chosen = (c.req.query('sites') ?? '').split(',').filter(Boolean).slice(0, 100)
  const day = c.req.query('day')
  if (day !== undefined) {
    return isStatsDay(day)
      ? c.json((await dayStats(day, chosen)) satisfies StatsResponse)
      : c.json({ error: 'invalid_request' } satisfies StatsResponse, 400)
  }
  const from = c.req.query('from')
  const to = c.req.query('to')
  if (from !== undefined || to !== undefined) {
    return from !== undefined && to !== undefined && isStatsRange(from, to)
      ? c.json((await customStats(from, to, chosen)) satisfies StatsResponse)
      : c.json({ error: 'invalid_request' } satisfies StatsResponse, 400)
  }
  const requested = c.req.query('days')
  const days = requested === undefined ? 30 : PERIODS.get(requested)
  if (!days) {
    return c.json({ error: 'invalid_request' } satisfies StatsResponse, 400)
  }
  return c.json((await visitStats(days, chosen)) satisfies StatsResponse)
})
