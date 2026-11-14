import type { PushOffer } from '@limans/domain/push-offer'

export type OrderResponse =
  | { orderNumber: string | null }
  | { error: 'X-Site header is missing' }
  | { error: 'X-Gateway-Project header is missing' }
  | { error: 'invalid_order'; fields: string[] }
  | { error: `Unknown site ${string}` }
  | {
      error: 'total_changed'
      total: number
      premiumSetPrice: number
      bottleFee: number
      sprayFee: number
      packingFee: number
      fopDiscountPercent: number
      pushOffer?: PushOffer | null
    }
  | { error: 'unknown_products'; skus: string[] }
  | { error: 'below_minimum'; minimum: number }
  | { error: 'too_many_requests' }
  | { error: 'client_ip_missing' }
  | { error: 'gateway_failed' }
