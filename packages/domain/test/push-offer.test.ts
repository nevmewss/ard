import { expect, test } from 'vitest'
import {
  pushBlockText,
  pushDiscountPrice,
  pushGiftLine,
  pushGiftLines,
  pushGifts,
  pushGiftsText,
  PUSH_OFFER_MS,
  pushOfferSecondsLeft,
  pushOrderOffer,
  pushTokenSchema,
} from '../src/push-offer.ts'
import type { PushOffer, PushOrderOffer } from '../src/push-offer.ts'

const TOKEN = 'A'.repeat(43)

test('PO-5 the push price of a line is floor((price * (100 - N) + 50) / 100): 172.8 goes up, 92.07 goes to the nearest, 112.5 goes up, a price of 1 stays 1', () => {
  expect(pushDiscountPrice(173, 20)).toBe(138)
  expect(pushDiscountPrice(99, 7)).toBe(92)
  expect(pushDiscountPrice(1, 20)).toBe(1)
  expect(pushDiscountPrice(125, 10)).toBe(113)
})

test('PO-6 the gift line is PUSH-GIFT-<n>ML, "Подарунок з пуша <n> мл", 1 UAH', () => {
  expect(pushGiftLine(5)).toEqual({ sku: 'PUSH-GIFT-5ML', title: 'Подарунок з пуша 5 мл', price: 1 })
  expect(pushGiftLine(10)).toEqual({ sku: 'PUSH-GIFT-10ML', title: 'Подарунок з пуша 10 мл', price: 1 })
  expect(pushGiftLine(100)).toEqual({ sku: 'PUSH-GIFT-100ML', title: 'Подарунок з пуша 100 мл', price: 1 })
})

test('PO-6 the gift bottles of an order offer are the gifts of a gift and the spun ml of a wheel, none for a discount and a delivery', () => {
  const gift: PushOrderOffer = { kind: 'gift', token: TOKEN, gifts: [5, 5, 100], giftMl: 5 }
  const wheel: PushOrderOffer = { kind: 'wheel', token: TOKEN, wheelMl: 10 }
  const discount: PushOrderOffer = { kind: 'discount', token: TOKEN, percent: 20 }
  const delivery: PushOrderOffer = { kind: 'delivery', token: TOKEN }

  expect(pushGifts(gift)).toEqual([5, 5, 100])
  expect(pushGifts(wheel)).toEqual([10])
  expect(pushGifts(discount)).toEqual([])
  expect(pushGifts(delivery)).toEqual([])
})

test('PO-4 a wheel that was not spun makes no order offer, every other offer stays as it is', () => {
  const unspun: PushOffer = { kind: 'wheel', token: TOKEN, wheelMl: null }
  const spun: PushOffer = { kind: 'wheel', token: TOKEN, wheelMl: 5 }
  const gift: PushOffer = { kind: 'gift', token: TOKEN, gifts: [10], giftMl: 10 }
  const discount: PushOffer = { kind: 'discount', token: TOKEN, percent: 7 }
  const delivery: PushOffer = { kind: 'delivery', token: TOKEN }

  expect(pushOrderOffer(unspun)).toBeNull()
  expect(pushOrderOffer(spun)).toEqual({ kind: 'wheel', token: TOKEN, wheelMl: 5 })
  expect(pushOrderOffer(gift)).toEqual({ kind: 'gift', token: TOKEN, gifts: [10], giftMl: 10 })
  expect(pushOrderOffer(discount)).toEqual({ kind: 'discount', token: TOKEN, percent: 7 })
  expect(pushOrderOffer(delivery)).toEqual({ kind: 'delivery', token: TOKEN })
})

test('PO-12 the block text is "скидка N%", "<n> мл подарок", "бесплатная доставка" and "барабан, <n> мл подарок"', () => {
  expect(pushBlockText({ kind: 'discount', token: TOKEN, percent: 20 })).toBe('скидка 20%')
  expect(pushBlockText({ kind: 'gift', token: TOKEN, gifts: [5], giftMl: 5 })).toBe('5 мл подарок')
  expect(pushBlockText({ kind: 'gift', token: TOKEN, gifts: [100], giftMl: 100 })).toBe('100 мл подарок')
  expect(pushBlockText({ kind: 'gift', token: TOKEN, gifts: [5, 5, 100], giftMl: 5 })).toBe('подарки 2 × 5 мл + 100 мл')
  expect(pushBlockText({ kind: 'delivery', token: TOKEN })).toBe('бесплатная доставка')
  expect(pushBlockText({ kind: 'wheel', token: TOKEN, wheelMl: 10 })).toBe('барабан, 10 мл подарок')
})

test('OR-17 a push token is exactly 43 characters of base64url', () => {
  expect(pushTokenSchema.safeParse('aZ09-_'.repeat(7) + 'a').success).toBe(true)
  expect(pushTokenSchema.safeParse('a'.repeat(42)).success).toBe(false)
  expect(pushTokenSchema.safeParse('a'.repeat(44)).success).toBe(false)
  expect(pushTokenSchema.safeParse('a'.repeat(42) + '+').success).toBe(false)
  expect(pushTokenSchema.safeParse('a'.repeat(42) + '=').success).toBe(false)
  expect(pushTokenSchema.safeParse(null).success).toBe(false)
})

test('PO-15 the offer lives 24 hours: the seconds left are ceil((sentAt + 24 h - now) / 1000), and exactly 24 hours is already 0', () => {
  const sentAt = new Date('2026-11-22T11:00:00.000Z')
  const after = (ms: number) => new Date(sentAt.getTime() + ms)

  expect(PUSH_OFFER_MS).toBe(86_400_000)
  expect(pushOfferSecondsLeft(sentAt, after(0))).toBe(86_400)
  expect(pushOfferSecondsLeft(sentAt, after(3_600_000))).toBe(82_800)
  expect(pushOfferSecondsLeft(sentAt, after(3_600_500))).toBe(82_800)
  expect(pushOfferSecondsLeft(sentAt, after(PUSH_OFFER_MS - 1))).toBe(1)
  expect(pushOfferSecondsLeft(sentAt, after(PUSH_OFFER_MS))).toBeLessThanOrEqual(0)
  expect(pushOfferSecondsLeft(sentAt, after(PUSH_OFFER_MS + 1))).toBeLessThanOrEqual(0)
  expect(pushOfferSecondsLeft(sentAt, after(PUSH_OFFER_MS + 5_000))).toBe(-5)
})

test('PO-6 several gift bottles: one line per volume with the bottles as the quantity, smallest first', () => {
  expect(pushGiftLines([100, 5, 5])).toEqual([
    { sku: 'PUSH-GIFT-5ML', title: 'Подарунок з пуша 5 мл', price: 1, quantity: 2 },
    { sku: 'PUSH-GIFT-100ML', title: 'Подарунок з пуша 100 мл', price: 1, quantity: 1 },
  ])
  expect(pushGiftsText([10])).toBe('10 мл')
  expect(pushGiftsText([100, 5, 5, 10])).toBe('2 × 5 мл + 10 мл + 100 мл')
})
