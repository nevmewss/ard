import type {
  AdminPushImageResponse,
  AdminPushTemplateDeleteResponse,
  AdminPushTemplateResponse,
  AdminPushTemplatesResponse,
  AdminPwaLeadsResponse,
  AdminPwaSettingsResponse,
} from '@limans/contracts/admin-pwa'
import { PWA_INSTALL_PLACES } from '@limans/domain/pwa'
import { PWA_ORDER_STATUS_IDS, type PwaOrderStatus } from '@limans/domain/pwa-stats'
import { pushTemplateProblems, pushTemplateSchema } from '@limans/domain/push-template'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import {
  createTemplate,
  deleteTemplate,
  listTemplates,
  pwaLeads,
  pwaStats,
  readPwaSettings,
  saveTemplateImage,
  savePwaSettings,
  updateTemplate,
} from '../admin/pwa.ts'
import { requireAccount, type AdminEnv } from '../middleware/admin-session.ts'

const IMAGE_MAX_BYTES = 5 * 1024 * 1024
const BODY_MAX_BYTES = IMAGE_MAX_BYTES + 1024 * 1024

const settingsSchema = z.strictObject({
  nameField: z.boolean(),
  phoneField: z.boolean(),
  installPlace: z.enum(PWA_INSTALL_PLACES),
})

const templateId = z
  .string()
  .regex(/^[1-9]\d{0,9}$/)
  .transform(Number)
  .refine(id => id <= 2_147_483_647)

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(value => {
    const date = new Date(`${value}T00:00:00Z`)
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  })

function param<T extends z.ZodType>(schema: T) {
  return z.preprocess(value => (value === '' ? undefined : value), schema.optional())
}

const leadsQuerySchema = z.object({
  sites: param(z.string()),
  from: param(day),
  to: param(day),
  push: param(z.enum(['granted', 'denied', 'none'])),
  bought: param(z.enum(['yes', 'no'])),
  device: param(z.enum(['iphone', 'android', 'computer'])),
  q: param(z.string().trim().min(1).max(64)),
  status: param(z.enum(Object.keys(PWA_ORDER_STATUS_IDS) as [PwaOrderStatus, ...PwaOrderStatus[]])),
  pushOrder: param(z.enum(['yes', 'no'])),
  removed: param(z.enum(['yes', 'no'])),
  page: param(
    z
      .string()
      .regex(/^[1-9]\d{0,5}$/)
      .transform(Number)
  ),
})

const tooLarge = { error: 'too_large' } satisfies AdminPushImageResponse

export const adminPwaRoute = new Hono<AdminEnv>()
  .use(requireAccount)
  .get('/templates', async c => c.json({ templates: await listTemplates() } satisfies AdminPushTemplatesResponse))
  .post('/templates/image', bodyLimit({ maxSize: BODY_MAX_BYTES, onError: c => c.json(tooLarge, 413) }), async c => {
    const form = await c.req.parseBody().catch(() => undefined)
    const file = form?.file
    if (!(file instanceof File)) {
      return c.json({ error: 'invalid_request' } satisfies AdminPushImageResponse, 400)
    }
    if (file.size > IMAGE_MAX_BYTES) {
      return c.json(tooLarge, 413)
    }
    const saved = await saveTemplateImage(Buffer.from(await file.arrayBuffer()))
    return saved.ok
      ? c.json({ path: saved.path } satisfies AdminPushImageResponse)
      : c.json({ error: 'invalid_image' } satisfies AdminPushImageResponse, 400)
  })
  .post('/templates', async c => {
    const raw: unknown = await c.req.json().catch(() => undefined)
    const parsed = pushTemplateSchema.safeParse(raw)
    if (!parsed.success) {
      return c.json(
        { error: 'invalid_template', problems: pushTemplateProblems(raw) } satisfies AdminPushTemplateResponse,
        400
      )
    }
    const result = await createTemplate(parsed.data, c.get('account').id)
    return result.ok
      ? c.json({ template: result.template } satisfies AdminPushTemplateResponse, 201)
      : c.json({ error: result.error, problems: result.problems } satisfies AdminPushTemplateResponse, 400)
  })
  .put('/templates/:id', async c => {
    const id = templateId.safeParse(c.req.param('id'))
    const raw: unknown = await c.req.json().catch(() => undefined)
    const parsed = pushTemplateSchema.safeParse(raw)
    if (!id.success) {
      return c.json({ error: 'invalid_request' } satisfies AdminPushTemplateResponse, 400)
    }
    if (!parsed.success) {
      return c.json(
        { error: 'invalid_template', problems: pushTemplateProblems(raw) } satisfies AdminPushTemplateResponse,
        400
      )
    }
    const result = await updateTemplate(id.data, parsed.data, c.get('account').id)
    if (result.ok) {
      return c.json({ template: result.template } satisfies AdminPushTemplateResponse)
    }
    return result.error === 'not_found'
      ? c.json({ error: 'not_found' } satisfies AdminPushTemplateResponse, 404)
      : c.json({ error: result.error, problems: result.problems } satisfies AdminPushTemplateResponse, 400)
  })
  .delete('/templates/:id', async c => {
    const id = templateId.safeParse(c.req.param('id'))
    if (!id.success) {
      return c.json({ error: 'invalid_request' } satisfies AdminPushTemplateDeleteResponse, 400)
    }
    return (await deleteTemplate(id.data, c.get('account').id))
      ? c.json({ ok: true } satisfies AdminPushTemplateDeleteResponse)
      : c.json({ error: 'not_found' } satisfies AdminPushTemplateDeleteResponse, 404)
  })
  .get('/settings', async c => c.json((await readPwaSettings()) satisfies AdminPwaSettingsResponse))
  .put('/settings', async c => {
    const parsed = settingsSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies AdminPwaSettingsResponse, 400)
    }
    return c.json((await savePwaSettings(parsed.data, c.get('account').id)) satisfies AdminPwaSettingsResponse)
  })
  .get('/leads', async c => {
    const parsed = leadsQuerySchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies AdminPwaLeadsResponse, 400)
    }
    const { sites, from, to, push, bought, device, q, status, pushOrder, removed, page } = parsed.data
    const filters = {
      sites: sites?.split(',').filter(Boolean) ?? [],
      from,
      to,
      push,
      bought: bought === undefined ? undefined : bought === 'yes',
      device,
      search: q,
      orderStatus: status,
      pushOrder: pushOrder === undefined ? undefined : pushOrder === 'yes',
      removed: removed === undefined ? undefined : removed === 'yes',
      page: page ?? 1,
    }
    // the leads first: they ask OpenCart for the orders on the screen, the numbers then read the fresh totals
    const leads = await pwaLeads(filters)
    const stats = await pwaStats(filters)
    return c.json({ ...leads, stats } satisfies AdminPwaLeadsResponse)
  })
