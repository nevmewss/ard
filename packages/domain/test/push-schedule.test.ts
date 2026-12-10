import { expect, test } from 'vitest'
import { pushDue, type PushDevice, type PushTemplateSchedule } from '../src/push-schedule.ts'

const template = (fields: Partial<PushTemplateSchedule>): PushTemplateSchedule => ({
  id: 1,
  scheduleKind: null,
  sendAt: null,
  dailyTime: null,
  delayHours: null,
  ...fields,
})

const device = (browserId: string, grantedAt: string): PushDevice => ({
  siteId: 1,
  browserId,
  grantedAt: new Date(grantedAt),
})

// 10.12 14:00 Kyiv is 12:00 UTC
const before = device('before', '2026-12-10T11:30:00Z')
const atSlot = device('at-slot', '2026-12-10T12:00:00Z')
const after = device('after', '2026-12-10T12:06:14Z')
const at = new Date('2026-12-10T12:07:02Z')

test('PS-13 a daily mailing at 14:00 goes to those subscribed by 14:00, not to the one subscribed at 14:06', () => {
  const due = pushDue([template({ scheduleKind: 'daily', dailyTime: '14:00' })], [before, atSlot, after], at)
  expect(due.map(moment => moment.browserId)).toEqual(['before', 'at-slot'])
})

test('PS-13 a once mailing goes to those subscribed by its moment only', () => {
  const sendAt = new Date('2026-12-10T12:00:00Z')
  const due = pushDue([template({ scheduleKind: 'once', sendAt })], [before, after], at)
  expect(due.map(moment => moment.browserId)).toEqual(['before'])
})

test('PS-13 the next day the one subscribed late gets the daily mailing', () => {
  const due = pushDue(
    [template({ scheduleKind: 'daily', dailyTime: '14:00' })],
    [after],
    new Date('2026-12-11T12:01:00Z')
  )
  expect(due.map(moment => moment.browserId)).toEqual(['after'])
})

test('PS-13 "after consent" still counts from the subscription itself', () => {
  const due = pushDue(
    [template({ scheduleKind: 'after_consent', delayHours: 1 })],
    [after],
    new Date('2026-12-10T13:07:00Z')
  )
  expect(due).toEqual([{ templateId: 1, slot: after.grantedAt, siteId: 1, browserId: 'after' }])
})
