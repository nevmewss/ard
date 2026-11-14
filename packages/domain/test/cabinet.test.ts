import { expect, test } from 'vitest'
import { giftVolume } from '../src/cabinet.ts'

test('CB-9 gift volume is 5 ml up to 500 inclusive, 10 ml up to 900 inclusive, 100 ml above', () => {
  expect(giftVolume(500)).toBe(5)
  expect(giftVolume(500.5)).toBe(10)
  expect(giftVolume(900)).toBe(10)
  expect(giftVolume(900.01)).toBe(100)
})
