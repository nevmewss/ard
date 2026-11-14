import type { AdminSitesResponse, JournalResponse } from '@limans/contracts/admin-journal'
import { asc } from 'drizzle-orm'
import { Hono } from 'hono'
import { z } from 'zod'
import { JOURNAL_PAGE_SIZE, listJournal } from '../admin/journal.ts'
import { db } from '../db/client.ts'
import { sites } from '../db/schema.ts'
import { requireAccount, requireOwner, type AdminEnv } from '../middleware/admin-session.ts'

function isRealDay(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isRealDay)

const querySchema = z.object({
  page: z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .optional(),
  sku: z.string().optional(),
  sites: z.string().optional(),
  noSite: z.enum(['0', '1']).optional(),
  from: day.optional(),
  to: day.optional(),
  tz: z.string().optional(),
  person: z.string().optional(),
})

export const journalRoute = new Hono<AdminEnv>().use(requireAccount, requireOwner).get('/', async c => {
  const parsed = querySchema.safeParse(c.req.query())
  if (!parsed.success) {
    return c.json({ error: 'invalid_request' } satisfies JournalResponse, 400)
  }
  const query = parsed.data
  const result = await listJournal({
    page: query.page ?? 1,
    sku: query.sku,
    sites: query.sites
      ?.split(',')
      .map(slug => slug.trim())
      .filter(Boolean),
    noSite: query.noSite !== '0',
    from: query.from,
    to: query.to,
    tz: query.tz,
    person: query.person,
  })
  return c.json({ ...result, pageSize: JOURNAL_PAGE_SIZE } satisfies JournalResponse)
})

export const sitesRoute = new Hono<AdminEnv>().use(requireAccount).get('/', async c => {
  const rows = await db.select({ slug: sites.slug, title: sites.title }).from(sites).orderBy(asc(sites.id))
  return c.json({ sites: rows } satisfies AdminSitesResponse)
})
