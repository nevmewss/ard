import { describe, expect, test } from 'vitest'
import { spreadPrices } from '../src/price-spread.ts'

function constant(value: number): () => number {
  return () => value
}

function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

const RUNS = Array.from({ length: 40 }, (_, index) => index + 1)

describe('PS examples', () => {
  test.each([
    { rule: 'PS-2 PS-5', from: 126, to: 129, count: 4, random: 0, expected: [127, 128, 129, 126] },
    { rule: 'PS-5', from: 126, to: 129, count: 4, random: 0.3, expected: [129, 128, 126, 127] },
    { rule: 'PS-2 PS-5', from: 126, to: 129, count: 4, random: 0.999, expected: [126, 127, 128, 129] },
    { rule: 'PS-1 PS-5', from: 126, to: 129, count: 2, random: 0, expected: [127, 128] },
    { rule: 'PS-4', from: 129, to: 126, count: 4, random: 0, expected: [127, 128, 129, 126] },
    { rule: 'PS-3 PS-5', from: 10, to: 12, count: 5, random: 0, expected: [11, 12, 10, 11, 12] },
    { rule: 'PS-3', from: 5, to: 5, count: 3, random: 0.5, expected: [5, 5, 5] },
    { rule: 'PS-1', from: 126, to: 129, count: 0, random: 0.5, expected: [] },
  ])('$rule $from-$to count $count random $random gives $expected', ({ from, to, count, random, expected }) => {
    expect(spreadPrices(from, to, count, constant(random))).toEqual(expected)
  })
})

describe('PS properties', () => {
  test.each(RUNS)('PS-1 seed %i gives exactly count integers inside the range', seed => {
    const result = spreadPrices(126, 140, 9, seeded(seed))
    expect(result).toHaveLength(9)
    expect(result.every(price => Number.isInteger(price) && price >= 126 && price <= 140)).toBe(true)
  })

  test.each(RUNS)('PS-2 seed %i gives all different numbers while the range is not narrower than count', seed => {
    const result = spreadPrices(126, 135, 10, seeded(seed))
    expect(new Set(result).size).toBe(10)
  })

  test.each(RUNS)('PS-3 seed %i gives every price and counts differing by at most one', seed => {
    const result = spreadPrices(10, 13, 11, seeded(seed))
    const counts = [10, 11, 12, 13].map(price => result.filter(value => value === price).length)
    expect(Math.min(...counts)).toBeGreaterThan(0)
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1)
    expect(counts.reduce((sum, value) => sum + value, 0)).toBe(11)
  })

  test.each(RUNS)('PS-4 seed %i gives the same result for swapped edges', seed => {
    expect(spreadPrices(140, 126, 6, seeded(seed))).toEqual(spreadPrices(126, 140, 6, seeded(seed)))
  })

  test('PS-5 a different random gives a different order of the same prices', () => {
    const first = spreadPrices(126, 129, 4, constant(0))
    const second = spreadPrices(126, 129, 4, constant(0.3))
    expect(second).not.toEqual(first)
    expect([...second].sort()).toEqual([...first].sort())
  })
})
