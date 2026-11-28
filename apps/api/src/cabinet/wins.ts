import { kyivMonth, type GiftVolume } from '@limans/domain/cabinet'
import { and, count, eq, isNull, or } from 'drizzle-orm'
import { db, type Tx } from '../db/client.ts'
import { cabinetWins } from '../db/schema.ts'

export class GiftTakenError extends Error {}

export type Win = { id: number; month: string; volumeMl: GiftVolume; orderId: number | null }

const columns = {
  id: cabinetWins.id,
  month: cabinetWins.month,
  volumeMl: cabinetWins.volumeMl,
  orderId: cabinetWins.orderId,
}

function asWin(row: { id: number; month: string; volumeMl: number; orderId: number | null }): Win {
  return { ...row, volumeMl: row.volumeMl as GiftVolume }
}

export async function currentWin(phone9: string, siteId: number): Promise<Win | null> {
  const [row] = await db
    .select(columns)
    .from(cabinetWins)
    .where(
      and(eq(cabinetWins.phone9, phone9), eq(cabinetWins.siteId, siteId), eq(cabinetWins.month, kyivMonth(new Date())))
    )
  return row ? asWin(row) : null
}

export async function recordWin(phone9: string, siteId: number, volumeMl: GiftVolume): Promise<Win> {
  const month = kyivMonth(new Date())
  await db.insert(cabinetWins).values({ phone9, siteId, month, volumeMl }).onConflictDoNothing()
  const win = await currentWin(phone9, siteId)
  if (!win) {
    throw new Error('cabinet win was not saved')
  }
  return win
}

/** The unused win of this month that an order can carry. `attemptOrderId` is the order row of the same attemptId, so a retry carries the gift again. */
export async function giftForOrder(phone9: string, siteId: number, attemptOrderId: number | null): Promise<Win | null> {
  const win = await currentWin(phone9, siteId)
  if (!win || (win.orderId !== null && win.orderId !== attemptOrderId)) {
    return null
  }
  return win
}

/** Takes the gift for an order in the same transaction that saves the order, false when another order already holds it. */
export async function claimWin(tx: Tx, winId: number, orderId: number): Promise<boolean> {
  const claimed = await tx
    .update(cabinetWins)
    .set({ orderId })
    .where(and(eq(cabinetWins.id, winId), or(isNull(cabinetWins.orderId), eq(cabinetWins.orderId, orderId))))
    .returning({ id: cabinetWins.id })
  return claimed.length > 0
}

export async function receivedGifts(phone9: string, siteId: number): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(cabinetWins)
    .where(and(eq(cabinetWins.phone9, phone9), eq(cabinetWins.siteId, siteId)))
  return row?.value ?? 0
}
