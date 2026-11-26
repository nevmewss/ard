import { cabinetSource, STATUS_DONE, STATUS_FAILED, STATUS_REFUNDED } from '@limans/domain/cabinet'
import { and, asc, eq, isNotNull, isNull, lt, notInArray, or, sql } from 'drizzle-orm'
import { fetchStatus } from './cabinet/opencart.ts'
import { db } from './db/client.ts'
import { orders, sites } from './db/schema.ts'

const RECHECK_MS = 15 * 60 * 1000
const BATCH = 20

function due() {
  return and(
    eq(orders.fromApp, true),
    eq(orders.status, 'forwarded'),
    eq(orders.opencart, 'created'),
    isNotNull(orders.tildaNumber),
    or(
      isNull(orders.opencartStatusId),
      notInArray(orders.opencartStatusId, [STATUS_DONE, STATUS_FAILED, STATUS_REFUNDED])
    ),
    or(isNull(orders.opencartStatusCheckedAt), lt(orders.opencartStatusCheckedAt, new Date(Date.now() - RECHECK_MS)))
  )
}

/** Asks OpenCart for the status of app orders, a refusal or an outage keeps the stored one until the next check. */
export async function refreshAppOrderStatuses(): Promise<number> {
  let updated = 0
  try {
    const waiting = await db
      .select({ id: orders.id, tildaNumber: orders.tildaNumber, slug: sites.slug })
      .from(orders)
      .innerJoin(sites, eq(sites.id, orders.siteId))
      .where(due())
      .orderBy(sql`${orders.opencartStatusCheckedAt} asc nulls first`, asc(orders.id))
      .limit(BATCH)
    for (const order of waiting) {
      const source = cabinetSource(order.slug)
      try {
        const answer = source ? await fetchStatus(source, order.tildaNumber!) : null
        await db
          .update(orders)
          .set({
            ...(answer?.kind === 'ok' && { opencartStatusId: answer.statusId }),
            opencartStatusCheckedAt: new Date(),
          })
          .where(eq(orders.id, order.id))
        updated += answer?.kind === 'ok' ? 1 : 0
      } catch (error) {
        console.error(`Status of order ${order.id} was not refreshed`, error)
      }
    }
  } catch (error) {
    console.error('Refreshing app order statuses failed', error)
  }
  return updated
}
