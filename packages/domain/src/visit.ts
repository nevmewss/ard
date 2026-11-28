import { z } from 'zod'

export const VISIT_ACTIVITY_WINDOW_MS = 5 * 60 * 1000
export const VISIT_PAUSE_MIN_SECONDS = 60
export const VISIT_PAUSE_MAX_SECONDS = 86_400
export const VISIT_MARK_MAX_SECONDS = 15
export const VISIT_IDLE_END_MS = 30 * 60 * 1000
export const VISIT_MIN_ACTIVE_SECONDS = 5

// "cu" before "bot" is the CUBOT phones; Instagram, Facebook and TikTok in-app browsers put the model into the User-Agent
const BOT_USER_AGENT = /(?<!cu)bot|crawl|spider|slurp|headless|lighthouse|preview/i

export function cleanBrowserId(value: unknown): string | null {
  const parsed = z.uuid().safeParse(value)
  return parsed.success ? parsed.data : null
}

export function isBotUserAgent(userAgent: string | undefined): boolean {
  return userAgent !== undefined && BOT_USER_AGENT.test(userAgent)
}

export type VisitPause = { at: string; seconds: number }

export function cleanPause(at: string | undefined, seconds: string | undefined): VisitPause | null {
  if (at === undefined || seconds === undefined || !/^\d+$/.test(seconds.trim())) {
    return null
  }
  const length = Number(seconds)
  const time = new Date(at)
  if (length < VISIT_PAUSE_MIN_SECONDS || length > VISIT_PAUSE_MAX_SECONDS || Number.isNaN(time.getTime())) {
    return null
  }
  return { at: time.toISOString(), seconds: length }
}

export function markSeconds(elapsedMs: number): number {
  return Math.min(VISIT_MARK_MAX_SECONDS, Math.max(0, Math.round(elapsedMs / 1000)))
}
