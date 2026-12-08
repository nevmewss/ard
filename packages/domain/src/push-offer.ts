import { z } from 'zod'
import type { GiftVolume } from './cabinet.ts'
import { PRIZE_PRICE } from './order-total.ts'

export type PushOffer =
  // gifts: one entry per bottle, ascending, 2 × 5 мл and 1 × 100 мл is [5, 5, 100] (owner 08.12: any number of gifts);
  // giftMl is the first bottle, for pages loaded before that day which know only one
  | { kind: 'gift'; token: string; gifts: GiftVolume[]; giftMl: GiftVolume }
  | { kind: 'discount'; token: string; percent: number }
  | { kind: 'delivery'; token: string }
  | { kind: 'wheel'; token: string; wheelMl: 5 | 10 | null }

export type PushOrderOffer = Exclude<PushOffer, { kind: 'wheel' }> | { kind: 'wheel'; token: string; wheelMl: 5 | 10 }

export const PUSH_OFFER_MS = 24 * 60 * 60 * 1000

export function pushOfferSecondsLeft(sentAt: Date, now: Date): number {
  return Math.ceil((sentAt.getTime() + PUSH_OFFER_MS - now.getTime()) / 1000)
}

// 32 random bytes in base64url, apps/api/src/push/payload.ts
export const pushTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/)

export function pushDiscountPrice(price: number, percent: number): number {
  return Math.floor((price * (100 - percent) + 50) / 100)
}

export function pushGiftLine(volumeMl: number) {
  return { sku: `PUSH-GIFT-${volumeMl}ML`, title: `Подарунок з пуша ${volumeMl} мл`, price: PRIZE_PRICE }
}

/** The bottles by volume, smallest first: [5, 100, 5] gives [[5, 2], [100, 1]]. */
export function pushGiftGroups(gifts: readonly number[]): [volumeMl: number, count: number][] {
  const counts = new Map<number, number>()
  for (const volume of [...gifts].sort((a, b) => a - b)) {
    counts.set(volume, (counts.get(volume) ?? 0) + 1)
  }
  return [...counts]
}

/** One order line per volume, each bottle 1 UAH: [5, 5, 100] gives PUSH-GIFT-5ML × 2 and PUSH-GIFT-100ML × 1. */
export function pushGiftLines(gifts: readonly number[]) {
  return pushGiftGroups(gifts).map(([volumeMl, quantity]) => ({ ...pushGiftLine(volumeMl), quantity }))
}

/** "10 мл", "2 × 5 мл + 100 мл" - the admin and the order comment read it. */
export function pushGiftsText(gifts: readonly number[]): string {
  return pushGiftGroups(gifts)
    .map(([volumeMl, count]) => (count > 1 ? `${count} × ${volumeMl} мл` : `${volumeMl} мл`))
    .join(' + ')
}

export function pushOrderOffer(offer: PushOffer): PushOrderOffer | null {
  return offer.kind === 'wheel' ? (offer.wheelMl === null ? null : { ...offer, wheelMl: offer.wheelMl }) : offer
}

/** The 1 UAH bottles the offer puts in the order, none for a discount or a free delivery. */
export function pushGifts(offer: PushOrderOffer): number[] {
  switch (offer.kind) {
    case 'gift':
      return offer.gifts
    case 'wheel':
      return [offer.wheelMl]
    default:
      return []
  }
}

export function pushBlockText(offer: PushOrderOffer): string {
  switch (offer.kind) {
    case 'gift':
      return offer.gifts.length === 1 ? `${offer.gifts[0]} мл подарок` : `подарки ${pushGiftsText(offer.gifts)}`
    case 'discount':
      return `скидка ${offer.percent}%`
    case 'delivery':
      return 'бесплатная доставка'
    case 'wheel':
      return `барабан, ${offer.wheelMl} мл подарок`
  }
}
