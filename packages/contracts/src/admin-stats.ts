export type StatsPeriodDays = 7 | 30 | 90

export type StatsValue = {
  visits: number
  medianSeconds: number | null
}

export type StatsDay = {
  // a date, or in a day response the hour '00'-'23'
  day: string
  all: StatsValue
  sites: Record<string, StatsValue>
}

export type StatsPeriod = {
  from: string
  to: string
  all: StatsValue
  sites: Record<string, StatsValue>
  days: StatsDay[]
}

export type StatsResponse =
  | {
      days: StatsPeriodDays
      sites: { slug: string; title: string }[]
      current: StatsPeriod
      previous: StatsPeriod
    }
  | {
      date: string
      sites: { slug: string; title: string }[]
      current: StatsPeriod
      previous: StatsPeriod
    }
  | { error: 'invalid_request' }
  | { error: 'unauthorized' }
  | { error: 'owners_only' }
  | { error: 'not_found' }
