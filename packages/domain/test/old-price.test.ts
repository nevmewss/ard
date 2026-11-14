import { expect, test } from 'vitest'
import { discountPercent, numberFromSku } from '../src/old-price.ts'

test.each([
  { name: 'the share is taken from the old price, not from the new one', price: 182, oldPrice: 308, output: 41 },
  { name: 'a half percent rounds up, it is not dropped', price: 199, oldPrice: 200, output: 1 },
])('OP-1 discountPercent: $name', ({ price, oldPrice, output }) => {
  expect(discountPercent(price, oldPrice)).toBe(output)
})

test('OP-2 an old price below the price gives null, not a negative percent', () => {
  expect(discountPercent(331, 309)).toBeNull()
})

test.each([
  { name: 'a rounding to zero gives null', price: 999, oldPrice: 1000 },
  { name: 'equal prices give null', price: 200, oldPrice: 200 },
])('OP-3 discountPercent: $name', ({ price, oldPrice }) => {
  expect(discountPercent(price, oldPrice)).toBeNull()
})

const skus = Object.freeze(Array.from({ length: 300 }, (_, i) => String(i + 1)))

test('OP-4 a range of one number gives that number', () => {
  expect(numberFromSku('144', 7, 7)).toBe(7)
})

test('OP-4 every result is an integer inside the range', () => {
  for (const sku of skus) {
    const value = numberFromSku(sku, 297, 309)

    expect(Number.isInteger(value)).toBe(true)
    expect(value).toBeGreaterThanOrEqual(297)
    expect(value).toBeLessThanOrEqual(309)
  }
})

test('OP-5 the same sku and range give the same number after other calls in between', () => {
  const first = numberFromSku('144', 0, 999999)
  numberFromSku('50', 0, 999999)

  expect(numberFromSku('144', 0, 999999)).toBe(first)
})

test('OP-6 skus differing only in leading zeros give three different numbers', () => {
  const results = new Set(['144', '0144', '00144'].map(sku => numberFromSku(sku, 0, 999999)))

  expect(results.size).toBe(3)
})

test('OP-7 the numbers of 300 skus cover each of the thirteen numbers of the range, both edges included', () => {
  const results = new Set(skus.map(sku => numberFromSku(sku, 297, 309)))

  expect([...results].sort((a, b) => a - b)).toEqual([297, 298, 299, 300, 301, 302, 303, 304, 305, 306, 307, 308, 309])
})
