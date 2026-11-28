import type { AdminTickerResponse } from '@limans/contracts/admin-ticker'
import { Hono } from 'hono'
import { z } from 'zod'
import { listTickerSwitches, setTickerSwitch } from '../admin/ticker.ts'
import { requireAccount, type AdminEnv } from '../middleware/admin-session.ts'

const requestSchema = z.strictObject({ site: z.string(), enabled: z.boolean() })

export const tickerRoute = new Hono<AdminEnv>()
  .use(requireAccount)
  .get('/', async c => c.json({ sites: await listTickerSwitches() } satisfies AdminTickerResponse))
  .put('/', async c => {
    const parsed = requestSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies AdminTickerResponse, 400)
    }
    if (!(await setTickerSwitch(parsed.data.site, parsed.data.enabled, c.get('account').id))) {
      return c.json({ error: 'invalid_request' } satisfies AdminTickerResponse, 400)
    }
    return c.json({ sites: await listTickerSwitches() } satisfies AdminTickerResponse)
  })
