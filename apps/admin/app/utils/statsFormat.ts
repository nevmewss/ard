import type { StatsValue } from '@limans/contracts/admin-stats'

export function statsSeconds(value: StatsValue | undefined): number | null {
  return value?.medianSeconds ?? null
}

export function formatStatsTime(seconds: number): string {
  const total = Math.round(seconds)
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return minutes ? `${minutes} мин ${String(rest).padStart(2, '0')} с` : `${rest} с`
}

export function formatStatsDay(day: string): string {
  return `${day.slice(8, 10)}.${day.slice(5, 7)}`
}

export function statsToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(new Date())
}

export function shiftStatsDay(day: string, offset: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

export function formatStatsLongDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('ru', { day: 'numeric', month: 'long', timeZone: 'UTC' })
}

export function formatStatsHourRange(hour: string): string {
  return `${hour}:00-${String(Number(hour) + 1).padStart(2, '0')}:00`
}

export function formatStatsMinutes(minutes: number): string {
  return `${String(minutes).replace('.', ',')} м`
}

const NAMED_COLORS = ['var(--ui-primary)', '#2f6fd6', '#d9822b', '#1f9d6b']
// UChart's own cycle (--ui-chart-N) without the slots that repeat the named colors above
const CYCLE_COLORS = ['var(--ui-chart-3)', 'var(--ui-chart-5)', 'var(--ui-chart-6)']

export function statsSiteColor(order: number): string {
  if (order < NAMED_COLORS.length) {
    return NAMED_COLORS[order]!
  }
  const rest = order - NAMED_COLORS.length
  const color = CYCLE_COLORS[rest % CYCLE_COLORS.length]!
  const round = Math.floor(rest / CYCLE_COLORS.length)
  return round ? `color-mix(in oklab, ${color} ${Math.round(100 * 0.65 ** round)}%, var(--ui-bg))` : color
}

export type StatsLine = {
  key: string
  label: string
  color: string
  dashed?: boolean
  seconds: (number | null)[]
}
