import type { SettingKey, SettingValue } from '@limans/domain/site-settings'
import { db } from '../src/db/client.ts'
import { siteSettings } from '../src/db/schema.ts'

const DEFAULTS: Readonly<Partial<Record<SettingKey, SettingValue>>> = Object.freeze({
  'home.visitors': Object.freeze({ min: 700, max: 900 }),
  'home.checkouts': Object.freeze({ min: 50, max: 60 }),
  'card.leftTop': Object.freeze({ min: 4, max: 8 }),
  'card.leftRegular': Object.freeze({ min: 6, max: 13 }),
  'card.orderedTop': Object.freeze({ min: 70000, max: 85000 }),
  'card.orderedRegular': Object.freeze({ min: 30000, max: 40000 }),
  'contacts.addresses': Object.freeze([]) as unknown as SettingValue,
  'cart.setPrice': 135,
  'description.oils': 35,
  'description.longevity': 28,
})

export async function seedSiteSettings(
  siteId: number,
  overrides: Partial<Record<SettingKey, SettingValue>> = {}
): Promise<void> {
  const merged: Partial<Record<SettingKey, SettingValue>> = { ...DEFAULTS, ...overrides }
  const rows = (Object.entries(merged) as [SettingKey, SettingValue][]).map(([key, value]) => ({
    key,
    siteId,
    value: structuredClone(value),
  }))
  await db.insert(siteSettings).values(rows)
}
