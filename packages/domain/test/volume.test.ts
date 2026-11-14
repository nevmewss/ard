import { expect, test } from 'vitest'
import { volumeFromSku } from '../src/volume.ts'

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
])('$name', ({ sku, expected }) => {
  expect(volumeFromSku(sku)).toBe(expected)
})
