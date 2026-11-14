import { expect, test } from 'vitest'
import { createStockFeed } from '../src/stock-feed.ts'

type FetchBehavior = (signal: AbortSignal) => Promise<Response>

const URL = 'http://opencart.local/stock'

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })
}

function textResponse(status: number, body: string) {
  return new Response(body, { status })
}

function successBody(date: string) {
  return { date, products: [{ model: '1', quantity: 5, available: true }] }
}

function ok(date = 'd1'): FetchBehavior {
  return async () => jsonResponse(200, successBody(date))
}

function okWithContentType(date: string, contentType: string): FetchBehavior {
  return async () =>
    new Response(JSON.stringify(successBody(date)), { status: 200, headers: { 'Content-Type': contentType } })
}

function status(code: number, body: unknown): FetchBehavior {
  return async () => jsonResponse(code, body)
}

function text(code: number, body: string): FetchBehavior {
  return async () => textResponse(code, body)
}

function thrown(): FetchBehavior {
  return async () => {
    throw new Error('network down')
  }
}

function hangingConnect(): FetchBehavior {
  return signal =>
    new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('aborted')))
    })
}

function hangingBody(): FetchBehavior {
  return async signal => {
    const stream = new ReadableStream({
      start(controller) {
        signal.addEventListener('abort', () => controller.error(new Error('aborted')))
      },
    })
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'application/json' } })
  }
}

function delayed(ms: number, date: string): FetchBehavior {
  return () =>
    new Promise(resolve => {
      setTimeout(() => resolve(jsonResponse(200, successBody(date))), ms)
    })
}

function sequencedFetch(behaviors: FetchBehavior[]) {
  const calls: { url: string; signal: AbortSignal }[] = []
  const fetch = (url: string, init: { signal: AbortSignal }) => {
    calls.push({ url, signal: init.signal })
    const behavior = behaviors[calls.length - 1]
    if (!behavior) {
      throw new Error(`unexpected fetch call number ${calls.length}`)
    }
    return behavior(init.signal)
  }
  return { fetch, calls }
}

function clock(start: number) {
  let current = start
  return {
    now: () => current,
    advanceTo: (value: number) => {
      current = value
    },
  }
}

test('AS-1 the first read fetches the url once and returns the parsed payload with fetchedAt', async () => {
  const { fetch, calls } = sequencedFetch([ok('d1')])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 1000 })

  const result = await feed.read()

  expect(result).toEqual({ payload: successBody('d1'), fetchedAt: 1000 })
  expect(calls).toHaveLength(1)
  expect(calls[0]?.url).toBe(URL)
})

test('AS-3 a successful response is parsed as JSON regardless of Content-Type', async () => {
  const { fetch } = sequencedFetch([okWithContentType('d1', 'text/html')])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 1000 })

  const result = await feed.read()

  expect(result).toEqual({ payload: successBody('d1'), fetchedAt: 1000 })
})

test('AS-2 a read just before ttlMs elapses reuses the cached payload without a new fetch', async () => {
  const { fetch, calls } = sequencedFetch([ok('d1'), ok('d2')])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 1000 })

  await feed.read()
  time.advanceTo(60999)
  const second = await feed.read()

  expect(second).toEqual({ payload: successBody('d1'), fetchedAt: 1000 })
  expect(calls).toHaveLength(1)
})

test('AS-2 a read exactly at ttlMs triggers a new fetch and returns the fresh payload', async () => {
  const { fetch, calls } = sequencedFetch([ok('d1'), ok('d2')])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 1000 })

  await feed.read()
  time.advanceTo(61000)
  const second = await feed.read()

  expect(second).toEqual({ payload: successBody('d2'), fetchedAt: 61000 })
  expect(calls).toHaveLength(2)
})

test('AS-3 a non-2xx status is a failure even though the body parses as valid JSON', async () => {
  const { fetch } = sequencedFetch([ok('d1'), status(500, successBody('d2'))])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 1000 })

  await feed.read()
  time.advanceTo(61000)
  const second = await feed.read()

  expect(second).toEqual({ payload: successBody('d1'), fetchedAt: 1000 })
})

test('AS-3 a thrown fetch keeps the previous fetchedAt no matter how much later the retry happens', async () => {
  const { fetch } = sequencedFetch([ok('d1'), thrown()])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 1000 })

  await feed.read()
  time.advanceTo(10000000)
  const second = await feed.read()

  expect(second).toEqual({ payload: successBody('d1'), fetchedAt: 1000 })
})

test('AS-3 a 200 response whose body is not JSON is a failure', async () => {
  const { fetch } = sequencedFetch([ok('d1'), text(200, '<html>')])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 1000 })

  await feed.read()
  time.advanceTo(61000)
  const second = await feed.read()

  expect(second).toEqual({ payload: successBody('d1'), fetchedAt: 1000 })
})

test('AS-3 a 200 response with an empty products array is a failure', async () => {
  const { fetch } = sequencedFetch([ok('d1'), status(200, { date: 'd2', products: [] })])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 1000 })

  await feed.read()
  time.advanceTo(61000)
  const second = await feed.read()

  expect(second).toEqual({ payload: successBody('d1'), fetchedAt: 1000 })
})

