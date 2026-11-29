import type { OrderRates } from '@limans/domain/order-total'
import type { SettingKey } from '@limans/domain/site-settings'
import { and, eq, inArray, isNull, or } from 'drizzle-orm'
import { db } from './db/client.ts'
import { siteSettings } from './db/schema.ts'

const KEYS = [
  'cart.setPrice',
  'cart.bottleFee',
  'cart.sprayFee',
  'cart.packingFee',
  'cart.fopDiscount',
  'cart.setTitle',
] as const satisfies readonly SettingKey[]

export async function orderRates(siteId: number): Promise<{ rates: OrderRates; premiumSetTitle: string }> {
  const rows = await db
    .select({ key: siteSettings.key, siteId: siteSettings.siteId, value: siteSettings.value })
    .from(siteSettings)
    .where(and(inArray(siteSettings.key, KEYS), or(eq(siteSettings.siteId, siteId), isNull(siteSettings.siteId))))

  function value(key: SettingKey, scope: 'site' | 'common'): unknown {
    return rows.find(row => row.key === key && (scope === 'site' ? row.siteId !== null : row.siteId === null))?.value
  }

  function rate(key: SettingKey, scope: 'site' | 'common'): number {
    const found = value(key, scope)
    if (typeof found !== 'number') {
      throw new Error(`Setting ${key} is missing`)
    }
    return found
  }

  // the site's own title wins: EMILORA sells a set of gels, the other sites a set of perfume samples
  const title = value('cart.setTitle', 'site') ?? value('cart.setTitle', 'common')
  if (typeof title !== 'string') {
    throw new Error('Setting cart.setTitle is missing')
  }

  return {
    rates: {
      premiumSetPrice: rate('cart.setPrice', 'site'),
      bottleFee: rate('cart.bottleFee', 'common'),
      sprayFee: rate('cart.sprayFee', 'common'),
      packingFee: rate('cart.packingFee', 'common'),
      fopDiscountPercent: rate('cart.fopDiscount', 'common'),
    },
    premiumSetTitle: title,
  }
}
