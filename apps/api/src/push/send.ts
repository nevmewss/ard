import { PUSH_LATE_MS, pushDue, pushMoments, type PushDevice } from '@limans/domain/push-schedule'
import { and, desc, eq, isNotNull, isNull } from 'drizzle-orm'
import webpush from 'web-push'
import { db } from '../db/client.ts'
import { pushDeliveries, pushSubscriptions, pushTemplates, pwaInstalls, sites } from '../db/schema.ts'
import { env } from '../env.ts'
import { buildPushPayload, newPushToken, pushText } from './payload.ts'

const PUSH_PARALLEL = 10
const PUSH_TTL_SECONDS = 24 * 60 * 60
const PUSH_TIMEOUT_MS = 10_000

export type PushTarget = { endpoint: string; p256dh: string; auth: string }
export type PushTransport = (target: PushTarget, payload: string) => Promise<number>
export type PushTemplate = typeof pushTemplates.$inferSelect
export type PushRecipient = PushDevice &
  PushTarget & { subscriptionId: number; origin: string; siteTitle: string; siteSlug: string }

function vapidDetails() {
  const { VAPID_SUBJECT: subject, VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } = env
  return subject && publicKey && privateKey ? { subject, publicKey, privateKey } : null
}

export function pushIsConfigured() {
  return vapidDetails() !== null
}

export const webPushTransport: PushTransport = async (target, payload) => {
  const vapid = vapidDetails()
  if (!vapid) {
    throw new Error('VAPID keys are not set')
  }
  try {
    const result = await webpush.sendNotification(
      { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
      payload,
      { TTL: PUSH_TTL_SECONDS, vapidDetails: vapid, timeout: PUSH_TIMEOUT_MS }
    )
    return result.statusCode
  } catch (error) {
    if (error instanceof webpush.WebPushError) {
      return error.statusCode
    }
    throw error
  }
}

export async function loadPushRecipients(): Promise<PushRecipient[]> {
  const rows = await db
    .selectDistinctOn([pushSubscriptions.siteId, pushSubscriptions.browserId], {
      siteId: pushSubscriptions.siteId,
      browserId: pushSubscriptions.browserId,
      grantedAt: pwaInstalls.grantedAt,
      subscriptionId: pushSubscriptions.id,
      endpoint: pushSubscriptions.endpoint,
      p256dh: pushSubscriptions.p256dh,
      auth: pushSubscriptions.auth,
      origin: pushSubscriptions.origin,
      siteTitle: sites.title,
      siteSlug: sites.slug,
    })
    .from(pwaInstalls)
    .innerJoin(
      pushSubscriptions,
      and(
        eq(pushSubscriptions.siteId, pwaInstalls.siteId),
        eq(pushSubscriptions.browserId, pwaInstalls.browserId),
        isNull(pushSubscriptions.disabledAt)
      )
    )
    .innerJoin(sites, eq(sites.id, pwaInstalls.siteId))
    .where(eq(pwaInstalls.pushState, 'granted'))
    .orderBy(pushSubscriptions.siteId, pushSubscriptions.browserId, desc(pushSubscriptions.id))
  // granted_at is set in the same update as push_state granted, the nullable column type is the only reason for the filter
  return rows.flatMap(row => (row.grantedAt ? [{ ...row, grantedAt: row.grantedAt }] : []))
}

export async function deliverPush(
  template: PushTemplate,
  recipient: PushRecipient,
  slot: Date,
  transport: PushTransport
): Promise<'skipped' | 'sent' | 'gone' | 'failed'> {
  const token = newPushToken()
  const [claimed] = await db
    .insert(pushDeliveries)
    .values({
      templateId: template.id,
      slot,
      siteId: recipient.siteId,
      browserId: recipient.browserId,
      subscriptionId: recipient.subscriptionId,
      offerKind: template.offerKind,
      giftMl: template.giftMl,
      discountPercent: template.discountPercent,
      body: pushText(template.body, recipient.siteTitle),
      token,
      status: 'sending',
    })
    .onConflictDoNothing()
    .returning({ id: pushDeliveries.id })
  if (!claimed) {
    return 'skipped'
  }

  const payload = buildPushPayload({
    siteTitle: recipient.siteTitle,
    body: template.body,
    image: template.image,
    origin: recipient.origin,
    token,
  })
  let status: 'sent' | 'gone' | 'failed'
  try {
    const code = await transport(recipient, payload)
    status = code >= 200 && code < 300 ? 'sent' : code === 404 || code === 410 ? 'gone' : 'failed'
    if (status !== 'sent') {
      console.error(`Push ${claimed.id}: the push service answered ${code}`)
    }
  } catch (error) {
    console.error(`Push ${claimed.id} was not sent`, error)
    status = 'failed'
  }

  const now = new Date()
  await db
    .update(pushDeliveries)
    .set({ status, ...(status === 'sent' && { sentAt: now }) })
    .where(eq(pushDeliveries.id, claimed.id))
  if (status === 'gone') {
    await db
      .update(pushSubscriptions)
      .set({ disabledAt: now, disabledReason: 'gone' })
      .where(eq(pushSubscriptions.id, recipient.subscriptionId))
  }
  return status
}

export async function markUnfinishedDeliveriesUnknown(): Promise<number> {
  const rows = await db
    .update(pushDeliveries)
    .set({ status: 'unknown' })
    .where(eq(pushDeliveries.status, 'sending'))
    .returning({ id: pushDeliveries.id })
  return rows.length
}

let previousTickAt: Date | null = null
let unfinishedMarked = false

export async function sendDuePushes(now = new Date(), transport: PushTransport = webPushTransport) {
  // inside the tick, so a database that is not up yet after a restart only delays it to the next tick
  if (!unfinishedMarked) {
    const unknown = await markUnfinishedDeliveriesUnknown()
    unfinishedMarked = true
    console.log(`Пуши: ${unknown} недоставленных с прошлого запуска помечены unknown`)
  }
  const templates = await db
    .select()
    .from(pushTemplates)
    .where(and(eq(pushTemplates.enabled, true), isNotNull(pushTemplates.scheduleKind)))
  const recipients = await loadPushRecipients()

  if (previousTickAt) {
    const missed = new Map<string, number>()
    const from = new Date(previousTickAt.getTime() + 1)
    const to = new Date(now.getTime() - PUSH_LATE_MS - 1)
    for (const { templateId, slot } of pushMoments(templates, recipients, from, to)) {
      const key = `${slot.toISOString()} шаблон ${templateId}`
      missed.set(key, (missed.get(key) ?? 0) + 1)
    }
    for (const [key, count] of missed) {
      console.log(`Пуши: пропущено, момент ${key}, получателей ${count}`)
    }
  }
  previousTickAt = now

  const templateById = new Map(templates.map(template => [template.id, template]))
  const recipientByDevice = new Map(
    recipients.map(recipient => [`${recipient.siteId}:${recipient.browserId}`, recipient])
  )
  const due = pushDue(templates, recipients, now)

  let next = 0
  const worker = async () => {
    while (next < due.length) {
      const moment = due[next++]!
      const template = templateById.get(moment.templateId)!
      const recipient = recipientByDevice.get(`${moment.siteId}:${moment.browserId}`)!
      try {
        await deliverPush(template, recipient, moment.slot, transport)
      } catch (error) {
        console.error(`Push for template ${moment.templateId} was not delivered`, error)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(PUSH_PARALLEL, due.length) }, worker))
}
