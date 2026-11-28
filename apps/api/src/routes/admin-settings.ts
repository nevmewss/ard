import type { AdminSettingEntry, AdminSettingsResponse } from '@limans/contracts/admin-settings'
import { isPixelKey } from '@limans/domain/site-settings'
import { asc } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { readSettings, saveSettings } from '../admin/settings.ts'
import { db } from '../db/client.ts'
import { sites } from '../db/schema.ts'
import { requireAccountOrBuyer, type AdminEnv } from '../middleware/admin-session.ts'

const requestSchema = z.strictObject({
  changes: z
    .array(
      z
        .strictObject({ key: z.string(), site: z.string().nullable(), value: z.unknown() })
        .refine(change => 'value' in change)
    )
    .min(1),
})

const withoutPixels = (settings: AdminSettingEntry[]) => settings.filter(entry => !isPixelKey(entry.key))
const onlyPixels = (settings: AdminSettingEntry[]) => settings.filter(entry => isPixelKey(entry.key))

async function buyerView(settings: AdminSettingEntry[]) {
  const rows = await db.select({ slug: sites.slug, title: sites.title }).from(sites).orderBy(asc(sites.id))
  return { settings: onlyPixels(settings), sites: rows } satisfies AdminSettingsResponse
}

export const settingsRoute = new Hono<AdminEnv>()
  .use(requireAccountOrBuyer)
  .get('/', async c => {
    const settings = await readSettings()
    const account = c.get('account')
    if (account.isBuyer) {
      return c.json(await buyerView(settings))
    }
    return c.json({
      settings: account.isOwner ? settings : withoutPixels(settings),
    } satisfies AdminSettingsResponse)
  })
  .put('/', async c => {
    const parsed = requestSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies AdminSettingsResponse, 400)
    }
    const account = c.get('account')
    if (account.isBuyer && parsed.data.changes.some(change => !isPixelKey(change.key))) {
      return c.json({ error: 'buyers_pixels_only' } satisfies AdminSettingsResponse, 403)
    }
    if (!account.isOwner && !account.isBuyer && parsed.data.changes.some(change => isPixelKey(change.key))) {
      return c.json({ error: 'owners_only' } satisfies AdminSettingsResponse, 403)
    }
    const result = await saveSettings(parsed.data.changes as Parameters<typeof saveSettings>[0], account.id)
    if (!result.ok) {
      return c.json(
        (result.error === 'invalid_request'
          ? { error: 'invalid_request' }
          : { error: 'invalid_settings', problems: result.problems }) satisfies AdminSettingsResponse,
        400
      )
    }
    if (account.isBuyer) {
      return c.json(await buyerView(result.settings))
    }
    return c.json({
      settings: account.isOwner ? result.settings : withoutPixels(result.settings),
    } satisfies AdminSettingsResponse)
  })
