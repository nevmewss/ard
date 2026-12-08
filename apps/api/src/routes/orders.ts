import type { OrderResponse } from '@limans/contracts/order'
import { orderRequestSchema, type OrderRequest } from '@limans/domain/order'
import { phoneLast9 } from '@limans/domain/cabinet'
import { FEE_FREE_SECTION, MIN_ORDER_PRODUCTS, orderTotal } from '@limans/domain/order-total'
import {
  pushBlockText,
  pushDiscountPrice,
  pushGifts,
  pushOrderOffer,
  type PushOrderOffer,
} from '@limans/domain/push-offer'
import { and, eq, inArray } from 'drizzle-orm'
import { Hono } from 'hono'
import { hasSuperSale } from '../admin/super-sale.ts'
import { sessionFromCookie } from '../cabinet/session-cookie.ts'
import { giftForOrder, GiftTakenError } from '../cabinet/wins.ts'
import { db } from '../db/client.ts'
import { orders, products, sections, siteProducts, superSaleProducts } from '../db/schema.ts'
import { sendToGateway } from '../gateway.ts'
import { liveOffer, PushTakenError } from '../push/offer.ts'
import { siteFromHeader, siteSectionsFromHeader, type Site } from '../middleware/site.ts'
import { orderGatewayBody, orderLines } from '../order-gateway-body.ts'
import { recordGatewayResult, saveOrder } from '../order-store.ts'
import { orderRates } from '../order-rates.ts'
import { shownOnSite } from '../shown-on-site.ts'

async function productLines(siteId: number, sectionIds: number[], lines: OrderRequest['lines']) {
  const rows = await db
    .select({
      id: products.id,
      sku: products.sku,
      title: products.title,
      price: siteProducts.price,
      section: sections.slug,
    })
    .from(products)
    .innerJoin(siteProducts, and(eq(siteProducts.productId, products.id), eq(siteProducts.siteId, siteId)))
    .innerJoin(sections, eq(sections.id, products.sectionId))
    .where(
      and(
        inArray(
          products.sku,
          lines.map(line => line.sku)
        ),
        shownOnSite(siteId, sectionIds)
      )
    )
  const bySku = new Map(rows.map(row => [row.sku, row]))
  const saleOf = new Map<string, number>()
  if (lines.some(line => line.sale) && (await hasSuperSale(siteId))) {
    const saleRows = await db
      .select({ sku: products.sku, salePrice: superSaleProducts.salePrice })
      .from(superSaleProducts)
      .innerJoin(products, eq(products.id, superSaleProducts.productId))
      .where(
        and(
          eq(superSaleProducts.siteId, siteId),
          inArray(
            products.sku,
            lines.map(line => line.sku)
          ),
          eq(products.isActive, true)
        )
      )
    for (const { sku, salePrice } of saleRows) {
      saleOf.set(sku, salePrice)
    }
  }

  return {
    unknown: lines.filter(line => !bySku.has(line.sku)).map(line => line.sku),
    found: lines.flatMap(line => {
      const row = bySku.get(line.sku)
      if (!row) {
        return []
      }
      const salePrice = line.sale ? saleOf.get(row.sku) : undefined
      const sale = salePrice !== undefined && salePrice < row.price
      return [
        {
          productId: row.id,
          sku: row.sku,
          title: row.title,
          price: sale ? salePrice : row.price,
          quantity: line.quantity,
          sale,
          ...(row.section === FEE_FREE_SECTION ? { feeFree: true } : {}),
        },
      ]
    }),
  }
}

