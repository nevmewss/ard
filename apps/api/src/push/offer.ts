import type { GiftVolume } from '@limans/domain/cabinet'
import { pushOfferSecondsLeft, type PushOffer } from '@limans/domain/push-offer'
import { randomInt } from 'node:crypto'
import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import { db, type Tx } from '../db/client.ts'
import { pushDeliveries } from '../db/schema.ts'

export class PushTakenError extends Error {}

export type LiveOffer = { deliveryId: number; offer: PushOffer }

function offerOf(row: typeof pushDeliveries.$inferSelect): PushOffer | null {
  switch (row.offerKind) {
    // the push_deliveries checks tie gift_ml to a gift and discount_percent to a discount
    case 'gift':
      // the push_deliveries checks tie a non-empty list of 5, 10 and 100 to a gift
      return {
        kind: 'gift',
        token: row.token,
        gifts: row.gifts as GiftVolume[],
        giftMl: row.gifts![0] as GiftVolume,
      }
    case 'discount':
      return { kind: 'discount', token: row.token, percent: row.discountPercent! }
    case 'delivery':
      return { kind: 'delivery', token: row.token }
    case 'wheel':
      return { kind: 'wheel', token: row.token, wheelMl: row.wheelMl as 5 | 10 | null }
    case 'none':
      return null
  }
}

async function latestDelivery(siteId: number, browserId: string) {
  const [row] = await db
    .select()
    .from(pushDeliveries)
    .where(
      and(
        eq(pushDeliveries.siteId, siteId),
        eq(pushDeliveries.browserId, browserId),
        inArray(pushDeliveries.status, ['sent', 'unknown'])
      )
    )
    .orderBy(desc(pushDeliveries.id))
    .limit(1)
  return row ?? null
}

function secondsLeft(row: typeof pushDeliveries.$inferSelect): number {
  return pushOfferSecondsLeft(row.status === 'sent' ? row.sentAt! : row.createdAt, new Date())
}

export async function liveOffer(
  siteId: number,
  browserId: string,
  attemptOrderId: number | null
): Promise<LiveOffer | null> {
  const row = await latestDelivery(siteId, browserId)
  if (
    !row ||
    row.openedAt === null ||
    (row.orderId !== null && row.orderId !== attemptOrderId) ||
    secondsLeft(row) <= 0
  ) {
    return null
  }
  const offer = offerOf(row)
  return offer && { deliveryId: row.id, offer }
}

export async function pendingOffer(
  siteId: number,
  browserId: string
): Promise<{ token: string; text: string; secondsLeft: number } | null> {
  const row = await latestDelivery(siteId, browserId)
  // body is null for a delivery sent before the snapshot column existed, such a push has no text to show
  if (!row || row.openedAt !== null || row.body === null || offerOf(row) === null) {
    return null
  }
  const left = secondsLeft(row)
  return left > 0 ? { token: row.token, text: row.body, secondsLeft: left } : null
}

export async function openPush(siteId: number, browserId: string, token: string): Promise<PushOffer | null> {
  const [opened] = await db
    .update(pushDeliveries)
    .set({ openedAt: sql`coalesce(${pushDeliveries.openedAt}, ${new Date()})` })
    .where(
      and(eq(pushDeliveries.token, token), eq(pushDeliveries.siteId, siteId), eq(pushDeliveries.browserId, browserId))
    )
    .returning({ id: pushDeliveries.id })
  if (!opened) {
    return null
  }
  const live = await liveOffer(siteId, browserId, null)
  return live?.deliveryId === opened.id ? live.offer : null
}

export async function spinWheel(siteId: number, browserId: string, token: string): Promise<5 | 10 | null> {
  const live = await liveOffer(siteId, browserId, null)
  if (live?.offer.kind !== 'wheel' || live.offer.token !== token) {
    return null
  }
  const [spun] = await db
    .update(pushDeliveries)
    .set({ wheelMl: sql`coalesce(${pushDeliveries.wheelMl}, ${randomInt(2) === 0 ? 5 : 10})` })
    .where(eq(pushDeliveries.id, live.deliveryId))
    .returning({ wheelMl: pushDeliveries.wheelMl })
  return spun!.wheelMl as 5 | 10
}

export async function claimOffer(tx: Tx, deliveryId: number, orderId: number): Promise<boolean> {
  const claimed = await tx
    .update(pushDeliveries)
    .set({ orderId })
    .where(
      and(eq(pushDeliveries.id, deliveryId), or(isNull(pushDeliveries.orderId), eq(pushDeliveries.orderId, orderId)))
    )
    .returning({ id: pushDeliveries.id })
  return claimed.length > 0
}
