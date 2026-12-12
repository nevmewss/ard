import { expect, test } from 'vitest'
import { pushTemplateSchema, pushTextLength, pushGiftLabel } from '../src/push-template.ts'

function template(fields: { title?: string; body?: string } = {}) {
  return {
    title: fields.title ?? 'Привіт',
    body: fields.body ?? 'Текст',
    image: null,
    offerKind: 'none',
    gifts: null,
    discountPercent: null,
    scheduleKind: 'daily',
    sendAt: null,
    dailyTime: '10:00',
    delayHours: null,
    enabled: false,
  }
}

test('R7 pushTextLength counts "⚠️", "1️⃣" and "🎁" as one character each', () => {
  expect(pushTextLength('⚠️')).toBe(1)
  expect(pushTextLength('1️⃣')).toBe(1)
  expect(pushTextLength('🎁')).toBe(1)
  expect(pushTextLength('a⚠️1️⃣🎁')).toBe(4)
})

test('R7 a body of 250 emoji characters is accepted and 251 is rejected', () => {
  expect(pushTemplateSchema.safeParse(template({ body: '⚠️'.repeat(250) })).success).toBe(true)
  expect(pushTemplateSchema.safeParse(template({ body: '1️⃣'.repeat(250) })).success).toBe(true)
  expect(pushTemplateSchema.safeParse(template({ body: '🎁'.repeat(250) })).success).toBe(true)
  expect(pushTemplateSchema.safeParse(template({ body: '⚠️'.repeat(251) })).success).toBe(false)
  expect(pushTemplateSchema.safeParse(template({ body: '1️⃣'.repeat(251) })).success).toBe(false)
  expect(pushTemplateSchema.safeParse(template({ body: '🎁'.repeat(251) })).success).toBe(false)
})

test('R7 the body length is taken after trim, so 250 characters with spaces around are accepted', () => {
  expect(pushTemplateSchema.safeParse(template({ body: `  ${'⚠️'.repeat(250)}  ` })).success).toBe(true)
  expect(pushTemplateSchema.safeParse(template({ body: `  ${'⚠️'.repeat(251)}  ` })).success).toBe(false)
})

test('R7 a title of 1 to 80 emoji characters is accepted, an empty one and 81 are rejected', () => {
  expect(pushTemplateSchema.safeParse(template({ title: '⚠️' })).success).toBe(true)
  expect(pushTemplateSchema.safeParse(template({ title: '1️⃣'.repeat(80) })).success).toBe(true)
  expect(pushTemplateSchema.safeParse(template({ title: '1️⃣'.repeat(81) })).success).toBe(false)
  expect(pushTemplateSchema.safeParse(template({ title: '   ' })).success).toBe(false)
})

test('R7 a body over 1000 code points or a title over 320 is rejected as too_long even when the grapheme count fits', () => {
  const family = '👨‍👩‍👧‍👦'
  const longBody = pushTemplateSchema.safeParse(template({ body: family.repeat(160) }))
  const longTitle = pushTemplateSchema.safeParse(template({ title: family.repeat(70) }))

  expect(longBody.success).toBe(false)
  expect(JSON.stringify(longBody.error?.issues)).toContain('too_long')
  expect(longTitle.success).toBe(false)
  expect(JSON.stringify(longTitle.error?.issues)).toContain('too_long')
  expect(pushTemplateSchema.safeParse(template({ body: '⚠️'.repeat(250) })).success).toBe(true)
  expect(pushTemplateSchema.safeParse(template({ title: '⚠️'.repeat(80) })).success).toBe(true)
})

test('R2 a gift takes 1 to 30 bottles of 5, 10 or 100 ml, any mix; no other kind takes them', () => {
  const gift = (gifts: unknown) => ({ ...template(), offerKind: 'gift', gifts })
  expect(pushTemplateSchema.safeParse(gift([5, 5, 100])).success).toBe(true)
  expect(pushTemplateSchema.safeParse(gift(Array(30).fill(10))).success).toBe(true)
  expect(pushTemplateSchema.safeParse(gift(Array(31).fill(10))).success).toBe(false)
  expect(pushTemplateSchema.safeParse(gift([])).success).toBe(false)
  expect(pushTemplateSchema.safeParse(gift([7])).success).toBe(false)
  expect(pushTemplateSchema.safeParse(gift(null)).success).toBe(false)
  expect(pushTemplateSchema.safeParse({ ...template(), gifts: [5] }).success).toBe(false)
})

test('the "Подарок" column of the PWA leads names the gift of the push short', () => {
  const parts = { gifts: null, discountPercent: null, wheelMl: null }
  expect(pushGiftLabel({ ...parts, offerKind: 'gift', gifts: [100] })).toBe('100 мл')
  expect(pushGiftLabel({ ...parts, offerKind: 'gift', gifts: [5, 100, 5] })).toBe('2 × 5 мл + 100 мл')
  expect(pushGiftLabel({ ...parts, offerKind: 'discount', discountPercent: 15 })).toBe('Скидка 15%')
  expect(pushGiftLabel({ ...parts, offerKind: 'delivery' })).toBe('Беспл. доставка')
  expect(pushGiftLabel({ ...parts, offerKind: 'wheel', wheelMl: 10 })).toBe('Барабан 10 мл')
  expect(pushGiftLabel({ ...parts, offerKind: 'wheel' })).toBe('Барабан')
  expect(pushGiftLabel({ ...parts, offerKind: 'none' })).toBeNull()
})