export const ordersRoute = new Hono<{ Variables: { site: Site; sectionIds: number[] } }>()
  .use(siteFromHeader)
  .use(siteSectionsFromHeader)
  .post('/', async c => {
    const site = c.get('site')
    const project = c.req.header('x-gateway-project')
    if (!project) {
      return c.json({ error: 'X-Gateway-Project header is missing' } satisfies OrderResponse, 400)
    }

    const raw: unknown = await c.req.json().catch(() => undefined)
    const parsed = raw === undefined ? null : orderRequestSchema.safeParse(raw)
    if (!parsed?.success) {
      const fields = parsed ? [...new Set(parsed.error.issues.map(issue => issue.path.join('.')))] : []
      return c.json({ error: 'invalid_order', fields } satisfies OrderResponse, 400)
    }
    const order = parsed.data

    const [saved] = await db
      .select({ id: orders.id, status: orders.status, orderNumber: orders.orderNumber })
      .from(orders)
      .where(and(eq(orders.siteId, site.id), eq(orders.attemptId, order.attemptId)))
    if (saved?.status === 'forwarded') {
      return c.json({ orderNumber: saved.orderNumber } satisfies OrderResponse)
    }

    const { unknown, found } = await productLines(site.id, c.get('sectionIds'), order.lines)
    if (unknown.length > 0) {
      return c.json({ error: 'unknown_products', skus: unknown } satisfies OrderResponse, 422)
    }

    const { rates, premiumSetTitle } = await orderRates(site.id)
    const session = await sessionFromCookie(c, site.id)
    const attemptOrderId = saved?.id ?? null
    const priceOrder = async (offer: PushOrderOffer | null) => {
      // a push order never takes the cabinet gift, it stays for the next order without a push (PO-7)
      const gift =
        !offer && session && session.phone9 === phoneLast9(order.customer.phone)
          ? await giftForOrder(session.phone9, site.id, attemptOrderId)
          : null
      const percent = offer?.kind === 'discount' ? offer.percent : null
      const priced =
        percent === null ? found : found.map(line => ({ ...line, price: pushDiscountPrice(line.price, percent) }))
      const pushGiftMls = offer ? pushGifts(offer) : []
      // the gift of the cabinet, of the push and the prize from the game are the same 1 UAH bottle, an order carries one of them
      const totals = orderTotal({
        lines: priced,
        // several bottles of a gift push are 1 UAH each
        prize: pushGiftMls.length > 0 ? pushGiftMls.length : order.prize !== null || gift !== null,
        premiumSet: order.premiumSet,
        ...rates,
        fop: order.fop,
      })
      return { gift, lines: priced, pushGiftMls, totals }
    }

    const live =
      order.pushToken !== undefined && order.browserId !== null
        ? await liveOffer(site.id, order.browserId, attemptOrderId)
        : null
    const tokenLive = live !== null && live.offer.token === order.pushToken
    const applied = tokenLive ? pushOrderOffer(live.offer) : null
    const priced = await priceOrder(applied)
    if (priced.totals.products < MIN_ORDER_PRODUCTS) {
      return c.json({ error: 'below_minimum', minimum: MIN_ORDER_PRODUCTS } satisfies OrderResponse, 422)
    }
    const stale = order.pushToken !== undefined && !tokenLive
    if (stale || priced.totals.total !== order.expectedTotal) {
      // after a stale token the buyer redraws with the offer the device has now, so the total is that of this offer
      const shown = stale && live ? await priceOrder(pushOrderOffer(live.offer)) : priced
      return c.json(
        {
          error: 'total_changed',
          total: shown.totals.total,
          ...rates,
          ...(order.pushToken !== undefined && { pushOffer: live?.offer ?? null }),
        } satisfies OrderResponse,
        409
      )
    }

    const lines = orderLines(
      order,
      priced.lines,
      rates.premiumSetPrice,
      premiumSetTitle,
      priced.gift?.volumeMl ?? null,
      priced.pushGiftMls
    )
    const gatewayBody = orderGatewayBody({
      project,
      env: c.req.header('x-gateway-env'),
      siteSlug: site.slug,
      order,
      lines,
      totals: priced.totals,
      rates,
      push: applied ? pushBlockText(applied) : undefined,
    })
    let orderId: number
    try {
      orderId = await saveOrder({
        siteId: site.id,
        order,
        lines,
        totals: priced.totals,
        gatewayBody,
        giftWinId: priced.gift?.id,
        pushDeliveryId: tokenLive && applied ? live.deliveryId : undefined,
      })
    } catch (error) {
      if (error instanceof GiftTakenError || error instanceof PushTakenError) {
        // another order took the gift or the push offer between the check above and the save
        return c.json(
          {
            error: 'total_changed',
            total: (await priceOrder(null)).totals.total,
            ...rates,
            ...(order.pushToken !== undefined && { pushOffer: applied ? null : (live?.offer ?? null) }),
          } satisfies OrderResponse,
          409
        )
      }
      throw error
    }
    const result = await sendToGateway(gatewayBody)
    await recordGatewayResult(orderId, result)

    return result.ok
      ? c.json({ orderNumber: result.orderNumber } satisfies OrderResponse)
      : c.json({ error: 'gateway_failed' } satisfies OrderResponse, 502)
  })
