import { expect, test } from 'vitest'
import { cartAgainstStock, skuInFeed, stockStates, stockView } from '../src/stock.ts'
import type { CartItem, StockState, StockView } from '../src/stock.ts'

function freeze<T extends object>(value: T): T {
  return Object.freeze(value)
}

function deepFreeze<T>(value: T): T {
  if (Array.isArray(value)) {
    value.forEach(entry => deepFreeze(entry))
  } else if (value !== null && typeof value === 'object') {
    Object.values(value as Record<string, unknown>).forEach(entry => deepFreeze(entry))
  }
  return Object.freeze(value) as T
}

function makeAvailable(model: string, quantity: number): Record<string, unknown> {
  return { model, quantity, available: true }
}

function makeUnavailable(model: string): Record<string, unknown> {
  return { model, available: false }
}

function item(sku: string, quantity: number): CartItem {
  return freeze({ sku, quantity })
}

// stockView, single sku ('210') against a fixed background of '901' and '902', both always
// shown with cap 5, plus noise records that a wrong parser could crash on or miscount.
const skus210 = freeze(['210', '901', '902'])

function payloadWith210Records(records: unknown[]): unknown {
  return {
    date: '2026-09-10',
    products: deepFreeze([
      null,
      { quantity: 3 },
      { model: '901', quantity: 5, available: true },
      { model: '902', quantity: 5, available: true },
      ...records,
    ]),
  }
}

type Row210 = {
  name: string
  records: unknown[]
  hidden: boolean
  cap?: number
}

test.each<Row210>([
  {
    name: 'ST-3 available false hides the sku even though quantity is a large positive number',
    records: [{ model: '210', quantity: 1000, available: false }],
    hidden: true,
  },
  {
    name: 'ST-3 quantity zero hides the sku even though available is true',
    records: [{ model: '210', quantity: 0, available: true }],
    hidden: true,
  },
  {
    name: 'ST-3 a negative quantity hides the sku with no available field present',
    records: [{ model: '210', quantity: -3 }],
    hidden: true,
  },
  {
    name: 'ST-3 a null quantity is unknown and does not hide the sku by itself',
    records: [{ model: '210', quantity: null, available: true }],
    hidden: false,
  },
  {
    name: 'ST-3 an empty string quantity is unknown and does not hide the sku by itself',
    records: [{ model: '210', quantity: '', available: true }],
    hidden: false,
  },
  {
    name: 'ST-3 a numeric string quantity counts as a real number for availability and the cap',
    records: [{ model: '210', quantity: '7', available: true }],
    hidden: false,
    cap: 7,
  },
  {
    name: 'ST-3 a record with no available field and a positive quantity is treated as available',
    records: [{ model: '210', quantity: 5 }],
    hidden: false,
    cap: 5,
  },
  {
    name: 'ST-2 a model with a trailing space still matches the sku after trimming',
    records: [{ model: '210 ', quantity: 0, available: true }],
    hidden: true,
  },
  {
    name: 'ST-2 a numeric model is coerced to a string before matching',
    records: [{ model: 210, quantity: 0, available: true }],
    hidden: true,
  },
  {
    name: 'ST-2 the sku itself is compared as is, so a model with an extra leading zero does not match',
    records: [{ model: '0210', quantity: 0, available: true }],
    hidden: false,
  },
  {
    name: 'ST-4 an available record outweighs an earlier unavailable record for the same sku',
    records: [
      { model: '210', quantity: 1000, available: false },
      { model: '210', quantity: 3, available: true },
    ],
    hidden: false,
    cap: 3,
  },
  {
    name: 'ST-4 the order of the available and unavailable records does not change the outcome',
    records: [
      { model: '210', quantity: 3, available: true },
      { model: '210', quantity: 1000, available: false },
    ],
    hidden: false,
    cap: 3,
  },
  {
    name: 'ST-7 the cap is the largest quantity among several available records, not the last one',
    records: [
      { model: '210', quantity: 3, available: true },
      { model: '210', quantity: 8, available: true },
      { model: '210', quantity: 5, available: true },
    ],
    hidden: false,
    cap: 8,
  },
  {
    name: 'ST-5 a sku absent from the response is shown with no cap',
    records: [],
    hidden: false,
  },
])('$name', ({ records, hidden, cap }) => {
  const payload = payloadWith210Records(records)
  const result = stockView(skus210, payload)
  expect(result).not.toBeNull()
  if (hidden) {
    expect(result!.hidden).toEqual(['210'])
    expect(result!.caps['210']).toBeUndefined()
  } else {
    expect(result!.hidden).toEqual([])
    if (cap === undefined) {
      expect(result!.caps['210']).toBeUndefined()
    } else {
      expect(result!.caps['210']).toBe(cap)
    }
  }
  expect(result!.caps['901']).toBe(5)
  expect(result!.caps['902']).toBe(5)
})

