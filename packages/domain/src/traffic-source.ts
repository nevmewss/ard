import type { AttributionKey } from './order.ts'
import { parseUrl } from './url.ts'

export type TrafficSource = {
  label: string
  unknown: boolean
}

type Marks = Partial<Record<AttributionKey, string>>

const KNOWN_SOURCES = new Map([
  ['meta', 'Реклама Meta'],
  ['facebook', 'Реклама Meta'],
  ['fb', 'Реклама Meta'],
  ['instagram', 'Реклама Meta'],
  ['ig', 'Реклама Meta'],
  ['tiktok', 'Реклама TikTok'],
  ['google', 'Реклама Google'],
])

const CLICK_IDS = [
  ['fbclid', 'Реклама Meta'],
  ['ttclid', 'Реклама TikTok'],
  ['gclid', 'Реклама Google'],
] as const

const DIRECT: TrafficSource = { label: 'Напрямую', unknown: false }

function mark(marks: Marks, key: AttributionKey): string {
  const value: unknown = marks[key]
  return typeof value === 'string' ? value.trim() : ''
}

function fromMarks(marks: Marks): TrafficSource | null {
  const source = mark(marks, 'utm_source')
  if (source) {
    const known = KNOWN_SOURCES.get(source.toLowerCase())
    return known ? { label: known, unknown: false } : { label: `Реклама: ${source}`, unknown: true }
  }
  const clickId = CLICK_IDS.find(([key]) => mark(marks, key))
  return clickId ? { label: clickId[1], unknown: false } : null
}

function refererHost(referer: string): string {
  const host = parseUrl(referer)?.hostname.toLowerCase() ?? ''
  return host.replace(/^(www|m|l|lm)\./, '')
}

export function trafficSource(input: { attribution: Marks; pageUrl?: string }): TrafficSource {
  const marks = input.attribution
  const hasMarks = Object.values(marks).some(value => typeof value === 'string' && value.trim() !== '')
  if (!hasMarks) {
    const url = input.pageUrl ? parseUrl(input.pageUrl) : null
    if (!url) {
      return DIRECT
    }
    const query: Marks = {}
    for (const key of ['utm_source', ...CLICK_IDS.map(([id]) => id)] as const) {
      query[key] = url.searchParams.get(key) ?? ''
    }
    return fromMarks(query) ?? DIRECT
  }
  const fromMark = fromMarks(marks)
  if (fromMark) {
    return fromMark
  }
  const host = refererHost(mark(marks, 'referer'))
  return host ? { label: host, unknown: false } : DIRECT
}
