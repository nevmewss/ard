import type {
  PwaConfig,
  PwaEventResponse,
  PwaOfferResponse,
  PwaOpenResponse,
  PwaPermissionResponse,
  PwaPushOpenResponse,
  PwaRegisterResponse,
  PwaSubscriptionResponse,
  PwaWheelResponse,
} from '@limans/contracts/pwa'
import {
  pwaEventSchema,
  pwaOfferQuerySchema,
  pwaOpenSchema,
  pwaPermissionSchema,
  pwaPushOpenSchema,
  pwaRegisterSchema,
  pwaSubscriptionSchema,
  pwaWheelSchema,
} from '@limans/domain/pwa'
import { and, eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { db } from '../db/client.ts'
import { orders } from '../db/schema.ts'
import { env } from '../env.ts'
import { siteFromHeader, type Site } from '../middleware/site.ts'
import { liveOffer, openPush, pendingOffer, spinWheel } from '../push/offer.ts'
import {
  getPwaSettings,
  openPwa,
  recordPwaEvent,
  registerPwa,
  savePwaPermission,
  savePwaSubscription,
} from '../pwa-store.ts'

const originSchema = z.url({ protocol: /^https?$/ }).transform(url => new URL(url).origin)

export const pwaRoute = new Hono<{ Variables: { site: Site } }>()
  .use(siteFromHeader)
  .post('/events', async c => {
    const raw: unknown = await c.req.json().catch(() => undefined)
    const parsed = pwaEventSchema.safeParse(raw)
    if (!parsed.success) {
      return c.json({ error: 'invalid_event' } satisfies PwaEventResponse, 400)
    }

    await recordPwaEvent(c.get('site').id, parsed.data)
    return c.json({ ok: true } satisfies PwaEventResponse)
  })
  .get('/config', async c => {
    const settings = await getPwaSettings()
    return c.json({
      installPlace: settings.installPlace,
      nameField: settings.nameField,
      phoneField: settings.phoneField,
      vapidPublicKey: env.VAPID_PUBLIC_KEY ?? '',
    } satisfies PwaConfig)
  })
  .post('/open', async c => {
    const raw: unknown = await c.req.json().catch(() => undefined)
    const parsed = pwaOpenSchema.safeParse(raw)
    if (!parsed.success) {
      return c.json({ error: 'invalid_open' } satisfies PwaOpenResponse, 400)
    }

    const settings = await getPwaSettings()
    const { registered, subscribed, consented } = await openPwa(c.get('site').id, parsed.data, settings)
    return c.json({
      registrationRequired: !registered,
      nameField: settings.nameField,
      phoneField: settings.phoneField,
      subscribed,
      consented,
      vapidPublicKey: env.VAPID_PUBLIC_KEY ?? '',
    } satisfies PwaOpenResponse)
  })
  .post('/register', async c => {
    const raw: unknown = await c.req.json().catch(() => undefined)
    const settings = await getPwaSettings()
    const parsed = pwaRegisterSchema.safeParse(
      raw && typeof raw === 'object'
        ? { ...raw, ...(!settings.nameField && { name: undefined }), ...(!settings.phoneField && { phone: undefined }) }
        : raw
    )
    if (
      !parsed.success ||
      (settings.nameField && parsed.data.name === undefined) ||
      (settings.phoneField && parsed.data.phone === undefined)
    ) {
      return c.json({ error: 'invalid_registration' } satisfies PwaRegisterResponse, 400)
    }

    if ((await registerPwa(c.get('site').id, parsed.data, settings)) === 'unknown') {
      return c.json({ error: 'unknown_install' } satisfies PwaRegisterResponse, 404)
    }
    return c.json({ ok: true } satisfies PwaRegisterResponse)
  })
  .post('/subscription', async c => {
    const raw: unknown = await c.req.json().catch(() => undefined)
    const parsed = pwaSubscriptionSchema.safeParse(raw)
    const origin = originSchema.safeParse(c.req.header('x-site-origin'))
    if (!parsed.success || !origin.success) {
      return c.json({ error: 'invalid_subscription' } satisfies PwaSubscriptionResponse, 400)
    }

    if ((await savePwaSubscription(c.get('site').id, parsed.data, origin.data)) === 'unknown') {
      return c.json({ error: 'unknown_install' } satisfies PwaSubscriptionResponse, 404)
    }
    return c.json({ ok: true } satisfies PwaSubscriptionResponse)
  })
  .post('/permission', async c => {
    const raw: unknown = await c.req.json().catch(() => undefined)
    const parsed = pwaPermissionSchema.safeParse(raw)
    if (!parsed.success) {
      return c.json({ error: 'invalid_permission' } satisfies PwaPermissionResponse, 400)
    }

    await savePwaPermission(c.get('site').id, parsed.data.browserId, parsed.data.permission)
    return c.json({ ok: true } satisfies PwaPermissionResponse)
  })
  .post('/push-open', async c => {
    const raw: unknown = await c.req.json().catch(() => undefined)
    const parsed = pwaPushOpenSchema.safeParse(raw)
    if (!parsed.success) {
      return c.json({ error: 'invalid_push_open' } satisfies PwaPushOpenResponse, 400)
    }

    const offer = await openPush(c.get('site').id, parsed.data.browserId, parsed.data.token)
    return c.json({ offer } satisfies PwaPushOpenResponse)
  })
  .get('/offer', async c => {
    const parsed = pwaOfferQuerySchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json({ error: 'invalid_offer_query' } satisfies PwaOfferResponse, 400)
    }

    const site = c.get('site')
    const { browserId, attemptId } = parsed.data
    const [saved] = attemptId
      ? await db
          .select({ id: orders.id })
          .from(orders)
          .where(and(eq(orders.siteId, site.id), eq(orders.attemptId, attemptId)))
      : []
    const live = await liveOffer(site.id, browserId, saved?.id ?? null)
    return c.json({
      offer: live?.offer ?? null,
      pending: await pendingOffer(site.id, browserId),
    } satisfies PwaOfferResponse)
  })
  .post('/wheel', async c => {
    const raw: unknown = await c.req.json().catch(() => undefined)
    const parsed = pwaWheelSchema.safeParse(raw)
    if (!parsed.success) {
      return c.json({ error: 'invalid_wheel' } satisfies PwaWheelResponse, 400)
    }

    const wheelMl = await spinWheel(c.get('site').id, parsed.data.browserId, parsed.data.token)
    return wheelMl === null
      ? c.json({ error: 'offer_gone' } satisfies PwaWheelResponse, 409)
      : c.json({ wheelMl } satisfies PwaWheelResponse)
  })
