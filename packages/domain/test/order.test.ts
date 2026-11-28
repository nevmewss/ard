import { expect, test } from 'vitest'
import { orderRequestSchema } from '../src/order.ts'
import type { OrderRequest } from '../src/order.ts'

function deepFreeze<T>(value: T): T {
  if (Array.isArray(value)) {
    value.forEach(entry => deepFreeze(entry))
  } else if (value !== null && typeof value === 'object') {
    Object.values(value as Record<string, unknown>).forEach(entry => deepFreeze(entry))
  }
  return Object.freeze(value) as T
}

function baseOrderBody(): Record<string, unknown> {
  return {
    attemptId: '3f6c2a9e-8b1d-4c7a-9e2f-5d4b8a1c0e7f',
    customer: { name: 'Олена', surname: 'Коваль', phone: '+38 (063) 581-84-20' },
    delivery: { area: 'Київська', city: 'Київ', warehouse: 'Відділення №1', comment: '' },
    lines: [{ sku: '210', quantity: 1 }],
    prize: null,
    premiumSet: false,
    fop: false,
    paymentScreenshot: null,
    expectedTotal: 218,
    pageUrl: 'https://shop.example/catalog/women',
    attribution: { utm_source: 'fb' },
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function deepMerge(base: Record<string, unknown>, overrides: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = { ...base }
  for (const key of Object.keys(overrides)) {
    const value = overrides[key]
    const current = result[key]
    result[key] = isPlainObject(value) && isPlainObject(current) ? deepMerge(current, value) : value
  }
  return result
}

function orderBody(overrides: Record<string, unknown>): Record<string, unknown> {
  return deepFreeze(deepMerge(baseOrderBody(), overrides))
}

function getPath(value: unknown, path: (string | number)[]): unknown {
  return path.reduce<unknown>((acc, key) => {
    if (acc === null || acc === undefined) {
      return undefined
    }
    return (acc as Record<string | number, unknown>)[key]
  }, value)
}

test('OR-1 the base request body passes with the phone normalized to digits and everything else unchanged', () => {
  const body = deepFreeze(baseOrderBody())

  const result = orderRequestSchema.safeParse(body)

  expect(result.success).toBe(true)
  if (result.success) {
    const expected: OrderRequest = {
      attemptId: '3f6c2a9e-8b1d-4c7a-9e2f-5d4b8a1c0e7f',
      customer: { name: 'Олена', surname: 'Коваль', phone: '0635818420' },
      delivery: { area: 'Київська', city: 'Київ', warehouse: 'Відділення №1', comment: '' },
      lines: [{ sku: '210', quantity: 1 }],
      prize: null,
      certificate: false,
      premiumSet: false,
      fop: false,
      paymentScreenshot: null,
      expectedTotal: 218,
      pageUrl: 'https://shop.example/catalog/women',
      attribution: { utm_source: 'fb' },
      browserId: null,
    }
    expect(result.data).toEqual(expected)
  }
})

type ErrorRow = {
  name: string
  overrides: Record<string, unknown>
  path: (string | number)[]
}

test.each<ErrorRow>([
  {
    name: 'OR-2 an attemptId that is not a uuid at all fails',
    overrides: { attemptId: 'abc' },
    path: ['attemptId'],
  },
  {
    name: 'OR-2 an attemptId shaped like the old opencart order code fails because it is not a uuid',
    overrides: { attemptId: 'BP-LX3K9Q-7F2KA' },
    path: ['attemptId'],
  },
  {
    name: 'OR-3 customer.surname made of only spaces fails once trimmed to empty',
    overrides: { customer: { surname: '   ' } },
    path: ['customer', 'surname'],
  },
  {
    name: 'OR-3 customer.name longer than 32 characters after trimming fails',
    overrides: { customer: { name: 'О'.repeat(33) } },
    path: ['customer', 'name'],
  },
  {
    name: 'OR-4 a phone missing digits fails isValidPhone',
    overrides: { customer: { phone: '+38 (063) 581-84' } },
    path: ['customer', 'phone'],
  },
  {
    name: 'OR-5 delivery.city made of only spaces fails once trimmed to empty',
    overrides: { delivery: { city: '  ' } },
    path: ['delivery', 'city'],
  },
  {
    name: 'OR-5 delivery.city longer than 200 characters fails',
    overrides: { delivery: { city: 'К'.repeat(201) } },
    path: ['delivery', 'city'],
  },
  {
    name: 'OR-5 delivery.warehouse made of only spaces fails once trimmed to empty',
    overrides: { delivery: { warehouse: '  ' } },
    path: ['delivery', 'warehouse'],
  },
  {
    name: 'OR-6 delivery.comment longer than 1000 characters fails',
    overrides: { delivery: { comment: 'x'.repeat(1001) } },
    path: ['delivery', 'comment'],
  },
  {
    name: 'OR-7 an empty lines array fails the minimum of one line',
    overrides: { lines: [] },
    path: ['lines'],
  },
  {
    name: 'OR-7 51 lines with distinct skus fails the maximum of 50 lines',
    overrides: { lines: Array.from({ length: 51 }, (_, i) => ({ sku: String(i + 1), quantity: 1 })) },
    path: ['lines'],
  },
  {
    name: 'OR-7 a line sku made of only spaces fails once trimmed to empty',
    overrides: { lines: [{ sku: '  ', quantity: 1 }] },
    path: ['lines', 0, 'sku'],
  },
  {
    name: 'OR-7 two lines whose skus are the same only before trimming fail as a duplicate',
    overrides: {
      lines: [
        { sku: '210', quantity: 1 },
        { sku: ' 210', quantity: 1 },
      ],
    },
    path: ['lines'],
  },
  {
    name: 'OR-7 a line quantity of zero fails the minimum of one',
    overrides: { lines: [{ sku: '210', quantity: 0 }] },
    path: ['lines', 0, 'quantity'],
  },
  {
    name: 'OR-7 a fractional line quantity fails the integer check',
    overrides: { lines: [{ sku: '210', quantity: 1.5 }] },
    path: ['lines', 0, 'quantity'],
  },
  {
    name: 'OR-7 a line quantity above 100000 fails the maximum',
    overrides: { lines: [{ sku: '210', quantity: 100001 }] },
    path: ['lines', 0, 'quantity'],
  },
  {
    name: 'OR-9 a prize value of 10 fails because only 5 or null are allowed',
    overrides: { prize: '10' },
    path: ['prize'],
  },
  {
    name: 'OR-10 with fop a paymentScreenshot that is a png data url fails the jpeg format check',
    overrides: { fop: true, paymentScreenshot: 'data:image/png;base64,iVBORw0K' },
    path: ['paymentScreenshot'],
  },
  {
    name: 'OR-10 with fop a paymentScreenshot longer than 3000000 characters fails',
    overrides: { fop: true, paymentScreenshot: 'data:image/jpeg;base64,' + 'A'.repeat(2999980) },
    path: ['paymentScreenshot'],
  },
  {
    name: 'OR-11 a negative expectedTotal fails',
    overrides: { expectedTotal: -1 },
    path: ['expectedTotal'],
  },
  {
    name: 'OR-11 an expectedTotal sent as a numeric string fails',
    overrides: { expectedTotal: '218' },
    path: ['expectedTotal'],
  },
  {
    name: 'OR-11 a fractional expectedTotal fails',
    overrides: { expectedTotal: 218.5 },
    path: ['expectedTotal'],
  },
])('$name', ({ overrides, path }) => {
  const result = orderRequestSchema.safeParse(orderBody(overrides))

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error.issues.map(issue => issue.path)).toContainEqual(path)
  }
})