// stockView, the whole response
const row1Skus = freeze(['1', '2', '3', '4', '5'])
const row1Payload = freeze({
  date: '2026-09-10',
  products: deepFreeze([
    makeAvailable('5', 5),
    makeUnavailable('4'),
    makeAvailable('3', 5),
    makeUnavailable('2'),
    makeAvailable('1', 5),
    ...Array.from({ length: 10 }, (_, i) => makeUnavailable(`x${i + 1}`)),
  ]),
})

const row2Skus = freeze(['1', '2', '3'])
const row2Payload = freeze({
  date: '2026-09-10',
  products: deepFreeze([makeUnavailable('1'), makeUnavailable('2'), makeUnavailable('3')]),
})

const row3Skus = freeze(['1', '2'])
const row3Payload = freeze({
  date: '2026-09-10',
  products: deepFreeze([makeAvailable('x1', 5), makeAvailable('x2', 5)]),
})

test.each<{ name: string; skus: string[]; payload: unknown; expected: StockView }>([
  {
    name: 'ST-5 foreign unavailable records are not hidden and the response order does not matter',
    skus: row1Skus,
    payload: row1Payload,
    expected: { hidden: ['2', '4'], caps: { '1': 5, '3': 5, '5': 5 } },
  },
  {
    name: 'ST-5 when every site sku is unavailable all of them are hidden, no share of hidden turns the view off',
    skus: row2Skus,
    payload: row2Payload,
    expected: { hidden: ['1', '2', '3'], caps: {} },
  },
  {
    name: 'ST-5 no site sku in the response gives an empty view, not null, and foreign records give no caps',
    skus: row3Skus,
    payload: row3Payload,
    expected: { hidden: [], caps: {} },
  },
])('$name', ({ skus, payload, expected }) => {
  const result = stockView(skus, payload)
  expect(result).not.toBeNull()
  expect([...result!.hidden].sort()).toEqual([...expected.hidden].sort())
  expect(result!.caps).toEqual(expected.caps)
})

// stockView, a response there is nothing to take from
const noDataSkus = freeze(['210'])

test.each([
  { name: 'ST-1 a payload that is null gives null', payload: null as unknown },
  { name: 'ST-1 a payload that is a plain string gives null', payload: '<html>' as unknown },
  { name: 'ST-1 an object with no products field gives null', payload: freeze({}) as unknown },
  {
    name: 'ST-1 products that is an object instead of an array gives null',
    payload: freeze({ products: freeze({}) }) as unknown,
  },
  {
    name: 'ST-1 products where no record has a non-empty model gives null',
    payload: deepFreeze({ products: [null, { quantity: 3 }, { model: '  ' }] }) as unknown,
  },
])('$name', ({ payload }) => {
  expect(stockView(noDataSkus, payload)).toBeNull()
})

// cartAgainstStock
test.each([
  {
    name: 'ST-10 quantity above the cap is capped and reported in short, quantity at or below the cap is unchanged',
    items: freeze([item('1', 5), item('2', 1), item('3', 5), item('4', 2), item('5', 2)]),
    view: freeze({ hidden: freeze(['2']), caps: freeze({ '1': 3, '3': 5, '5': 10 }) }) as StockView | null,
    expectedItems: [item('1', 3), item('3', 5), item('4', 2), item('5', 2)],
    expectedShort: { '1': 3 },
    expectedGone: ['2'],
  },
  {
    name: 'ST-9 gone follows the order of items, not the order of hidden in the view',
    items: freeze([item('5', 1), item('2', 1)]),
    view: freeze({ hidden: freeze(['2', '5']), caps: freeze({}) }) as StockView | null,
    expectedItems: [] as CartItem[],
    expectedShort: {},
    expectedGone: ['5', '2'],
  },
  {
    name: 'ST-8 a null view leaves the cart untouched',
    items: freeze([item('1', 5), item('2', 1)]),
    view: null as StockView | null,
    expectedItems: [item('1', 5), item('2', 1)],
    expectedShort: {},
    expectedGone: [] as string[],
  },
])('$name', ({ items, view, expectedItems, expectedShort, expectedGone }) => {
  const result = cartAgainstStock(items, view)
  expect(result.items).toEqual(expectedItems)
  expect(result.short).toEqual(expectedShort)
  expect(result.gone).toEqual(expectedGone)
})

