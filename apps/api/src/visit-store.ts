import { VISIT_IDLE_END_MS, markSeconds, type VisitPause } from '@limans/domain/visit'
import { and, desc, eq, gte, sql } from 'drizzle-orm'
import { db } from './db/client.ts'
import { visits } from './db/schema.ts'

function openVisit(siteId: number, browserId: string, now: Date) {
  return db
    .select({ id: visits.id, lastMarkAt: visits.lastMarkAt })
    .from(visits)
    .where(
      and(
        eq(visits.siteId, siteId),
        eq(visits.browserId, browserId),
        gte(visits.lastMarkAt, new Date(now.getTime() - VISIT_IDLE_END_MS))
      )
    )
    .orderBy(desc(visits.lastMarkAt))
    .limit(1)
}

export async function latestVisitId(siteId: number, browserId: string): Promise<number | null> {
  const [visit] = await openVisit(siteId, browserId, new Date())
  return visit?.id ?? null
}

export async function markVisit(input: { siteId: number; browserId: string; pause: VisitPause | null }) {
  const now = new Date()
  const [visit] = await openVisit(input.siteId, input.browserId, now)
  if (!visit) {
    await db.insert(visits).values({
      siteId: input.siteId,
      browserId: input.browserId,
      startedAt: now,
      lastMarkAt: now,
    })
    return
  }
  await db
    .update(visits)
    .set({
      activeSeconds: sql`${visits.activeSeconds} + ${markSeconds(now.getTime() - visit.lastMarkAt.getTime())}`,
      lastMarkAt: now,
      ...(input.pause ? { pauses: sql`${visits.pauses} || ${JSON.stringify([input.pause])}::jsonb` } : {}),
    })
    .where(eq(visits.id, visit.id))
}
