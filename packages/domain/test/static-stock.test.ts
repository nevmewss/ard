import { expect, test } from 'vitest'
import { STATIC_STOCK_MAX, STATIC_STOCK_MIN, staticStock } from '../src/stock.ts'

test('ST-15 the static stock of a SKU is the same every time and stays within its bounds', () => {
  const skus = Array.from({ length: 500 }, (_, index) => `G${index + 1}`)
  const values = skus.map(staticStock)
  expect(skus.map(staticStock)).toEqual(values)
  expect(values.every(value => Number.isInteger(value) && value >= STATIC_STOCK_MIN && value <= STATIC_STOCK_MAX)).toBe(
    true
  )
  expect(new Set(values).size).toBeGreaterThan(40)
})