const feedWithZeroPadded = () => ({
  products: [
    { model: '210', quantity: 0, available: false },
    { model: '0210', quantity: 3 },
  ],
})
const feedWithSpaces = () => ({
  products: [
    { model: 210, quantity: 1 },
    { model: ' 0210 ', quantity: 1 },
  ],
})
const feedWithoutModels = () => ({ products: [null, { quantity: 3 }, { model: '  ' }] })

test.each<{ name: string; payload: () => unknown; sku: string; expected: boolean | null }>([
  {
    name: 'ST-11 a sold out record counts as present, the sku is compared exactly',
    payload: feedWithZeroPadded,
    sku: '210',
    expected: true,
  },
  {
    name: 'ST-11 a sku with more leading zeros than any record is absent',
    payload: feedWithZeroPadded,
    sku: '00210',
    expected: false,
  },
  {
    name: 'ST-11 the sku is trimmed and matched against a trimmed model',
    payload: feedWithSpaces,
    sku: ' 0210',
    expected: true,
  },
  {
    name: 'ST-11 a numeric model is matched as a string',
    payload: feedWithSpaces,
    sku: '210',
    expected: true,
  },
  { name: 'ST-11 an empty products array gives null', payload: () => ({ products: [] }), sku: '210', expected: null },
  { name: 'ST-11 records without a usable model give null', payload: feedWithoutModels, sku: '210', expected: null },
  { name: 'ST-11 a payload that is not an object gives null', payload: () => 'oops', sku: '210', expected: null },
])('$name', ({ payload, sku, expected }) => {
  expect(skuInFeed(deepFreeze(payload()), sku)).toBe(expected)
})

// stockStates, single sku ('210') against a fixed background: noise records that give no key
// and one '901' record that is always in stock with 5.
function payloadForStates(records: unknown[]): unknown {
  return {
    date: '2026-10-06',
    products: deepFreeze([
      null,
      { quantity: 3 },
      { model: '  ' },
      { model: '901', quantity: 5, available: true },
      ...records,
    ]),
  }
}

const background901: StockState = { state: 'inStock', quantity: 5 }

