import { cabinetSource, STATUS_DONE, STATUS_FAILED, STATUS_REFUNDED } from '@limans/domain/cabinet'
import { and, asc, eq, inArray, isNotNull, isNull, lt, notInArray, or, sql } from 'drizzle-orm'
import { fetchStatus } from './cabinet/opencart.ts'
import { db } from './db/client.ts'
import { orders, sites } from './db/schema.ts'
import { env } from './env.ts'

// the owner 08.12: the total a manager changes on the phone must reach the PWA table at once, so an open order is asked
// every few minutes, and the orders on the screen are asked again when the admin opens the table (refreshShownOrders)
const RECHECK_MS = 3 * 60 * 1000
const SHOWN_RECHECK_MS = 30 * 1000
const BATCH = 100
const IN_FLIGHT = 10

/** Statuses and totals are asked only on the live server: tests and stands have no OpenCart key. */
export const orderStatusesLive = () =>
  env.GATEWAY_LIVE && env.NODE_ENV === 'production' && env.OPENCART_ACCOUNT_KEY !== undefined

const askable = and(
  eq(orders.fromApp, true),
  eq(orders.status, 'forwarded'),
  eq(orders.opencart, 'created'),
  isNotNull(orders.tildaNumber)
)

function due() {
  return and(
    askable,
    // a final status no longer moves; an order that got it before the total was stored is asked once more for the total
    or(
      isNull(orders.opencartStatusId),
      notInArray(orders.opencartStatusId, [STATUS_DONE, STATUS_FAILED, STATUS_REFUNDED]),
      isNull(orders.opencartTotal)
    ),
    or(isNull(orders.opencartStatusCheckedAt), lt(orders.opencartStatusCheckedAt, new Date(Date.now() - RECHECK_MS)))
  )
}

type Waiting = { id: number; tildaNumber: string | null; slug: string }

async function ask(order: Waiting): Promise<boolean> {
  const source = cabinetSource(order.slug)
  try {
    const answer = source ? await fetchStatus(source, order.tildaNumber!) : null
    await db
      .update(orders)
      .set({
        ...(answer?.kind === 'ok' && {
          opencartStatusId: answer.statusId,
          ...(answer.total !== null && { opencartTotal: answer.total }),
        }),
        opencartStatusCheckedAt: new Date(),
      })
      .where(eq(orders.id, order.id))
    return answer?.kind === 'ok'
  } catch (error) {
    console.error(`Status of order ${order.id} was not refreshed`, error)
    return false
  }
}

// ten requests at a time: OpenCart answers ten in about 0.3 s, a hundred one by one would hold the tick for seconds
async function askAll(waiting: Waiting[]): Promise<number> {
  let updated = 0
  for (let start = 0; start < waiting.length; start += IN_FLIGHT) {
    const answers = await Promise.all(waiting.slice(start, start + IN_FLIGHT).map(ask))
    updated += answers.filter(Boolean).length
  }
  return updated
}

const waitingOrders = () =>
  db
    .select({ id: orders.id, tildaNumber: orders.tildaNumber, slug: sites.slug })
    .from(orders)
    .innerJoin(sites, eq(sites.id, orders.siteId))

/** Asks OpenCart for the status and the total of app orders, a refusal or an outage keeps the stored ones until the next check. */
export async function refreshAppOrderStatuses(): Promise<number> {
  try {
    const waiting = await waitingOrders()
      .where(due())
      .orderBy(sql`${orders.opencartStatusCheckedAt} asc nulls first`, asc(orders.id))
      .limit(BATCH)
    return await askAll(waiting)
  } catch (error) {
    console.error('Refreshing app order statuses failed', error)
    return 0
  }
}

/** The orders the admin is looking at, final ones too: a total may still change after the status. */
export async function refreshShownOrders(ids: number[]): Promise<number> {
  if (ids.length === 0 || !orderStatusesLive()) {
    return 0
  }
  try {
    const waiting = await waitingOrders().where(
      and(
        askable,
        inArray(orders.id, ids),
        or(
          isNull(orders.opencartStatusCheckedAt),
          lt(orders.opencartStatusCheckedAt, new Date(Date.now() - SHOWN_RECHECK_MS))
        )
      )
    )
    return await askAll(waiting)
  } catch (error) {
    console.error('Refreshing shown app orders failed', error)
    return 0
  }
}
