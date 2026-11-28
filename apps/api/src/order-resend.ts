import { and, eq, gt, inArray, lt } from 'drizzle-orm'
import { db } from './db/client.ts'
import { orders } from './db/schema.ts'
import { sendToGateway } from './gateway.ts'
import { recordGatewayResult } from './order-store.ts'

const RESEND_WINDOW_MS = 5 * 60 * 60 * 1000
const RESEND_PAUSE_MS = 2 * 60 * 1000

function due() {
  const now = Date.now()
  return and(
    inArray(orders.status, ['new', 'failed']),
    gt(orders.createdAt, new Date(now - RESEND_WINDOW_MS)),
    lt(orders.sentAt, new Date(now - RESEND_PAUSE_MS))
  )
}

export async function resendFailedOrders(): Promise<number> {
  let accepted = 0
  try {
    const waiting = await db.select({ id: orders.id }).from(orders).where(due()).orderBy(orders.createdAt)
    for (const { id } of waiting) {
      try {
        const [claimed] = await db
          .update(orders)
          .set({ sentAt: new Date() })
          .where(and(eq(orders.id, id), due()))
          .returning({ gatewayBody: orders.gatewayBody })
        if (!claimed) {
          continue
        }
        const result = await sendToGateway(claimed.gatewayBody)
        await recordGatewayResult(id, result)
        accepted += result.ok ? 1 : 0
      } catch (error) {
        console.error(`Order ${id} was not resent`, error)
      }
    }
  } catch (error) {
    console.error('Resending orders failed', error)
  }
  return accepted
}
