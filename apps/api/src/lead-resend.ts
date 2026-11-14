import { and, eq, gt, inArray, lt } from 'drizzle-orm'
import { db } from './db/client.ts'
import { leads } from './db/schema.ts'
import { sendToGateway } from './gateway.ts'
import { recordLeadResult } from './lead-store.ts'

const RESEND_WINDOW_MS = 24 * 60 * 60 * 1000
const RESEND_PAUSE_MS = 2 * 60 * 1000

function due() {
  const now = Date.now()
  return and(
    inArray(leads.status, ['new', 'failed']),
    gt(leads.createdAt, new Date(now - RESEND_WINDOW_MS)),
    lt(leads.sentAt, new Date(now - RESEND_PAUSE_MS))
  )
}

export async function resendFailedLeads(): Promise<number> {
  let accepted = 0
  try {
    const waiting = await db.select({ id: leads.id }).from(leads).where(due()).orderBy(leads.createdAt)
    for (const { id } of waiting) {
      try {
        const [claimed] = await db
          .update(leads)
          .set({ sentAt: new Date() })
          .where(and(eq(leads.id, id), due()))
          .returning({ gatewayBody: leads.gatewayBody })
        if (!claimed) {
          continue
        }
        const result = await sendToGateway(claimed.gatewayBody)
        await recordLeadResult(id, result.ok)
        accepted += result.ok ? 1 : 0
      } catch (error) {
        console.error(`Lead ${id} was not resent`, error)
      }
    }
  } catch (error) {
    console.error('Resending leads failed', error)
  }
  return accepted
}
