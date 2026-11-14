import { z } from 'zod'
import { isValidPhone, phoneDigits } from './phone.ts'
import { pushTokenSchema } from './push-offer.ts'
import { cleanBrowserId } from './visit.ts'

export const ATTRIBUTION_KEYS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'gclid',
  'fbclid',
  'ttclid',
  'referer',
] as const

export type AttributionKey = (typeof ATTRIBUTION_KEYS)[number]

export type Courier = { street: string; streetRef: string; house: string; flat: string }

export type OrderRequest = {
  attemptId: string
  customer: { name: string; surname: string; phone: string }
  delivery: {
    area: string
    city: string
    warehouse: string
    comment: string
    type?: 'warehouse' | 'postomat'
    courier?: Courier
  }
  lines: { sku: string; quantity: number; sale?: boolean }[]
  prize: '5' | null
  certificate: boolean
  premiumSet: boolean
  fop: boolean
  paymentScreenshot: string | null
  expectedTotal: number
  pageUrl: string
  attribution: Partial<Record<AttributionKey, string>>
  browserId: string | null
  pushToken?: string
  fromApp?: boolean
}

const SCREENSHOT_PATTERN = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/
const SCREENSHOT_MAX_LENGTH = 3_000_000
const ATTRIBUTION_MAX_LENGTH = 500
const PAGE_URL_MAX_LENGTH = 2000

function requiredText(max: number) {
  return z.string().trim().min(1).max(max)
}

export function courierAddress(courier: Courier): string {
  return `${courier.street}, буд. ${courier.house}${courier.flat ? `, кв. ${courier.flat}` : ''}`
}

export function cleanAttribution(value: unknown): OrderRequest['attribution'] {
  if (typeof value !== 'object' || value === null) {
    return {}
  }
  return Object.fromEntries(
    ATTRIBUTION_KEYS.flatMap(key => {
      const raw = (value as Record<string, unknown>)[key]
      const clean = typeof raw === 'string' ? raw.trim().slice(0, ATTRIBUTION_MAX_LENGTH) : ''
      return clean ? [[key, clean]] : []
    })
  )
}

function isScreenshot(value: unknown): value is string {
  return typeof value === 'string' && value.length <= SCREENSHOT_MAX_LENGTH && SCREENSHOT_PATTERN.test(value)
}

export const orderRequestSchema: z.ZodType<OrderRequest> = z
  .object({
    attemptId: z.uuid(),
    customer: z.object({
      name: requiredText(32),
      surname: requiredText(32),
      phone: z.string().transform(phoneDigits).refine(isValidPhone),
    }),
    delivery: z
      .object({
        area: z.string().trim().max(200).default(''),
        city: requiredText(200),
        warehouse: z.string().trim().max(200).default(''),
        comment: z.string().trim().max(1000).default(''),
        type: z.enum(['warehouse', 'postomat']).optional(),
        courier: z
          .object({
            street: requiredText(200),
            streetRef: requiredText(100),
            house: requiredText(20),
            flat: z.string().trim().max(20).default(''),
          })
          .optional(),
      })
      .transform((delivery, context) => {
        if (delivery.courier) {
          return { ...delivery, warehouse: courierAddress(delivery.courier) }
        }
        if (delivery.warehouse === '') {
          context.addIssue({ code: 'custom', path: ['warehouse'], message: 'Expected a warehouse' })
          return z.NEVER
        }
        return delivery
      }),
    lines: z
      .array(
        z
          .object({
            sku: z.string().trim().min(1),
            quantity: z.number().int().min(1).max(100_000),
            sale: z.boolean().optional(),
          })
          .transform(({ sku, quantity, sale }) => (sale ? { sku, quantity, sale } : { sku, quantity }))
      )
      .min(1)
      .max(50)
      .refine(lines => new Set(lines.map(line => line.sku)).size === lines.length),
    prize: z.literal('5').nullable().default(null),
    certificate: z.boolean().default(false),
    premiumSet: z.boolean().default(false),
    fop: z.boolean().default(false),
    paymentScreenshot: z.unknown().optional(),
    expectedTotal: z.number().int().min(0),
    pageUrl: z.unknown().optional(),
    attribution: z.unknown().optional(),
    browserId: z.unknown().optional(),
    pushToken: pushTokenSchema.optional(),
    fromApp: z.boolean().optional(),
  })
  .transform((body, context) => {
    const screenshot = body.fop && body.paymentScreenshot !== '' ? (body.paymentScreenshot ?? null) : null
    if (screenshot !== null && !isScreenshot(screenshot)) {
      context.addIssue({ code: 'custom', path: ['paymentScreenshot'], message: 'Expected a JPEG data url' })
      return z.NEVER
    }
    return {
      ...body,
      paymentScreenshot: screenshot,
      pageUrl: typeof body.pageUrl === 'string' ? body.pageUrl.trim().slice(0, PAGE_URL_MAX_LENGTH) : '',
      attribution: cleanAttribution(body.attribution),
      browserId: cleanBrowserId(body.browserId),
    }
  })
