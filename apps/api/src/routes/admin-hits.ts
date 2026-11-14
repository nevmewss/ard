import type { AdminHitsResponse } from '@limans/contracts/admin-hits'
import { Hono } from 'hono'
import { z } from 'zod'
import { readHits, saveHits } from '../admin/hits.ts'
import { requireAccount, type AdminEnv } from '../middleware/admin-session.ts'

const MAX_HITS = 5000

const requestSchema = z.strictObject({
  hits: z
    .array(z.string())
    .min(1)
    .max(MAX_HITS)
    .refine(list => new Set(list).size === list.length),
})

export const hitsRoute = new Hono<AdminEnv>()
  .use(requireAccount)
  .get('/', async c => c.json({ hits: await readHits() } satisfies AdminHitsResponse))
  .put('/', async c => {
    const parsed = requestSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies AdminHitsResponse, 400)
    }
    const hits = await saveHits(parsed.data, c.get('account').id)
    if (!hits) {
      return c.json({ error: 'invalid_request' } satisfies AdminHitsResponse, 400)
    }
    return c.json({ hits } satisfies AdminHitsResponse)
  })
