import { describe, expect, test } from 'vitest'
import { isSaleRunning, openSaleWindow, saleSecondsLeft } from '../src/super-sale-timer.ts'

const NOW = 1000000

describe('openSaleWindow', () => {
  test.each([
    { rule: 'TM-1', stored: null, minutes: 3, endsAt: 1180000, fresh: true },
    { rule: 'TM-1', stored: null, minutes: 60, endsAt: 4600000, fresh: true },
    { rule: 'TM-1', stored: null, minutes: 1, endsAt: 1060000, fresh: true },
    { rule: 'TM-1', stored: NaN, minutes: 3, endsAt: 1180000, fresh: true },
    { rule: 'TM-2', stored: 1060000, minutes: 10, endsAt: 1060000, fresh: false },
    { rule: 'TM-2', stored: 1000001, minutes: 3, endsAt: 1000001, fresh: false },
    { rule: 'TM-2', stored: 9000000, minutes: 3, endsAt: 9000000, fresh: false },
    { rule: 'TM-3', stored: 999999, minutes: 3, endsAt: 1180000, fresh: true },
    { rule: 'TM-3', stored: 1000000, minutes: 3, endsAt: 1180000, fresh: true },
  ])('$rule stored $stored with $minutes minutes gives endsAt $endsAt, fresh $fresh', row => {
    expect(openSaleWindow(row.stored, NOW, row.minutes)).toStrictEqual({ endsAt: row.endsAt, fresh: row.fresh })
  })
})

describe('saleSecondsLeft', () => {
  test.each([
    { endsAt: 1180000, expected: 180 },
    { endsAt: 1179001, expected: 180 },
    { endsAt: 1000000, expected: 0 },
    { endsAt: 1180500, expected: 181 },
    { endsAt: 995000, expected: 0 },
  ])('TM-4 endsAt $endsAt gives $expected seconds', ({ endsAt, expected }) => {
    expect(saleSecondsLeft(endsAt, NOW)).toBe(expected)
  })
})

describe('isSaleRunning', () => {
  test.each([
    { endsAt: 1000001, expected: true },
    { endsAt: 1000000, expected: false },
  ])('TM-5 endsAt $endsAt gives $expected', ({ endsAt, expected }) => {
    expect(isSaleRunning(endsAt, NOW)).toBe(expected)
  })
})