const longReferer = 'https://google.com/' + 'a'.repeat(600)
const longPageUrl = 'a'.repeat(2001)

type SuccessRow = {
  name: string
  overrides: Record<string, unknown>
  path: (string | number)[]
  expected: unknown
}

test.each<SuccessRow>([
  {
    name: 'OR-3 customer.name is trimmed and the trimmed content is kept',
    overrides: { customer: { name: ' Олена ' } },
    path: ['customer', 'name'],
    expected: 'Олена',
  },
  {
    name: 'OR-5 delivery.area is allowed to be an empty string',
    overrides: { delivery: { area: '' } },
    path: ['delivery', 'area'],
    expected: '',
  },
  {
    name: 'OR-7 a line sku is trimmed before it reaches the output',
    overrides: { lines: [{ sku: ' 210 ', quantity: 2 }] },
    path: ['lines'],
    expected: [{ sku: '210', quantity: 2 }],
  },
  {
    name: 'OR-8 a price field on a line is dropped and only sku and quantity survive',
    overrides: { lines: [{ sku: '210', quantity: 1, price: 1 }], total: 1 },
    path: ['lines'],
    expected: [{ sku: '210', quantity: 1 }],
  },
  {
    name: 'OR-8 an unknown top-level total field is dropped from the parsed body',
    overrides: { lines: [{ sku: '210', quantity: 1, price: 1 }], total: 1 },
    path: ['total'],
    expected: undefined,
  },
  {
    name: 'OR-9 a prize value of 5 is accepted',
    overrides: { prize: '5' },
    path: ['prize'],
    expected: '5',
  },
  {
    name: 'OR-10 with fop a valid jpeg paymentScreenshot passes through unchanged',
    overrides: { fop: true, paymentScreenshot: 'data:image/jpeg;base64,/9j/4AAQ' },
    path: ['paymentScreenshot'],
    expected: 'data:image/jpeg;base64,/9j/4AAQ',
  },
  {
    name: 'OR-10 with fop a null paymentScreenshot is accepted',
    overrides: { fop: true, paymentScreenshot: null },
    path: ['paymentScreenshot'],
    expected: null,
  },
  {
    name: 'OR-10 with fop an empty string paymentScreenshot becomes null',
    overrides: { fop: true, paymentScreenshot: '' },
    path: ['paymentScreenshot'],
    expected: null,
  },
  {
    name: 'OR-10 without fop a paymentScreenshot is reset to null regardless of its format',
    overrides: { fop: false, paymentScreenshot: 'data:image/png;base64,iVBORw0K' },
    path: ['paymentScreenshot'],
    expected: null,
  },
  {
    name: 'OR-12 attribution keeps only known keys and drops empty and non-string values',
    overrides: { attribution: { utm_source: ' fb ', evil: 'x', gclid: '', fbclid: 5 } },
    path: ['attribution'],
    expected: { utm_source: 'fb' },
  },
  {
    name: 'OR-12 an attribution value longer than 500 characters is cut to the first 500',
    overrides: { attribution: { referer: longReferer } },
    path: ['attribution', 'referer'],
    expected: longReferer.slice(0, 500),
  },
  {
    name: 'OR-12 a non-object attribution becomes an empty object',
    overrides: { attribution: 'fb' },
    path: ['attribution'],
    expected: {},
  },
  {
    name: 'OR-12 a null attribution becomes an empty object',
    overrides: { attribution: null },
    path: ['attribution'],
    expected: {},
  },
  {
    name: 'OR-13 a non-string pageUrl becomes an empty string',
    overrides: { pageUrl: 5 },
    path: ['pageUrl'],
    expected: '',
  },
  {
    name: 'OR-13 a pageUrl longer than 2000 characters is cut to the first 2000',
    overrides: { pageUrl: longPageUrl },
    path: ['pageUrl'],
    expected: longPageUrl.slice(0, 2000),
  },
])('$name', ({ overrides, path, expected }) => {
  const result = orderRequestSchema.safeParse(orderBody(overrides))

  expect(result.success).toBe(true)
  if (result.success) {
    expect(getPath(result.data, path)).toEqual(expected)
  }
})