test('AS-3 a non-empty products array where no record has a non-empty model is a failure', async () => {
  const { fetch } = sequencedFetch([
    ok('d1'),
    status(200, { date: 'd2', products: [{ quantity: 3 }, { model: '  ' }, null] }),
  ])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 1000 })

  await feed.read()
  time.advanceTo(61000)
  const second = await feed.read()

  expect(second).toEqual({ payload: successBody('d1'), fetchedAt: 1000 })
})

test('AS-3 a numeric model counts as a sku, so an answer with only that record is a success', async () => {
  const body = { date: 'd1', products: [{ model: 7, quantity: 1 }] }
  const { fetch } = sequencedFetch([status(200, body)])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 1000 })

  const result = await feed.read()

  expect(result).toEqual({ payload: body, fetchedAt: 1000 })
})

test('AS-3 a fetch call that never resolves is aborted through signal after timeoutMs and treated as a failure', async () => {
  const { fetch, calls } = sequencedFetch([ok('d1'), hangingConnect()])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 20 })

  await feed.read()
  time.advanceTo(61000)
  const second = await feed.read()

  expect(second).toEqual({ payload: successBody('d1'), fetchedAt: 1000 })
  expect(calls[1]?.signal.aborted).toBe(true)
})

test('AS-3 a response whose body never arrives before timeoutMs is a failure', async () => {
  const { fetch } = sequencedFetch([ok('d1'), hangingBody()])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 20 })

  await feed.read()
  time.advanceTo(61000)
  const second = await feed.read()

  expect(second).toEqual({ payload: successBody('d1'), fetchedAt: 1000 })
})

test('AS-2 a failed first attempt is not retried before ttlMs has passed and read returns null meanwhile', async () => {
  const { fetch, calls } = sequencedFetch([status(500, {}), ok('d1')])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 1000 })

  const first = await feed.read()
  time.advanceTo(30000)
  const second = await feed.read()

  expect(first).toBeNull()
  expect(second).toBeNull()
  expect(calls).toHaveLength(1)
})

test('AS-2 a retry after ttlMs following a failed attempt can succeed and produce a fresh fetchedAt', async () => {
  const { fetch, calls } = sequencedFetch([status(500, {}), ok('d1')])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 1000 })

  await feed.read()
  time.advanceTo(61000)
  const second = await feed.read()

  expect(second).toEqual({ payload: successBody('d1'), fetchedAt: 61000 })
  expect(calls).toHaveLength(2)
})

test('AS-4 three concurrent reads while the first fetch is still in flight share one fetch call', async () => {
  const { fetch, calls } = sequencedFetch([delayed(50, 'd1')])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 1000 })

  const [first, second, third] = await Promise.all([feed.read(), feed.read(), feed.read()])

  expect(first).toEqual({ payload: successBody('d1'), fetchedAt: 1000 })
  expect(second).toEqual({ payload: successBody('d1'), fetchedAt: 1000 })
  expect(third).toEqual({ payload: successBody('d1'), fetchedAt: 1000 })
  expect(calls).toHaveLength(1)
})

test('AS-2 a second read at the same clock value as the previous attempt does not fetch again', async () => {
  const { fetch, calls } = sequencedFetch([ok('d1'), ok('d2')])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 1000 })

  await feed.read()
  const second = await feed.read()

  expect(second).toEqual({ payload: successBody('d1'), fetchedAt: 1000 })
  expect(calls).toHaveLength(1)
})

test('AS-2 a clock that stepped back after a failed first attempt makes the ttl expired and the retry succeeds', async () => {
  const { fetch, calls } = sequencedFetch([status(500, {}), ok('d1')])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 1000 })

  await feed.read()
  time.advanceTo(500)
  const second = await feed.read()

  expect(second).toEqual({ payload: successBody('d1'), fetchedAt: 500 })
  expect(calls).toHaveLength(2)
})

test('AS-2 a clock that stepped back makes the ttl expired and a thrown fetch keeps the earlier answer', async () => {
  const { fetch, calls } = sequencedFetch([ok('d1'), thrown()])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 1000 })

  await feed.read()
  time.advanceTo(500)
  const second = await feed.read()

  expect(second).toEqual({ payload: successBody('d1'), fetchedAt: 1000 })
  expect(calls).toHaveLength(2)
})

test('AS-2 a clock that stepped back after a successful answer makes the ttl expired and the new answer is fetched', async () => {
  const { fetch, calls } = sequencedFetch([ok('d1'), ok('d2')])
  const time = clock(1000)
  const feed = createStockFeed({ fetch, url: URL, now: time.now, ttlMs: 60000, timeoutMs: 1000 })

  await feed.read()
  time.advanceTo(500)
  const second = await feed.read()

  expect(second).toEqual({ payload: successBody('d2'), fetchedAt: 500 })
  expect(calls).toHaveLength(2)
})
