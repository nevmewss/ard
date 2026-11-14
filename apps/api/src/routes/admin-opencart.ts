import type { AdminOpencartResponse } from '@limans/contracts/admin-product-card'
import { skuInFeed } from '@limans/domain/stock'
import { Hono } from 'hono'
import { requireAccount, type AdminEnv } from '../middleware/admin-session.ts'
import { stockFeed } from '../stock-source.ts'

export const opencartRoute = new Hono<AdminEnv>().use(requireAccount).get('/', async c => {
  const sku = c.req.query('sku')?.trim()
  if (!sku) {
    return c.json({ error: 'invalid_request' } satisfies AdminOpencartResponse, 400)
  }
  const answer = await stockFeed.read()
  return c.json({ known: answer ? skuInFeed(answer.payload, sku) : null } satisfies AdminOpencartResponse)
})
