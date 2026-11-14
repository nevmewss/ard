import type { LeadRequest } from '@limans/domain/lead'
import { eq } from 'drizzle-orm'
import { db } from './db/client.ts'
import { leads } from './db/schema.ts'

export async function saveLead(input: {
  siteId: number
  lead: LeadRequest
  gatewayBody: Record<string, unknown>
}): Promise<number> {
  const { lead } = input
  const values = {
    kind: lead.kind,
    status: 'new' as const,
    name: lead.name ?? null,
    phone: lead.phone ?? null,
    message: lead.message,
    pageUrl: lead.pageUrl,
    attribution: lead.attribution,
    gatewayBody: input.gatewayBody,
    sentAt: new Date(),
  }

  const [saved] = await db
    .insert(leads)
    .values({ siteId: input.siteId, attemptId: lead.attemptId, ...values })
    .onConflictDoUpdate({ target: [leads.siteId, leads.attemptId], set: values })
    .returning({ id: leads.id })
  if (!saved) {
    throw new Error('lead upsert returned no row')
  }
  return saved.id
}

export async function recordLeadResult(leadId: number, ok: boolean) {
  await db
    .update(leads)
    .set({ status: ok ? 'forwarded' : 'failed' })
    .where(eq(leads.id, leadId))
}
