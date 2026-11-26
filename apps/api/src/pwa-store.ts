import type { PwaEvent, PwaOpen, PwaPushState, PwaRegister, PwaSubscription } from '@limans/domain/pwa'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { db } from './db/client.ts'
import { pushSubscriptions, pwaInstalls, pwaSettings } from './db/schema.ts'

// the first value stays, a repeated press or install never moves the time
const firstValue = (column: { name: string }) =>
  sql`coalesce(${pwaInstalls}.${sql.identifier(column.name)}, excluded.${sql.identifier(column.name)})`

export async function recordPwaEvent(siteId: number, event: PwaEvent) {
  const now = new Date()
  const { values, set } = (() => {
    switch (event.kind) {
      case 'press':
      case 'ios_hint':
        return { values: { pressedAt: now }, set: { pressedAt: firstValue(pwaInstalls.pressedAt) } }
      case 'inapp_hint':
        return { values: { inappHintAt: now }, set: { inappHintAt: firstValue(pwaInstalls.inappHintAt) } }
      case 'installed':
        return { values: { installedAt: now }, set: { installedAt: firstValue(pwaInstalls.installedAt) } }
      case 'prompt_accepted':
      case 'prompt_dismissed': {
        const answer = {
          promptResult: event.kind === 'prompt_accepted' ? ('accepted' as const) : ('dismissed' as const),
          promptAt: now,
        }
        return { values: answer, set: answer }
      }
    }
  })()

  await db
    .insert(pwaInstalls)
    .values({ siteId, browserId: event.browserId, platform: event.platform, ...values })
    .onConflictDoUpdate({ target: [pwaInstalls.siteId, pwaInstalls.browserId], set })
}

export async function getPwaSettings() {
  const [settings] = await db.select().from(pwaSettings)
  if (!settings) {
    throw new Error('pwa_settings has no row, the migration inserts it')
  }
  return settings
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

// push_state_at moves only when the state changes, granted_at only the first time it becomes granted
async function applyPermission(tx: Tx, siteId: number, browserId: string, permission: PwaPushState) {
  const now = new Date()
  const row = and(eq(pwaInstalls.siteId, siteId), eq(pwaInstalls.browserId, browserId))
  // the browser still says "default" after our own "Ні", and that is no change of the answer
  const state =
    permission === 'default'
      ? sql`case when ${pwaInstalls.pushState} = 'declined' then 'declined' else 'default' end`
      : sql`${permission}`
  await tx
    .update(pwaInstalls)
    .set({
      pushState: state,
      pushStateAt: sql`case when ${pwaInstalls.pushState} is distinct from ${state} then ${now} else ${pwaInstalls.pushStateAt} end`,
      ...(permission === 'granted' && { grantedAt: sql`coalesce(${pwaInstalls.grantedAt}, ${now})` }),
    })
    .where(row)
  if (permission === 'denied' || permission === 'default') {
    await tx
      .update(pushSubscriptions)
      .set({ disabledAt: now, disabledReason: permission })
      .where(
        and(
          eq(pushSubscriptions.siteId, siteId),
          eq(pushSubscriptions.browserId, browserId),
          isNull(pushSubscriptions.disabledAt)
        )
      )
  }
}

export async function openPwa(siteId: number, open: PwaOpen, settings: { nameField: boolean; phoneField: boolean }) {
  const now = new Date()
  const noRegistration = !settings.nameField && !settings.phoneField
  return db.transaction(async tx => {
    const [row] = await tx
      .insert(pwaInstalls)
      .values({
        siteId,
        browserId: open.browserId,
        platform: open.platform,
        firstOpenAt: now,
        registeredAt: noRegistration ? now : null,
      })
      .onConflictDoUpdate({
        target: [pwaInstalls.siteId, pwaInstalls.browserId],
        set: {
          firstOpenAt: firstValue(pwaInstalls.firstOpenAt),
          registeredAt: firstValue(pwaInstalls.registeredAt),
        },
      })
      .returning({ registeredAt: pwaInstalls.registeredAt, grantedAt: pwaInstalls.grantedAt })
    if (open.permission) {
      await applyPermission(tx, siteId, open.browserId, open.permission)
    }
    const [live] = await tx
      .select({ id: pushSubscriptions.id })
      .from(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.siteId, siteId),
          eq(pushSubscriptions.browserId, open.browserId),
          isNull(pushSubscriptions.disabledAt)
        )
      )
      .limit(1)
    return { registered: row?.registeredAt != null, subscribed: live !== undefined, consented: row?.grantedAt != null }
  })
}

export async function registerPwa(
  siteId: number,
  register: PwaRegister,
  settings: { nameField: boolean; phoneField: boolean }
) {
  const row = and(eq(pwaInstalls.siteId, siteId), eq(pwaInstalls.browserId, register.browserId))
  const updated = await db
    .update(pwaInstalls)
    .set({
      registeredAt: new Date(),
      name: settings.nameField ? register.name : null,
      phone: settings.phoneField ? register.phone : null,
    })
    .where(and(row, isNull(pwaInstalls.registeredAt)))
    .returning({ id: pwaInstalls.id })
  if (updated.length > 0) {
    return 'ok'
  }
  const [existing] = await db.select({ id: pwaInstalls.id }).from(pwaInstalls).where(row)
  return existing ? 'ok' : 'unknown'
}

export async function savePwaPermission(siteId: number, browserId: string, permission: PwaPushState) {
  await db.transaction(tx => applyPermission(tx, siteId, browserId, permission))
}

export async function savePwaSubscription(
  siteId: number,
  { browserId, subscription }: PwaSubscription,
  origin: string
) {
  const values = {
    siteId,
    browserId,
    p256dh: subscription.keys.p256dh,
    auth: subscription.keys.auth,
    origin,
    disabledAt: null,
    disabledReason: null,
  }
  return db.transaction(async tx => {
    const [install] = await tx
      .select({ id: pwaInstalls.id })
      .from(pwaInstalls)
      .where(and(eq(pwaInstalls.siteId, siteId), eq(pwaInstalls.browserId, browserId)))
    if (!install) {
      return 'unknown' as const
    }
    await tx
      .insert(pushSubscriptions)
      .values({ ...values, endpoint: subscription.endpoint })
      .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: values })
    await applyPermission(tx, siteId, browserId, 'granted')
    return 'ok' as const
  })
}
