import type { StockResponse } from '@limans/contracts/stock'
import { stockView } from '@limans/domain/stock'
import { cleanBrowserId, cleanPause, isBotUserAgent } from '@limans/domain/visit'
import { and, eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { db } from '../db/client.ts'
import { products, siteProducts } from '../db/schema.ts'
import { siteFromHeader, siteSectionsFromHeader, type Site } from '../middleware/site.ts'
import { shownOnSite } from '../shown-on-site.ts'
import { stockFeed } from '../stock-source.ts'
import { markVisit } from '../visit-store.ts'

export const stock = new Hono<{ Variables: { site: Site; sectionIds: number[] } }>()
  .use(siteFromHeader)
  .use(siteSectionsFromHeader)
  .get('/', async c => {
    const site = c.get('site')

    const rows = await db
      .select({ sku: products.sku })
      .from(products)
      .innerJoin(siteProducts, and(eq(siteProducts.productId, products.id), eq(siteProducts.siteId, site.id)))
      .where(shownOnSite(site.id, c.get('sectionIds')))

    const answer = await stockFeed.read()

    const browserId = cleanBrowserId(c.req.header('x-browser-id'))
    if (browserId && !isBotUserAgent(c.req.header('user-agent'))) {
      const pause = cleanPause(c.req.header('x-pause-at'), c.req.header('x-pause-seconds'))
      markVisit({ siteId: site.id, browserId, pause }).catch(error => {
        console.error('Visit mark failed', error instanceof Error ? error.message : error)
      })
    }

    const view = answer
      ? stockView(
          rows.map(row => row.sku),
          answer.payload
        )
      : null

    if (!answer || !view) {
      return c.json({ hidden: [], caps: {}, updatedAt: null } satisfies StockResponse)
    }

    return c.json({ ...view, updatedAt: new Date(answer.fetchedAt).toISOString() } satisfies StockResponse)
  })
