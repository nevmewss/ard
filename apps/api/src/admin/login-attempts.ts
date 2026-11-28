const LIMIT = 10
const WINDOW_MS = 15 * 60 * 1000

const attempts = new Map<string, number[]>()
let sweptAt = 0

function sweep(now: number) {
  sweptAt = now
  for (const [key, times] of attempts) {
    if (times.every(at => at <= now - WINDOW_MS)) {
      attempts.delete(key)
    }
  }
}

function recent(key: string, now: number): number[] {
  return (attempts.get(key) ?? []).filter(at => at > now - WINDOW_MS)
}

export function attemptKeys(ip: string, login: string): string[] {
  return [`ip ${ip}`, `login ${login}`]
}

function secondsBlocked(keys: string[], now: number): number {
  if (now - sweptAt > WINDOW_MS) {
    sweep(now)
  }
  let waitMs = 0
  for (const key of keys) {
    const times = recent(key, now)
    const oldest = times[0]
    if (times.length >= LIMIT && oldest !== undefined) {
      waitMs = Math.max(waitMs, oldest + WINDOW_MS - now)
    }
  }
  return waitMs > 0 ? Math.max(1, Math.ceil(waitMs / 1000)) : 0
}

function startAttempt(keys: string[], now: number) {
  for (const key of keys) {
    attempts.set(key, [...recent(key, now), now])
  }
}

function forgetAttempt(keys: string[], at: number) {
  for (const key of keys) {
    const times = attempts.get(key) ?? []
    const index = times.indexOf(at)
    if (index !== -1) {
      times.splice(index, 1)
    }
    if (times.length === 0) {
      attempts.delete(key)
    }
  }
}

export async function limitedAttempt<T>(
  keys: string[],
  check: () => Promise<T | null>
): Promise<{ waitSeconds: number } | { value: T | null }> {
  const now = Date.now()
  const waitSeconds = secondsBlocked(keys, now)
  if (waitSeconds) {
    return { waitSeconds }
  }
  startAttempt(keys, now)
  const value = await check()
  if (value) {
    forgetAttempt(keys, now)
  }
  return { value }
}
