import type { OrderRequest } from '@limans/domain/order'
import type { OrderTotal } from '@limans/domain/order-total'
import { eq, sql } from 'drizzle-orm'
import { claimWin, GiftTakenError } from './cabinet/wins.ts'
import { db } from './db/client.ts'
import { orderLines, orders } from './db/schema.ts'
import type { GatewayResult } from './gateway.ts'
import { claimOffer, PushTakenError } from './push/offer.ts'
import type { OrderLine } from './order-gateway-body.ts'
import { latestVisitId } from './visit-store.ts'

export async function saveOrder(input: {
  siteId: number
  order: OrderRequest
  lines: OrderLine[]
  totals: OrderTotal
  gatewayBody: Record<string, unknown>
  giftWinId?: number
  pushDeliveryId?: number
}): Promise<number> {
  const { order, totals } = input
  const visitId = order.browserId
    ? await latestVisitId(input.siteId, order.browserId).catch(error => {
        console.error('Visit lookup failed', error instanceof Error ? error.message : error)
        return null
      })
    : null
  const values = {
    status: 'new' as const,
    orderNumber: null,
    opencart: null,
    name: order.customer.name,
    surname: order.customer.surname,
    phone: order.customer.phone,
    area: order.delivery.area,
    city: order.delivery.city,
    warehouse: order.delivery.warehouse,
    comment: order.delivery.comment,
    premiumSet: order.premiumSet,
    fop: order.fop,
    bottle: totals.bottle,
    spray: totals.spray,
    packing: totals.packing,
    fopDiscount: totals.fopDiscount,
    total: totals.total,
    paymentScreenshot: order.paymentScreenshot,
    attribution: order.attribution,
    pageUrl: order.pageUrl,
    browserId: order.browserId,
    fromApp: order.fromApp ?? false,
    visitId,
    gatewayBody: input.gatewayBody,
    sentAt: new Date(),
  }

  return db.transaction(async tx => {
    const [saved] = await tx
      .insert(orders)
      .values({ siteId: input.siteId, attemptId: order.attemptId, ...values })
      .onConflictDoUpdate({
        target: [orders.siteId, orders.attemptId],
        set: { ...values, visitId: sql`coalesce(excluded.visit_id, ${orders.visitId})` },
      })
      .returning({ id: orders.id })
    if (!saved) {
      throw new Error('order upsert returned no row')
    }
    if (input.giftWinId !== undefined && !(await claimWin(tx, input.giftWinId, saved.id))) {
      throw new GiftTakenError()
    }
    if (input.pushDeliveryId !== undefined && !(await claimOffer(tx, input.pushDeliveryId, saved.id))) {
      throw new PushTakenError()
    }
    await tx.delete(orderLines).where(eq(orderLines.orderId, saved.id))
    await tx.insert(orderLines).values(input.lines.map(line => ({ ...line, orderId: saved.id })))
    return saved.id
  })
}

export async function recordGatewayResult(orderId: number, result: GatewayResult) {
  await db
    .update(orders)
    .set(
      result.ok
        ? {
            status: 'forwarded',
            orderNumber: result.orderNumber,
            tildaNumber: result.tildaNumber,
            opencart: result.opencart,
          }
        : { status: 'failed' }
    )
    .where(eq(orders.id, orderId))
}
