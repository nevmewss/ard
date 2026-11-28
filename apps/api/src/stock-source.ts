import { env } from './env.ts'
import { createStockFeed } from './stock-feed.ts'

export const stockFeed = createStockFeed({
  fetch,
  url: env.OPENCART_STOCK_URL,
  now: () => Date.now(),
  ttlMs: env.STOCK_TTL_SECONDS * 1000,
  timeoutMs: 3000,
})
