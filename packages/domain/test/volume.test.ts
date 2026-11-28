import { expect, test } from 'vitest'
import { gelSkuOf, volumeFromSku } from '../src/volume.ts'

test.each([
  {
    name: 'DV-1 a single-digit SKU gives 100 ml',
    sku: '2',
    expected: 100,
  },
  {
    name: 'DV-1 a SKU without a leading zero gives 100 ml',
    sku: '210',
    expected: 100,
  },
  {
    name: 'DV-2 one leading zero before a number that has a zero digit inside it means a 5 ml sample',
    sku: '0210',
    expected: 5,
  },
  {
    name: 'DV-2 one leading zero before a single non-zero digit means a 5 ml sample',
    sku: '02',
    expected: 5,
  },
  {
    name: 'DV-3 two leading zeros before a number that has a zero digit inside it mean a 10 ml sample',
    sku: '00309',
    expected: 10,
  },
  {
    name: 'DV-3 two leading zeros before a single non-zero digit mean a 10 ml sample',
    sku: '002',
    expected: 10,
  },
  {
    name: 'DV-6 three leading zeros before a number that has a zero digit inside it mean a 35 ml bottle',
    sku: '000210',
    expected: 35,
  },
  {
    name: 'DV-6 three leading zeros before a single non-zero digit mean a 35 ml bottle',
    sku: '0002',
    expected: 35,
  },
  {
    name: 'DV-7 four leading zeros before a single digit are a set, volume is null',
    sku: '00001',
    expected: null,
  },
  {
    name: 'DV-7 four leading zeros before a longer number are a set, volume is null',
    sku: '000010',
    expected: null,
  },
  {
    name: 'DV-7 a single zero is outside the scheme, volume is null',
    sku: '0',
    expected: null,
  },
  {
    name: 'DV-7 two zeros with nothing after them are outside the scheme, volume is null',
    sku: '00',
    expected: null,
  },
  {
    name: 'DV-7 a non-numeric SKU returns null',
    sku: 'SET-1',
    expected: null,
  },
  {
    name: 'DV-7 digits followed by a letter return null',
    sku: '21a',
    expected: null,
  },
  {
    name: 'DV-7 a leading zero does not rescue digits followed by a letter, returns null',
    sku: '021a',
    expected: null,
  },
  {
    name: 'DV-7 a leading space makes the SKU invalid, returns null',
    sku: ' 210',
    expected: null,
  },
  {
    name: 'DV-7 an empty string returns null',
    sku: '',
    expected: null,
  },
  { name: 'DV-8 G and a number without a leading zero is a 250 ml shower gel', sku: 'G144', expected: 250 },
  { name: 'DV-8 G and a single digit is a 250 ml shower gel', sku: 'G2', expected: 250 },
  { name: 'DV-9 G, one zero and a number is a 30 ml shower gel', sku: 'G0144', expected: 30 },
  { name: 'DV-9 G and two zeros is outside the scheme', sku: 'G00144', expected: null },
  { name: 'DV-9 a lower case g is outside the scheme', sku: 'g144', expected: null },
  { name: 'DV-9 G alone is outside the scheme', sku: 'G', expected: null },
])('$name', ({ sku, expected }) => {
  expect(volumeFromSku(sku)).toBe(expected)
})

test.each([
  { name: 'DV-10 a 100 ml bottle gets the 250 ml gel SKU', sku: '144', expected: 'G144' },
  { name: 'DV-10 a 5 ml sample gets the 30 ml gel SKU', sku: '0144', expected: 'G0144' },
  { name: 'DV-10 a 10 ml sample has no gel', sku: '00144', expected: null },
  { name: 'DV-10 a gel has no gel of its own', sku: 'G144', expected: null },
])('$name', ({ sku, expected }) => {
  expect(gelSkuOf(sku)).toBe(expected)
})
