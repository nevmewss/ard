import type { LeadResponse } from '@limans/contracts/lead'
import { leadRequestSchema } from '@limans/domain/lead'
import { and, eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { db } from '../db/client.ts'
import { leads } from '../db/schema.ts'
import { sendToGateway } from '../gateway.ts'
import { leadGatewayBody } from '../lead-gateway-body.ts'
import { recordLeadResult, saveLead } from '../lead-store.ts'
import { siteFromHeader, type Site } from '../middleware/site.ts'

export const leadsRoute = new Hono<{ Variables: { site: Site } }>().use(siteFromHeader).post('/', async c => {
  const site = c.get('site')
  const project = c.req.header('x-gateway-project')
  if (!project) {
    return c.json({ error: 'X-Gateway-Project header is missing' } satisfies LeadResponse, 400)
  }

  const raw: unknown = await c.req.json().catch(() => undefined)
  const parsed = raw === undefined ? null : leadRequestSchema.safeParse(raw)
  if (!parsed?.success) {
    const fields = parsed ? [...new Set(parsed.error.issues.map(issue => issue.path.join('.')))] : []
    return c.json({ error: 'invalid_lead', fields } satisfies LeadResponse, 400)
  }
  const lead = parsed.data

  const [saved] = await db
    .select({ status: leads.status })
    .from(leads)
    .where(and(eq(leads.siteId, site.id), eq(leads.attemptId, lead.attemptId)))
  if (saved?.status === 'forwarded') {
    return c.json({ ok: true } satisfies LeadResponse)
  }

  const gatewayBody = leadGatewayBody({ project, env: c.req.header('x-gateway-env'), lead })
  const leadId = await saveLead({ siteId: site.id, lead, gatewayBody })
  const result = await sendToGateway(gatewayBody)
  await recordLeadResult(leadId, result.ok)

  return result.ok
    ? c.json({ ok: true } satisfies LeadResponse)
    : c.json({ error: 'gateway_failed' } satisfies LeadResponse, 502)
})
