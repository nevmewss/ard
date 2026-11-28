import { z } from 'zod'
import { cleanAttribution, type AttributionKey } from './order.ts'
import { isValidPhone, phoneDigits } from './phone.ts'

export const LEAD_KINDS = [
  'footer',
  'chat',
  'director',
  'replace',
  'callback',
  'review',
  'wholesale',
  'aroma',
  'testers',
  'payment',
] as const

export type LeadKind = (typeof LEAD_KINDS)[number]

export type LeadRequest = {
  attemptId: string
  kind: LeadKind
  name?: string | undefined
  phone?: string | undefined
  message: string
  pageUrl: string
  attribution: Partial<Record<AttributionKey, string>>
}

const PAGE_URL_MAX_LENGTH = 2000

function withoutIgnoredFields(input: unknown): unknown {
  if (typeof input === 'object' && input !== null && 'kind' in input) {
    if (input.kind === 'footer') {
      return { ...input, name: undefined }
    }
    if (input.kind === 'review') {
      return { ...input, phone: undefined }
    }
  }
  return input
}

const KINDS_WITHOUT_MESSAGE: readonly LeadKind[] = ['replace', 'callback', 'payment']
const KINDS_WITH_NAME: readonly LeadKind[] = ['callback', 'review', 'payment']

export const leadRequestSchema: z.ZodType<LeadRequest> = z.preprocess(
  withoutIgnoredFields,
  z
    .object({
      attemptId: z.uuid(),
      kind: z.enum(LEAD_KINDS),
      name: z
        .string()
        .trim()
        .max(100)
        .optional()
        .transform(name => name || undefined),
      phone: z.string().transform(phoneDigits).refine(isValidPhone).optional(),
      message: z.string().trim().max(2000).default(''),
      pageUrl: z
        .string()
        .trim()
        .min(1)
        .transform(url => url.slice(0, PAGE_URL_MAX_LENGTH)),
      attribution: z.unknown().optional(),
    })
    .refine(lead => lead.kind === 'review' || lead.phone !== undefined, { path: ['phone'] })
    .refine(lead => !KINDS_WITH_NAME.includes(lead.kind) || lead.name !== undefined, { path: ['name'] })
    .refine(lead => KINDS_WITHOUT_MESSAGE.includes(lead.kind) || lead.message.length > 0, { path: ['message'] })
    .transform(lead => ({ ...lead, attribution: cleanAttribution(lead.attribution) }))
)
