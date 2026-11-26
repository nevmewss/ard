import { z } from 'zod'
import { isValidPhone, phoneDigits } from './phone.ts'
import { pushTokenSchema } from './push-offer.ts'

export const PWA_PLATFORMS = ['android', 'ios', 'other'] as const
export const PWA_EVENT_KINDS = [
  'press',
  'prompt_accepted',
  'prompt_dismissed',
  'installed',
  'ios_hint',
  'inapp_hint',
] as const
export const PWA_PERMISSIONS = ['default', 'granted', 'denied'] as const
// "declined" is the "Ні" of our own window, the browser never reports it
export const PWA_PUSH_STATES = [...PWA_PERMISSIONS, 'declined'] as const
export const PWA_INSTALL_PLACES = ['top', 'bottom'] as const

export type PwaPlatform = (typeof PWA_PLATFORMS)[number]
export type PwaEventKind = (typeof PWA_EVENT_KINDS)[number]
export type PwaPermission = (typeof PWA_PERMISSIONS)[number]
export type PwaPushState = (typeof PWA_PUSH_STATES)[number]
export type PwaInstallPlace = (typeof PWA_INSTALL_PLACES)[number]

export const pwaEventSchema = z.object({
  browserId: z.uuid(),
  kind: z.enum(PWA_EVENT_KINDS),
  platform: z.enum(PWA_PLATFORMS),
})

export type PwaEvent = z.infer<typeof pwaEventSchema>

export const pwaOpenSchema = z.object({
  browserId: z.uuid(),
  platform: z.enum(PWA_PLATFORMS),
  permission: z.enum(PWA_PERMISSIONS).optional(),
})

export const pwaRegisterSchema = z.object({
  browserId: z.uuid(),
  name: z.string().trim().min(1).max(32).optional(),
  phone: z.string().transform(phoneDigits).refine(isValidPhone).optional(),
})

export const pwaPermissionSchema = z.object({
  browserId: z.uuid(),
  permission: z.enum(PWA_PUSH_STATES),
})

export const pwaPushOpenSchema = z.object({
  browserId: z.uuid(),
  token: pushTokenSchema,
})

export const pwaWheelSchema = pwaPushOpenSchema

export const pwaOfferQuerySchema = z.object({
  browserId: z.uuid(),
  attemptId: z.uuid().optional().catch(undefined),
})

// the server will POST pushes to this address, so only the browsers' own push services are taken
const PUSH_SERVICE_HOST = /(^|\.)(googleapis\.com|google\.com|mozilla\.com|windows\.com|apple\.com)$/

export const pwaSubscriptionSchema = z.object({
  browserId: z.uuid(),
  subscription: z.object({
    endpoint: z.url({ protocol: /^https$/, hostname: PUSH_SERVICE_HOST }).max(2048),
    keys: z.object({
      p256dh: z.string().min(1).max(512),
      auth: z.string().min(1).max(512),
    }),
  }),
})

export type PwaOpen = z.infer<typeof pwaOpenSchema>
export type PwaRegister = z.infer<typeof pwaRegisterSchema>
export type PwaPermissionBody = z.infer<typeof pwaPermissionSchema>
export type PwaSubscription = z.infer<typeof pwaSubscriptionSchema>
export type PwaPushOpen = z.infer<typeof pwaPushOpenSchema>
