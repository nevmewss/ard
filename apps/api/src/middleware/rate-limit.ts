import type { Context } from 'hono'
import { createMiddleware } from 'hono/factory'

const LIMIT = 30
const WINDOW_MS = 10 * 60 * 1000
const LONGEST_WINDOW_MS = 60 * 60 * 1000

type Options = { limit?: number; windowMs?: number; tooMany?: (c: Context) => Response }

const hits = new Map<string, number[]>()
let sweptAt = 0

function sweep(now: number) {
  sweptAt = now
  for (const [key, times] of hits) {
    if (times.every(at => at <= now - LONGEST_WINDOW_MS)) {
      hits.delete(key)
    }
  }
}

export function rateLimit(route: string, { limit = LIMIT, windowMs = WINDOW_MS, tooMany }: Options = {}) {
  return createMiddleware(async (c, next) => {
    const ip = c.req.header('x-client-ip')
    if (!ip) {
      return c.json({ error: 'client_ip_missing' }, 500)
    }

    const now = Date.now()
    if (now - sweptAt > LONGEST_WINDOW_MS) {
      sweep(now)
    }
    const key = `${route} ${ip}`
    const recent = (hits.get(key) ?? []).filter(at => at > now - windowMs)
    hits.set(key, recent)
    if (recent.length >= limit) {
      const oldest = recent[0] ?? now
      c.header('Retry-After', String(Math.max(1, Math.ceil((oldest + windowMs - now) / 1000))))
      return tooMany ? tooMany(c) : c.json({ error: 'too_many_requests' }, 429)
    }

    recent.push(now)
    await next()
  })
}
