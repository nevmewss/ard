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

/** The chosen sites together (all of them without a choice): visits and their median, now and in the period before. */
export type StatsSelection = { current: StatsValue; previous: StatsValue }

type StatsBody = {
  sites: { slug: string; title: string }[]
  current: StatsPeriod
  previous: StatsPeriod
  selected: StatsSelection
}

export type StatsResponse =
  | (StatsBody & { days: StatsPeriodDays })
  | (StatsBody & { date: string })
  // any days from - to, both ends inside, the previous period is as many days right before (owner 09.12)
  | (StatsBody & { range: { from: string; to: string } })
  | { error: 'invalid_request' }
  | { error: 'unauthorized' }
  | { error: 'owners_only' }
  | { error: 'not_found' }
