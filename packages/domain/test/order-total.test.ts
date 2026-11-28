import { expect, test } from 'vitest'
import * as orderTotalModule from '../src/order-total.ts'
import type { OrderTotal, OrderTotalInput } from '../src/order-total.ts'

const { PREMIUM_SET, PRIZE_PRICE, certificateLine, orderTotal } = orderTotalModule

function freeze<T extends object>(value: T): T {
  return Object.freeze(value)
}

function line(price: number, quantity: number): { price: number; quantity: number } {
  return freeze({ price, quantity })
}

function orderInput(
  lines: { price: number; quantity: number }[],
  prize: boolean,
  premiumSet: boolean,
  fop: boolean,
  premiumSetPrice = 129,
  rates: [number, number, number, number] = [11, 11, 23, 7]
): OrderTotalInput {
  const [bottleFee, sprayFee, packingFee, fopDiscountPercent] = rates
  return freeze({
    lines: freeze(lines),
    prize,
    premiumSet,
    premiumSetPrice,
    bottleFee,
    sprayFee,
    packingFee,
    fopDiscountPercent,
    fop,
  })
}

test('OT-1 PREMIUM_SET is only the gateway code and PRIZE_PRICE is one', () => {
  expect(PREMIUM_SET).toEqual({ sku: 'PREMIUM-SET' })
  expect(PRIZE_PRICE).toBe(1)
})

test('OT-1 the fee and discount constants are gone, the rates come only from the input', () => {
  expect('ORDER_FEES' in orderTotalModule).toBe(false)
  expect('FOP_DISCOUNT_PERCENT' in orderTotalModule).toBe(false)
})

type ExampleRow = {
  name: string
  input: OrderTotalInput
  expected: OrderTotal
}

test.each<ExampleRow>([
  {
    name: 'OT-2 products and units sum across differently priced lines, packing is charged once and the discount base rounds down without fop',
    input: orderInput([line(173, 2), line(99, 3)], false, false, false),
    expected: {
      products: 643,
      units: 5,
      feeUnits: 5,
      bottle: 55,
      spray: 55,
      packing: 23,
      premiumSet: 0,
      prize: 0,
      subtotal: 776,
      fopDiscountAvailable: 54,
      fopDiscount: 0,
      total: 776,
    },
  },
  {
    name: 'OT-5 the premium set adds to subtotal but not to units or fees, and its own fee counts toward the discount base',
    input: orderInput([line(173, 1)], false, true, false),
    expected: {
      products: 173,
      units: 1,
      feeUnits: 1,
      bottle: 11,
      spray: 11,
      packing: 23,
      premiumSet: 129,
      prize: 0,
      subtotal: 347,
      fopDiscountAvailable: 24,
      fopDiscount: 0,
      total: 347,
    },
  },
  {
    name: 'OT-8 fop true makes fopDiscount equal fopDiscountAvailable and total is subtotal minus that discount',
    input: orderInput([line(173, 1)], false, false, true),
    expected: {
      products: 173,
      units: 1,
      feeUnits: 1,
      bottle: 11,
      spray: 11,
      packing: 23,
      premiumSet: 0,
      prize: 0,
      subtotal: 218,
      fopDiscountAvailable: 15,
      fopDiscount: 15,
      total: 203,
    },
  },
  {
    name: 'OT-5 the premium set takes its price from premiumSetPrice, and that price enters the discount base',
    input: orderInput([line(173, 1)], false, true, true, 135),
    expected: {
      products: 173,
      units: 1,
      feeUnits: 1,
      bottle: 11,
      spray: 11,
      packing: 23,
      premiumSet: 135,
      prize: 0,
      subtotal: 353,
      fopDiscountAvailable: 25,
      fopDiscount: 25,
      total: 328,
    },
  },
  {
    name: 'OT-3 each rate feeds only its own field and OT-7 takes the percent from the input',
    input: orderInput([line(173, 2), line(99, 3)], false, false, false, 129, [12, 13, 25, 10]),
    expected: {
      products: 643,
      units: 5,
      feeUnits: 5,
      bottle: 60,
      spray: 65,
      packing: 25,
      premiumSet: 0,
      prize: 0,
      subtotal: 793,
      fopDiscountAvailable: 79,
      fopDiscount: 0,
      total: 793,
    },
  },
  {
    name: 'OT-7 the exact half rounds up at 29 percent where multiplying by the fraction gives 14',
    input: orderInput([line(5, 1)], false, false, true, 135, [11, 11, 23, 29]),
    expected: {
      products: 5,
      units: 1,
      feeUnits: 1,
      bottle: 11,
      spray: 11,
      packing: 23,
      premiumSet: 0,
      prize: 0,
      subtotal: 50,
      fopDiscountAvailable: 15,
      fopDiscount: 15,
      total: 35,
    },
  },
  {
    name: 'OT-7 the exact half rounds up at 25 percent where dividing first gives 14',
    input: orderInput([line(13, 1)], false, false, true, 135, [11, 11, 23, 25]),
    expected: {
      products: 13,
      units: 1,
      feeUnits: 1,
      bottle: 11,
      spray: 11,
      packing: 23,
      premiumSet: 0,
      prize: 0,
      subtotal: 58,
      fopDiscountAvailable: 15,
      fopDiscount: 15,
      total: 43,
    },
  },
  {
    name: 'OT-4 the prize adds to subtotal but not to units or fees, and the discount base rounds half up',
    input: orderInput([line(104, 1)], true, false, true),
    expected: {
      products: 104,
      units: 1,
      feeUnits: 1,
      bottle: 11,
      spray: 11,
      packing: 23,
      premiumSet: 0,
      prize: 1,
      subtotal: 150,
      fopDiscountAvailable: 11,
      fopDiscount: 11,
      total: 139,
    },
  },
  {
    name: 'OT-7 fopDiscountAvailable is zero when units is zero even with prize, premium set and fop all set',
    input: orderInput([], true, true, true),
    expected: {
      products: 0,
      units: 0,
      feeUnits: 0,
      bottle: 0,
      spray: 0,
      packing: 0,
      premiumSet: 129,
      prize: 1,
      subtotal: 130,
      fopDiscountAvailable: 0,
      fopDiscount: 0,
      total: 130,
    },
  },
])('$name', ({ input, expected }) => {
  expect(orderTotal(input)).toEqual(expected)
})

test('CT-9 the certificate line is the code LOTOS-CERT-600 with its title and the price 0', () => {
  expect(certificateLine()).toEqual({
    sku: 'LOTOS-CERT-600',
    title: 'Сертифікат харчування 600 грн',
    price: 0,
  })
})

test('CT-7 the order total is the same with and without the certificate, fop discount included', () => {
  const plain = orderTotal(orderInput([line(173, 2), line(99, 3)], true, false, true))
  const withCertificate = orderTotal({
    ...orderInput([line(173, 2), line(99, 3)], true, false, true),
    certificate: true,
  } as OrderTotalInput)

  expect(withCertificate).toEqual(plain)
  expect(plain).toEqual({
    products: 643,
    units: 5,
    feeUnits: 5,
    bottle: 55,
    spray: 55,
    packing: 23,
    premiumSet: 0,
    prize: 1,
    subtotal: 777,
    fopDiscountAvailable: 54,
    fopDiscount: 54,
    total: 723,
  })
})
