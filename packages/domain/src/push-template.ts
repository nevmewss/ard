import { z } from 'zod'
import { GIFT_VOLUMES } from './cabinet.ts'
import { pushGiftsText } from './push-offer.ts'

export const PUSH_OFFER_KINDS = ['gift', 'discount', 'delivery', 'wheel', 'none'] as const
export const PUSH_SCHEDULE_KINDS = ['once', 'daily', 'after_consent'] as const

export const PUSH_TITLE_MAX = 80
export const PUSH_BODY_MAX = 250
export const PUSH_DELAY_HOURS_MAX = 720
// bottles in one gift push; each is 1 UAH, the cap only guards the form from a slip of the finger
export const PUSH_GIFTS_MAX = 30

// the file name of an uploaded template image, admin/pwa.ts saves it under IMAGES_DIR/original/push
export const PUSH_IMAGE_PATH = /^\/images\/original\/push\/[0-9a-f]{12}\.jpg$/

export type PushOfferKind = (typeof PUSH_OFFER_KINDS)[number]
export type PushScheduleKind = (typeof PUSH_SCHEDULE_KINDS)[number]

export type PushTemplateField =
  | 'title'
  | 'body'
  | 'image'
  | 'offerKind'
  | 'gifts'
  | 'discountPercent'
  | 'scheduleKind'
  | 'sendAt'
  | 'dailyTime'
  | 'delayHours'
  | 'enabled'

// 'in_past' is the server's: a one-time send time must be in the future, which needs the clock
export type PushTemplateProblem = 'empty' | 'too_long' | 'required' | 'not_allowed' | 'invalid' | 'in_past'

const PROBLEMS: readonly string[] = ['empty', 'too_long', 'required', 'not_allowed'] satisfies PushTemplateProblem[]

const graphemes = new Intl.Segmenter('uk', { granularity: 'grapheme' })

// what the eye sees as one character: "⚠️" and "1️⃣" are 2 and 3 code points but one emoji
export function pushTextLength(value: string): number {
  return [...graphemes.segment(value)].length
}

// the code point cap: a family emoji is one grapheme of 7 code points, and the push service answers 413 past about 4 KB
function text(max: number) {
  return z
    .string()
    .trim()
    .refine(value => pushTextLength(value) >= 1, 'empty')
    .refine(value => pushTextLength(value) <= max, 'too_long')
    .refine(value => [...value].length <= max * 4, 'too_long')
}

const baseSchema = z.strictObject({
  title: text(PUSH_TITLE_MAX),
  body: text(PUSH_BODY_MAX),
  image: z.string().regex(PUSH_IMAGE_PATH).nullable(),
  offerKind: z.enum(PUSH_OFFER_KINDS),
  // one entry per bottle, 2 × 5 мл and 1 × 100 мл is [5, 5, 100] (owner 08.12: any number of gifts)
  gifts: z.array(z.literal(GIFT_VOLUMES)).min(1, 'required').max(PUSH_GIFTS_MAX, 'too_long').nullable(),
  discountPercent: z.number().int().min(1).max(99).nullable(),
  scheduleKind: z.enum(PUSH_SCHEDULE_KINDS),
  sendAt: z.iso.datetime({ offset: true }).nullable(),
  dailyTime: z
    .string()
    .regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/)
    .nullable(),
  delayHours: z.number().int().min(0).max(PUSH_DELAY_HOURS_MAX).nullable(),
  enabled: z.boolean(),
})

const OFFER_FIELDS = ['gifts', 'discountPercent'] as const
const SCHEDULE_FIELDS = ['sendAt', 'dailyTime', 'delayHours'] as const

// an offer and a schedule each carry exactly the one field of their kind, the others stay null
const offerField: Record<PushOfferKind, (typeof OFFER_FIELDS)[number] | null> = {
  gift: 'gifts',
  discount: 'discountPercent',
  delivery: null,
  wheel: null,
  none: null,
}
const scheduleField: Record<PushScheduleKind, (typeof SCHEDULE_FIELDS)[number]> = {
  once: 'sendAt',
  daily: 'dailyTime',
  after_consent: 'delayHours',
}

export const pushTemplateSchema = baseSchema.superRefine((value, context) => {
  const ties = [
    { fields: OFFER_FIELDS, needed: offerField[value.offerKind] },
    { fields: SCHEDULE_FIELDS, needed: scheduleField[value.scheduleKind] },
  ]
  for (const { fields, needed } of ties) {
    for (const field of fields) {
      if (field === needed && value[field] === null) {
        context.addIssue({ code: 'custom', path: [field], message: 'required' })
      }
      if (field !== needed && value[field] !== null) {
        context.addIssue({ code: 'custom', path: [field], message: 'not_allowed' })
      }
    }
  }
})

export type PushTemplateInput = z.infer<typeof pushTemplateSchema>

export function pushTemplateProblems(input: unknown): { field: PushTemplateField; problem: PushTemplateProblem }[] {
  const parsed = pushTemplateSchema.safeParse(input)
  if (parsed.success) {
    return []
  }
  return parsed.error.issues.map(issue => ({
    field: (typeof issue.path[0] === 'string' ? issue.path[0] : 'title') as PushTemplateField,
    problem: (PROBLEMS.includes(issue.message) ? issue.message : 'invalid') as PushTemplateProblem,
  }))
}

type OfferParts = { offerKind: PushOfferKind; gifts: readonly number[] | null; discountPercent: number | null }

export function pushOfferText(template: OfferParts): string {
  switch (template.offerKind) {
    case 'gift':
      return `Подарок ${pushGiftsText(template.gifts ?? [])}`
    case 'discount':
      return `Скидка ${template.discountPercent}%`
    case 'delivery':
      return 'Бесплатная доставка'
    case 'wheel':
      return 'Барабан'
    case 'none':
      return 'Просто открыть сайт'
  }
}

/**
 * The gift of a push in the "Подарок" column of the PWA leads (owner 12.12), short to fit the table: "100 мл",
 * "2 × 5 мл + 100 мл", "Скидка 15%", "Беспл. доставка", "Барабан 10 мл"; a push without an offer gives null.
 */
export function pushGiftLabel(delivery: OfferParts & { wheelMl: number | null }): string | null {
  switch (delivery.offerKind) {
    case 'gift':
      return pushGiftsText(delivery.gifts ?? [])
    case 'discount':
      return `Скидка ${delivery.discountPercent}%`
    case 'delivery':
      return 'Беспл. доставка'
    case 'wheel':
      return delivery.wheelMl === null ? 'Барабан' : `Барабан ${delivery.wheelMl} мл`
    case 'none':
      return null
  }
}

type ScheduleParts = {
  scheduleKind: PushScheduleKind | null
  sendAt: string | Date | null
  dailyTime: string | null
  delayHours: number | null
}

const KYIV_MINUTES = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Kyiv',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

export function pushScheduleText(template: ScheduleParts): string {
  switch (template.scheduleKind) {
    case 'once':
      return `Один раз ${KYIV_MINUTES.format(new Date(template.sendAt!)).replace(',', '')}`
    case 'daily':
      return `Каждый день в ${template.dailyTime}`
    case 'after_consent':
      return template.delayHours === 0 ? 'Сразу после подписки' : `Через ${template.delayHours} ч после подписки`
    case null:
      return 'Не отправляется'
  }
}
