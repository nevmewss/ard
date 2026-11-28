import type { PwaInstallPlace } from '@limans/domain/pwa'
import type { PushOffer } from '@limans/domain/push-offer'

export type PwaEventResponse =
  | { ok: true }
  | { error: 'X-Site header is missing' }
  | { error: `Unknown site ${string}` }
  | { error: 'invalid_event' }
  | { error: 'too_many_requests' }
  | { error: 'client_ip_missing' }

export type PwaConfig = {
  installPlace: PwaInstallPlace
  nameField: boolean
  phoneField: boolean
  vapidPublicKey: string
}

export type PwaOpenResponse =
  | {
      registrationRequired: boolean
      nameField: boolean
      phoneField: boolean
      subscribed: boolean
      consented: boolean
      vapidPublicKey: string
    }
  | { error: 'X-Site header is missing' }
  | { error: `Unknown site ${string}` }
  | { error: 'invalid_open' }

export type PwaRegisterResponse =
  | { ok: true }
  | { error: 'X-Site header is missing' }
  | { error: `Unknown site ${string}` }
  | { error: 'invalid_registration' }
  | { error: 'unknown_install' }

export type PwaSubscriptionResponse =
  | { ok: true }
  | { error: 'X-Site header is missing' }
  | { error: `Unknown site ${string}` }
  | { error: 'invalid_subscription' }
  | { error: 'unknown_install' }

export type PwaPermissionResponse =
  | { ok: true }
  | { error: 'X-Site header is missing' }
  | { error: `Unknown site ${string}` }
  | { error: 'invalid_permission' }

export type PwaPushOpenResponse =
  | { offer: PushOffer | null }
  | { error: 'X-Site header is missing' }
  | { error: `Unknown site ${string}` }
  | { error: 'invalid_push_open' }

export type PwaOfferResponse =
  | { offer: PushOffer | null; pending: { token: string; text: string; secondsLeft: number } | null }
  | { error: 'X-Site header is missing' }
  | { error: `Unknown site ${string}` }
  | { error: 'invalid_offer_query' }

export type PwaWheelResponse =
  | { wheelMl: 5 | 10 }
  | { error: 'X-Site header is missing' }
  | { error: `Unknown site ${string}` }
  | { error: 'invalid_wheel' }
  | { error: 'offer_gone' }
