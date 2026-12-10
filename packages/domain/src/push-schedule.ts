import { kyivDay } from './cabinet.ts'

export const PUSH_LATE_MS = 15 * 60 * 1000

export type PushTemplateSchedule = {
  id: number
  scheduleKind: 'once' | 'daily' | 'after_consent' | null
  sendAt: Date | null
  dailyTime: string | null
  delayHours: number | null
}

export type PushDevice = { siteId: number; browserId: string; grantedAt: Date }

export type PushMoment = { templateId: number; slot: Date; siteId: number; browserId: string }

// wall clock of Kyiv at this instant read as UTC, minus the instant
function kyivOffsetMs(at: number): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Kyiv',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at)
  const part = (type: string) => Number(parts.find(item => item.type === type)?.value)
  const wall = Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute'), part('second'))
  return wall - Math.floor(at / 1000) * 1000
}

export function kyivInstant(day: string, time: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  const wall = Date.UTC(year!, month! - 1, date!, hour, minute)
  // the offset at the guess can differ from the offset at the answer on the day the clocks change
  const guess = wall - kyivOffsetMs(wall)
  return new Date(wall - kyivOffsetMs(guess))
}

function nextDay(day: string): string {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(Date.UTC(year!, month! - 1, date! + 1)).toISOString().slice(0, 10)
}

function dailyInstants(time: string, from: Date, to: Date): Date[] {
  const instants: Date[] = []
  const last = kyivDay(to)
  for (let day = kyivDay(from); day <= last; day = nextDay(day)) {
    const instant = kyivInstant(day, time)
    if (instant >= from && instant <= to) {
      instants.push(instant)
    }
  }
  return instants
}

export function pushMoments(
  templates: PushTemplateSchedule[],
  devices: PushDevice[],
  from: Date,
  to: Date
): PushMoment[] {
  const moments: PushMoment[] = []
  // a mailing goes to those subscribed by its moment (owner 10.12): one who subscribed at 14:06 waits for the next one
  // instead of getting the 14:00 one in the 15 minutes it may still go (PUSH_LATE_MS)
  const toAll = (templateId: number, slot: Date) => {
    for (const { siteId, browserId, grantedAt } of devices) {
      if (grantedAt <= slot) {
        moments.push({ templateId, slot, siteId, browserId })
      }
    }
  }
  for (const template of templates) {
    switch (template.scheduleKind) {
      case 'once':
        if (template.sendAt && template.sendAt >= from && template.sendAt <= to) {
          toAll(template.id, template.sendAt)
        }
        break
      case 'daily':
        if (template.dailyTime) {
          for (const slot of dailyInstants(template.dailyTime, from, to)) {
            toAll(template.id, slot)
          }
        }
        break
      case 'after_consent':
        if (template.delayHours !== null) {
          for (const { siteId, browserId, grantedAt } of devices) {
            const moment = grantedAt.getTime() + template.delayHours * 60 * 60 * 1000
            if (moment >= from.getTime() && moment <= to.getTime()) {
              moments.push({ templateId: template.id, slot: grantedAt, siteId, browserId })
            }
          }
        }
        break
      case null:
        break
    }
  }
  return moments
}

export function pushDue(templates: PushTemplateSchedule[], devices: PushDevice[], now: Date): PushMoment[] {
  return pushMoments(templates, devices, new Date(now.getTime() - PUSH_LATE_MS), now)
}
