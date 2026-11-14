import { ATTRIBUTION_KEYS, type AttributionKey } from './order.ts'
import { parseUrl } from './url.ts'

type Marks = Partial<Record<AttributionKey, string>>

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function hasUtm(marks: Marks): boolean {
  return Object.keys(marks).some(key => key.startsWith('utm_'))
}

export function visitAttribution(input: { saved: unknown; pageUrl: string; referrer: string }): Marks {
  const cookie = typeof input.saved === 'object' && input.saved !== null ? (input.saved as Record<string, unknown>) : {}
  const page = parseUrl(input.pageUrl)
  const saved: Marks = {}
  const arrived: Marks = {}
  for (const key of ATTRIBUTION_KEYS) {
    const kept = text(cookie[key])
    if (kept) {
      saved[key] = kept
    }
    const fromAddress = key === 'referer' ? '' : text(page?.searchParams.get(key))
    if (fromAddress) {
      arrived[key] = fromAddress
    }
  }

  const keepsSaved = Object.keys(arrived).length > 0 ? hasUtm(saved) && !hasUtm(arrived) : Object.keys(saved).length > 0
  if (keepsSaved) {
    return saved
  }
  const source = parseUrl(input.referrer)
  if (page && source && source.hostname !== page.hostname) {
    arrived.referer = input.referrer
  }
  return arrived
}