test('OR-14 fields absent from the body all fall back to their defaults', () => {
  const body = deepFreeze({
    attemptId: '3f6c2a9e-8b1d-4c7a-9e2f-5d4b8a1c0e7f',
    customer: { name: 'Олена', surname: 'Коваль', phone: '+38 (063) 581-84-20' },
    delivery: { city: 'Київ', warehouse: 'Відділення №1' },
    lines: [{ sku: '210', quantity: 1 }],
    expectedTotal: 218,
  })

  const result = orderRequestSchema.safeParse(body)

  expect(result.success).toBe(true)
  if (result.success) {
    expect(result.data.delivery.area).toBe('')
    expect(result.data.delivery.comment).toBe('')
    expect(result.data.prize).toBeNull()
    expect(result.data.premiumSet).toBe(false)
    expect(result.data.fop).toBe(false)
    expect(result.data.paymentScreenshot).toBeNull()
    expect(result.data.pageUrl).toBe('')
    expect(result.data.attribution).toEqual({})
  }
})

test.each([
  {
    name: 'OR-16 sale true stays on the line in the parsed result',
    lines: [{ sku: '210', quantity: 1, sale: true }],
    expected: [{ sku: '210', quantity: 1, sale: true }],
  },
  {
    name: 'OR-16 sale false is dropped, the line has no sale key',
    lines: [{ sku: '210', quantity: 1, sale: false }],
    expected: [{ sku: '210', quantity: 1 }],
  },
])('$name', ({ lines, expected }) => {
  const result = orderRequestSchema.safeParse(orderBody({ lines }))

  expect(result.success).toBe(true)
  if (result.success) {
    expect(result.data.lines).toStrictEqual(expected)
  }
})

