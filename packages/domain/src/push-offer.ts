import { z } from 'zod'
import type { GiftVolume } from './cabinet.ts'
import { PRIZE_PRICE } from './order-total.ts'

export type PushOffer =
  | { kind: 'gift'; token: string; giftMl: GiftVolume }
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

export function pushOrderOffer(offer: PushOffer): PushOrderOffer | null {
  return offer.kind === 'wheel' ? (offer.wheelMl === null ? null : { ...offer, wheelMl: offer.wheelMl }) : offer
}

export function pushGiftVolume(offer: PushOrderOffer): number | null {
  switch (offer.kind) {
    case 'gift':
      return offer.giftMl
    case 'wheel':
      return offer.wheelMl
    default:
      return null
  }
}

export function pushBlockText(offer: PushOrderOffer): string {
  switch (offer.kind) {
    case 'gift':
      return `${offer.giftMl} мл подарок`
    case 'discount':
      return `скидка ${offer.percent}%`
    case 'delivery':
      return 'бесплатная доставка'
    case 'wheel':
      return `барабан, ${offer.wheelMl} мл подарок`
  }
}
