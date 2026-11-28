import type { SuperSaleResponse } from '@limans/contracts/admin-super-sale'
import { eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { hasSuperSale, readSuperSale, saveSuperSale } from '../admin/super-sale.ts'
import { db } from '../db/client.ts'
import { sites } from '../db/schema.ts'
import { requireAccount, type AdminEnv } from '../middleware/admin-session.ts'

const requestSchema = z.strictObject({
  site: z.string(),
  changes: z
    .array(z.strictObject({ sku: z.string().min(1), salePrice: z.unknown() }).refine(change => 'salePrice' in change))
    .min(1)
    .refine(changes => new Set(changes.map(change => change.sku)).size === changes.length),
})

async function siteIdOf(slug: string | undefined): Promise<number | undefined> {
  if (slug === undefined) {
    return undefined
  }
  const [site] = await db.select({ id: sites.id }).from(sites).where(eq(sites.slug, slug))
  return site?.id
}

export const superSaleRoute = new Hono<AdminEnv>()
  .use(requireAccount)
  .get('/', async c => {
    const siteId = await siteIdOf(c.req.query('site'))
    if (siteId === undefined) {
      return c.json({ error: 'invalid_request' } satisfies SuperSaleResponse, 400)
    }
    if (!(await hasSuperSale(siteId))) {
      return c.json({ error: 'no_super_sale' } satisfies SuperSaleResponse, 404)
    }
    return c.json({ products: await readSuperSale(siteId) } satisfies SuperSaleResponse)
  })
  .put('/', async c => {
    const parsed = requestSchema.safeParse(await c.req.json().catch(() => undefined))
    const siteId = parsed.success ? await siteIdOf(parsed.data.site) : undefined
    if (!parsed.success || siteId === undefined) {
      return c.json({ error: 'invalid_request' } satisfies SuperSaleResponse, 400)
    }
    if (!(await hasSuperSale(siteId))) {
      return c.json({ error: 'no_super_sale' } satisfies SuperSaleResponse, 404)
    }
    const result = await saveSuperSale(siteId, parsed.data.changes, c.get('account').id)
    if (!result.ok) {
      return c.json({ error: 'invalid_sale', problems: result.problems } satisfies SuperSaleResponse, 400)
    }
    return c.json({ products: result.products } satisfies SuperSaleResponse)
  })