test.each([
  {
    name: 'OR-16 a string sale fails at lines.0.sale',
    lines: [{ sku: '210', quantity: 1, sale: 'true' }],
    path: ['lines', 0, 'sale'],
  },
  {
    name: 'OR-16 a null sale fails at lines.0.sale',
    lines: [{ sku: '210', quantity: 1, sale: null }],
    path: ['lines', 0, 'sale'],
  },
  {
    name: 'OR-16 a repeated sku fails at lines even when one of the two lines has sale true',
    lines: [
      { sku: '210', quantity: 1, sale: true },
      { sku: '210', quantity: 1 },
    ],
    path: ['lines'],
  },
])('$name', ({ lines, path }) => {
  const result = orderRequestSchema.safeParse(orderBody({ lines }))

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error.issues.map(issue => issue.path)).toContainEqual(path)
  }
})

test('CT-9 a body without certificate parses with certificate false', () => {
  const result = orderRequestSchema.safeParse(orderBody({}))

  expect(result.success).toBe(true)
  if (result.success) {
    expect(result.data.certificate).toBe(false)
  }
})

test('CT-9 certificate true passes through as true', () => {
  const result = orderRequestSchema.safeParse(orderBody({ certificate: true }))

  expect(result.success).toBe(true)
  if (result.success) {
    expect(result.data.certificate).toBe(true)
  }
})

test.each([
  { name: 'a string', certificate: 'true' },
  { name: 'a number', certificate: 1 },
  { name: 'null', certificate: null },
])('CT-9 a certificate that is $name fails at certificate', ({ certificate }) => {
  const result = orderRequestSchema.safeParse(orderBody({ certificate }))

  expect(result.success).toBe(false)
  if (!result.success) {
    expect(result.error.issues.map(issue => issue.path)).toContainEqual(['certificate'])
  }
})

test('OR-17 a body with a push token and fromApp keeps both, a body of the old form has neither key in the parsed result', () => {
  const token = 'aZ09-_'.repeat(7) + 'a'
  const withPush = orderRequestSchema.safeParse(orderBody({ pushToken: token, fromApp: true }))
  const old = orderRequestSchema.safeParse(orderBody({}))

  expect(withPush.success).toBe(true)
  if (withPush.success) {
    expect(withPush.data.pushToken).toBe(token)
    expect(withPush.data.fromApp).toBe(true)
  }
  expect(old.success).toBe(true)
  if (old.success) {
    expect('pushToken' in old.data).toBe(false)
    expect('fromApp' in old.data).toBe(false)
  }
})

test('OR-17 a token that is not 43 base64url characters fails at pushToken and a fromApp that is not a boolean fails at fromApp', () => {
  const failedPaths = (body: Record<string, unknown>) => {
    const result = orderRequestSchema.safeParse(orderBody(body))
    return result.success ? null : result.error.issues.map(issue => issue.path)
  }

  expect(failedPaths({ pushToken: 'a'.repeat(42) })).toContainEqual(['pushToken'])
  expect(failedPaths({ pushToken: 'a'.repeat(44) })).toContainEqual(['pushToken'])
  expect(failedPaths({ pushToken: 'a'.repeat(42) + '+' })).toContainEqual(['pushToken'])
  expect(failedPaths({ pushToken: null })).toContainEqual(['pushToken'])
  expect(failedPaths({ pushToken: 12 })).toContainEqual(['pushToken'])
  expect(failedPaths({ fromApp: 'true' })).toContainEqual(['fromApp'])
  expect(failedPaths({ fromApp: null })).toContainEqual(['fromApp'])
})
