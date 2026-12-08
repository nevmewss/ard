export const PREMIUM_SET = { sku: 'PREMIUM-SET' } as const
export const PRIZE_PRICE = 1
export const MIN_ORDER_PRODUCTS = 100
export const FEE_FREE_SECTION = 'sets'

export function prizeLine(prize: string) {
  return { sku: `WHEEL-PRIZE-${prize}ML`, title: `Флакон ${prize} мл (приз з гри)`, price: PRIZE_PRICE }
}

export function certificateLine() {
  return { sku: 'LOTOS-CERT-600', title: 'Сертифікат харчування 600 грн', price: 0 }
}

export type OrderTotalInput = {
  lines: { price: number; quantity: number; feeFree?: boolean }[]
  // a 1 UAH bottle (game, cabinet, push), or how many of them: a gift push may give several
  prize: boolean | number
  premiumSet: boolean
  premiumSetPrice: number
  bottleFee: number
  sprayFee: number
  packingFee: number
  fopDiscountPercent: number
  fop: boolean
}

export type OrderRates = Pick<
  OrderTotalInput,
  'premiumSetPrice' | 'bottleFee' | 'sprayFee' | 'packingFee' | 'fopDiscountPercent'
>

export type OrderTotal = {
  products: number
  units: number
  feeUnits: number
  bottle: number
  spray: number
  packing: number
  premiumSet: number
  prize: number
  subtotal: number
  fopDiscountAvailable: number
  fopDiscount: number
  total: number
}

export function orderTotal(input: OrderTotalInput): OrderTotal {
  const products = input.lines.reduce((sum, line) => sum + line.price * line.quantity, 0)
  const units = input.lines.reduce((sum, line) => sum + line.quantity, 0)
  const feeUnits = input.lines.reduce((sum, line) => sum + (line.feeFree ? 0 : line.quantity), 0)
  const bottle = feeUnits * input.bottleFee
  const spray = feeUnits * input.sprayFee
  const packing = units > 0 ? input.packingFee : 0
  const premiumSet = input.premiumSet ? input.premiumSetPrice : 0
  const prize = PRIZE_PRICE * (typeof input.prize === 'number' ? input.prize : input.prize ? 1 : 0)
  const subtotal = products + bottle + spray + packing + premiumSet + prize
  const fopDiscountAvailable = units > 0 ? Math.floor((subtotal * input.fopDiscountPercent + 50) / 100) : 0
  const fopDiscount = input.fop ? fopDiscountAvailable : 0

  return {
    products,
    units,
    feeUnits,
    bottle,
    spray,
    packing,
    premiumSet,
    prize,
    subtotal,
    fopDiscountAvailable,
    fopDiscount,
    total: subtotal - fopDiscount,
  }
}
