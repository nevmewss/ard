import type { StockResponse } from '@limans/contracts/stock'
import { staticStock, stockView } from '@limans/domain/stock'
import { cleanBrowserId, cleanPause, isBotUserAgent } from '@limans/domain/visit'
import { and, eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { db } from '../db/client.ts'
import { products, sections, siteProducts, siteSettings } from '../db/schema.ts'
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
      .select({ sku: products.sku, section: sections.slug })
      .from(products)
      .innerJoin(siteProducts, and(eq(siteProducts.productId, products.id), eq(siteProducts.siteId, site.id)))
      .innerJoin(sections, eq(sections.id, products.sectionId))
      .where(shownOnSite(site.id, c.get('sectionIds')))

    // sections of the site whose stock is not tied to OpenCart: always shown, capped by a static number (ST-15)
    const [staticRow] = await db
      .select({ value: siteSettings.value })
      .from(siteSettings)
      .where(and(eq(siteSettings.siteId, site.id), eq(siteSettings.key, 'stock.staticSections')))
    const staticSections = new Set(Array.isArray(staticRow?.value) ? (staticRow.value as string[]) : [])
    const staticCaps = Object.fromEntries(
      rows.filter(row => staticSections.has(row.section)).map(row => [row.sku, staticStock(row.sku)])
    )
    const fedSkus = rows.filter(row => !staticSections.has(row.section)).map(row => row.sku)

    const answer = await stockFeed.read()

    const browserId = cleanBrowserId(c.req.header('x-browser-id'))
    if (browserId && !isBotUserAgent(c.req.header('user-agent'))) {
      const pause = cleanPause(c.req.header('x-pause-at'), c.req.header('x-pause-seconds'))
      markVisit({ siteId: site.id, browserId, pause }).catch(error => {
        console.error('Visit mark failed', error instanceof Error ? error.message : error)
      })
    }

    const view = answer ? stockView(fedSkus, answer.payload) : null

    if (!answer || !view) {
      return c.json({ hidden: [], caps: staticCaps, updatedAt: null } satisfies StockResponse)
    }

    return c.json({
      hidden: view.hidden,
      caps: { ...view.caps, ...staticCaps },
      updatedAt: new Date(answer.fetchedAt).toISOString(),
    } satisfies StockResponse)
  })
