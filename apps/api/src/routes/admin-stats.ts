import type { StatsPeriodDays, StatsResponse } from '@limans/contracts/admin-stats'
import { Hono } from 'hono'
import { dayStats, isStatsDay, visitStats } from '../admin/stats.ts'
import { requireAccount, requireOwner, type AdminEnv } from '../middleware/admin-session.ts'

const PERIODS = new Map<string, StatsPeriodDays>([
  ['7', 7],
  ['30', 30],
  ['90', 90],
])

export const statsRoute = new Hono<AdminEnv>().use(requireAccount, requireOwner).get('/', async c => {
  const day = c.req.query('day')
  if (day !== undefined) {
    return isStatsDay(day)
      ? c.json((await dayStats(day)) satisfies StatsResponse)
      : c.json({ error: 'invalid_request' } satisfies StatsResponse, 400)
  }
  const requested = c.req.query('days')
  const days = requested === undefined ? 30 : PERIODS.get(requested)
  if (!days) {
    return c.json({ error: 'invalid_request' } satisfies StatsResponse, 400)
  }
  return c.json((await visitStats(days)) satisfies StatsResponse)
})