test.each<{ name: string; records: unknown[]; expected: Record<string, StockState> }>([
  {
    name: 'ST-13 a quantity given as a string comes back as a number',
    records: [{ model: '210', quantity: '7', available: true }],
    expected: { '210': { state: 'inStock', quantity: 7 }, '901': background901 },
  },
  {
    name: 'ST-13 an available record with a null quantity gives a null quantity',
    records: [{ model: '210', quantity: null, available: true }],
    expected: { '210': { state: 'inStock', quantity: null }, '901': background901 },
  },
  {
    name: 'ST-13 an unavailable record with 1000 before an available one does not lift the quantity',
    records: [
      { model: '210', quantity: 1000, available: false },
      { model: '210', quantity: 3, available: true },
    ],
    expected: { '210': { state: 'inStock', quantity: 3 }, '901': background901 },
  },
  {
    name: 'ST-13 an unavailable record with 1000 after an available one does not lift the quantity',
    records: [
      { model: '210', quantity: 3, available: true },
      { model: '210', quantity: 1000, available: false },
    ],
    expected: { '210': { state: 'inStock', quantity: 3 }, '901': background901 },
  },
  {
    name: 'ST-13 the largest quantity among several available records wins, not the last one',
    records: [
      { model: '210', quantity: 3, available: true },
      { model: '210', quantity: 8, available: true },
      { model: '210', quantity: 5, available: true },
    ],
    expected: { '210': { state: 'inStock', quantity: 8 }, '901': background901 },
  },
  {
    name: 'ST-13 the zero of the first record does not become the quantity when the other record has none',
    records: [
      { model: '210', quantity: 0, available: true },
      { model: '210', quantity: null, available: true },
    ],
    expected: { '210': { state: 'inStock', quantity: null }, '901': background901 },
  },
  {
    name: 'ST-14 a negative quantity with no available field is out, with no quantity key',
    records: [{ model: '210', quantity: -3 }],
    expected: { '210': { state: 'out' }, '901': background901 },
  },
  {
    name: 'ST-14 a zero quantity beats available false: out, not disabled',
    records: [{ model: '210', quantity: 0, available: false }],
    expected: { '210': { state: 'out' }, '901': background901 },
  },
  {
    name: 'ST-14 available false with a string quantity is disabled with the number',
    records: [{ model: '210', quantity: '12', available: false }],
    expected: { '210': { state: 'disabled', quantity: 12 }, '901': background901 },
  },
  {
    name: 'ST-14 available false with a null quantity is disabled with a null quantity',
    records: [{ model: '210', quantity: null, available: false }],
    expected: { '210': { state: 'disabled', quantity: null }, '901': background901 },
  },
  {
    name: 'ST-14 available false with an empty string quantity is unknown, not zero',
    records: [{ model: '210', quantity: '', available: false }],
    expected: { '210': { state: 'disabled', quantity: null }, '901': background901 },
  },
  {
    name: 'ST-14 a zero record and a disabled record with stock give disabled with that stock',
    records: [
      { model: '210', quantity: 0, available: true },
      { model: '210', quantity: 5, available: false },
    ],
    expected: { '210': { state: 'disabled', quantity: 5 }, '901': background901 },
  },
  {
    name: 'ST-14 a zero record and a disabled record with no number give out, zero is the only finite number',
    records: [
      { model: '210', quantity: 0, available: true },
      { model: '210', quantity: null, available: false },
    ],
    expected: { '210': { state: 'out' }, '901': background901 },
  },
  {
    name: 'ST-14 differently written models fold under one key and the largest quantity wins',
    records: [
      { model: '210', quantity: 5, available: false },
      { model: '210 ', quantity: 9, available: false },
      { model: 210, quantity: 3, available: false },
    ],
    expected: { '210': { state: 'disabled', quantity: 9 }, '901': background901 },
  },
  {
    name: 'ST-12 a model with a trailing space gives the trimmed key only',
    records: [{ model: '210 ', quantity: 0, available: true }],
    expected: { '210': { state: 'out' }, '901': background901 },
  },
  {
    name: 'ST-12 a numeric model gives a string key',
    records: [{ model: 210, quantity: 4 }],
    expected: { '210': { state: 'inStock', quantity: 4 }, '901': background901 },
  },
  {
    name: 'ST-12 a model with a leading zero is a different key and gives no key 210',
    records: [{ model: '0210', quantity: 0, available: true }],
    expected: { '0210': { state: 'out' }, '901': background901 },
  },
])('$name', ({ records, expected }) => {
  expect(stockStates(payloadForStates(records))).toStrictEqual(expected)
})

test.each([
  { name: 'ST-12 a payload that is null gives null', payload: null as unknown },
  { name: 'ST-12 a payload that is a plain string gives null', payload: '<html>' as unknown },
  { name: 'ST-12 an object with no products field gives null', payload: freeze({}) as unknown },
  {
    name: 'ST-12 products that is an object instead of an array gives null',
    payload: freeze({ products: freeze({}) }) as unknown,
  },
  {
    name: 'ST-12 products where no record has a non-empty model gives null',
    payload: deepFreeze({ products: [null, { quantity: 3 }, { model: '  ' }] }) as unknown,
  },
])('$name', ({ payload }) => {
  expect(stockStates(payload)).toBeNull()
})

test('ST-12 the payload is left exactly as it was after the call', () => {
  const payload = {
    products: [
      null,
      { quantity: 3 },
      { model: '210', quantity: '7', available: true },
      { model: '210 ', quantity: 1000, available: false },
      { model: 210, quantity: 0 },
    ],
  }
  const before = JSON.stringify(payload)
  expect(stockStates(payload)).not.toBeNull()
  expect(JSON.stringify(payload)).toBe(before)
  expect(payload.products[2]).toEqual({ model: '210', quantity: '7', available: true })
})
