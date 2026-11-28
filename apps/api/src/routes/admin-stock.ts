import type { AdminStockResponse } from '@limans/contracts/admin-stock'
import { stockStates } from '@limans/domain/stock'
import { Hono } from 'hono'
import { requireAccount, type AdminEnv } from '../middleware/admin-session.ts'
import { stockFeed } from '../stock-source.ts'

export const adminStockRoute = new Hono<AdminEnv>().use(requireAccount).get('/', async c => {
  const answer = await stockFeed.read()
  const states = answer ? stockStates(answer.payload) : null
  return c.json(
    (answer && states
      ? { at: new Date(answer.fetchedAt).toISOString(), states }
      : { at: null, states: null }) satisfies AdminStockResponse
  )
})
