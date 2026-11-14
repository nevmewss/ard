import { stockStates } from '@limans/domain/stock'

type StockAnswer = { payload: unknown; fetchedAt: number }

type StockFeedOptions = {
  fetch: (url: string, init: { signal: AbortSignal }) => Promise<Response>
  url: string
  now: () => number
  ttlMs: number
  timeoutMs: number
}

export function createStockFeed({ fetch, url, now, ttlMs, timeoutMs }: StockFeedOptions) {
  let lastGood: StockAnswer | null = null
  let lastAttemptAt: number | null = null
  let inFlight: Promise<StockAnswer | null> | null = null

  async function fetchPayload(signal: AbortSignal): Promise<unknown> {
    const response = await fetch(url, { signal })
    if (!response.ok) {
      return null
    }
    const payload: unknown = JSON.parse(await response.text())
    return stockStates(payload) === null ? null : payload
  }

  async function attempt(): Promise<StockAnswer | null> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    const payload = await fetchPayload(controller.signal).catch(() => null)
    clearTimeout(timer)
    if (payload !== null) {
      lastGood = { payload, fetchedAt: now() }
    }
    return lastGood
  }

  function read(): Promise<StockAnswer | null> {
    if (inFlight) {
      return inFlight
    }
    const at = now()
    // The system clock can step back; an attempt "in the future" counts as expired
    if (lastAttemptAt !== null && at >= lastAttemptAt && at - lastAttemptAt < ttlMs) {
      return Promise.resolve(lastGood)
    }
    lastAttemptAt = at
    inFlight = attempt().finally(() => {
      inFlight = null
    })
    return inFlight
  }

  return { read }
}
