import { expect, test } from 'vitest'
import { isLeftLow, leftAdvance, leftResume, leftStart } from '../src/stock-left.ts'
import type { LeftRange, LeftState } from '../src/stock-left.ts'

function fixedRandom(value: number): () => number {
  return () => value
}

function frozenState(state: LeftState): LeftState {
  return Object.freeze({ ...state })
}

function frozenRange(range: LeftRange): LeftRange {
  return Object.freeze([...range]) as LeftRange
}

test('SL-1 leftStart begins at a random number of the range with the term of that number, both range ends reachable', () => {
  expect(leftStart(frozenRange([7, 12]), 1000, fixedRandom(0))).toEqual({
    start: 7,
    current: 7,
    nextStepAt: 21000,
  })
  expect(leftStart(frozenRange([10, 15]), 1000, fixedRandom(0.999))).toEqual({
    start: 15,
    current: 15,
    nextStepAt: 31000,
  })
  expect(leftStart(frozenRange([3, 3]), 1000, fixedRandom(0))).toEqual({
    start: 3,
    current: 3,
    nextStepAt: 61000,
  })
})

test('SL-2 leftAdvance makes one step at nextStepAt or later and returns the same object before it', () => {
  const early = frozenState({ start: 9, current: 5, nextStepAt: 21000 })
  expect(leftAdvance(early, 20999, fixedRandom(0))).toBe(early)

  const due = frozenState({ start: 9, current: 5, nextStepAt: 21000 })
  expect(leftAdvance(due, 21000, fixedRandom(0.999))).toEqual({ start: 9, current: 4, nextStepAt: 51000 })

  const late = frozenState({ start: 9, current: 5, nextStepAt: 21000 })
  expect(leftAdvance(late, 900000, fixedRandom(0))).toEqual({ start: 9, current: 4, nextStepAt: 920000 })

  const atTwo = frozenState({ start: 9, current: 2, nextStepAt: 231000 })
  expect(leftAdvance(atTwo, 231000, fixedRandom(0))).toEqual({ start: 9, current: 1, nextStepAt: 251000 })
})

test('SL-5 isLeftLow is true at three and false at four', () => {
  expect(isLeftLow(3)).toBe(true)
  expect(isLeftLow(4)).toBe(false)
})

test('SL-6 the term after a step depends on the new number, 60s on three, 120s on two, 20-30s otherwise', () => {
  const toThree = frozenState({ start: 9, current: 4, nextStepAt: 51000 })
  expect(leftAdvance(toThree, 51000, fixedRandom(0.999))).toEqual({ start: 9, current: 3, nextStepAt: 111000 })

  const toTwo = frozenState({ start: 9, current: 3, nextStepAt: 111000 })
  expect(leftAdvance(toTwo, 111000, fixedRandom(0))).toEqual({ start: 9, current: 2, nextStepAt: 231000 })

  const otherLow = frozenState({ start: 9, current: 5, nextStepAt: 21000 })
  expect(leftAdvance(otherLow, 21000, fixedRandom(0))).toEqual({ start: 9, current: 4, nextStepAt: 41000 })

  const otherHigh = frozenState({ start: 9, current: 5, nextStepAt: 21000 })
  expect(leftAdvance(otherHigh, 21000, fixedRandom(0.999))).toEqual({ start: 9, current: 4, nextStepAt: 51000 })
})

test('SL-7 leftAdvance at one returns the same object at any now', () => {
  const input = frozenState({ start: 9, current: 1, nextStepAt: 251000 })

  expect(leftAdvance(input, 99999999, fixedRandom(0))).toBe(input)
})

test('SL-8 leftResume renews an elapsed term from now by the term of the current number and keeps start and current', () => {
  const atFive = frozenState({ start: 9, current: 5, nextStepAt: 21000 })
  expect(leftResume(atFive, 21000, fixedRandom(0))).toEqual({ start: 9, current: 5, nextStepAt: 41000 })

  const atThree = frozenState({ start: 9, current: 3, nextStepAt: 21000 })
  expect(leftResume(atThree, 900000, fixedRandom(0.999))).toEqual({ start: 9, current: 3, nextStepAt: 960000 })

  const notYet = frozenState({ start: 9, current: 5, nextStepAt: 21001 })
  expect(leftResume(notYet, 21000, fixedRandom(0))).toBe(notYet)

  const atOne = frozenState({ start: 9, current: 1, nextStepAt: 21000 })
  expect(leftResume(atOne, 900000, fixedRandom(0))).toBe(atOne)
})
