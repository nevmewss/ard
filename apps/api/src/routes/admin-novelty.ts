import type { NoveltyResponse } from '@limans/contracts/admin-novelty'
import { Hono } from 'hono'
import { z } from 'zod'
import { listNovelty, saveNovelty } from '../admin/novelty.ts'
import { requireAccount, type AdminEnv } from '../middleware/admin-session.ts'

const requestSchema = z.strictObject({
  site: z.string(),
  skus: z.array(z.string().min(1)).refine(skus => new Set(skus).size === skus.length),
})

export const noveltyRoute = new Hono<AdminEnv>()
  .use(requireAccount)
  .get('/', async c => c.json({ sites: await listNovelty() } satisfies NoveltyResponse))
  .put('/', async c => {
    const parsed = requestSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies NoveltyResponse, 400)
    }
    const result = await saveNovelty(parsed.data.site, parsed.data.skus, c.get('account').id)
    if (!result.ok) {
      return 'noNovelty' in result
        ? c.json({ error: 'no_novelty' } satisfies NoveltyResponse, 404)
        : c.json({ error: 'invalid_novelty', unknown: result.unknown } satisfies NoveltyResponse, 400)
    }
    return c.json({ sites: await listNovelty() } satisfies NoveltyResponse)
  })
