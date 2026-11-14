import { eq, inArray } from 'drizzle-orm'
import { createMiddleware } from 'hono/factory'
import { db } from '../db/client.ts'
import { sections, sites } from '../db/schema.ts'

export type Site = typeof sites.$inferSelect

export const siteFromHeader = createMiddleware<{ Variables: { site: Site } }>(async (c, next) => {
  const slug = c.req.header('x-site')
  if (!slug) {
    return c.json({ error: 'X-Site header is missing' }, 400)
  }

  const [site] = await db.select().from(sites).where(eq(sites.slug, slug))
  if (!site) {
    return c.json({ error: `Unknown site ${slug}` }, 404)
  }

  c.set('site', site)
  await next()
})

export const siteSectionsFromHeader = createMiddleware<{ Variables: { sectionIds: number[] } }>(async (c, next) => {
  const slugs = (c.req.header('x-site-sections') ?? '')
    .split(',')
    .map(slug => slug.trim())
    .filter(slug => slug !== '')
  if (slugs.length === 0) {
    return c.json({ error: 'X-Site-Sections header is missing' }, 400)
  }

  const rows = await db
    .select({ id: sections.id, slug: sections.slug })
    .from(sections)
    .where(inArray(sections.slug, slugs))
  const idOf = new Map(rows.map(row => [row.slug, row.id]))
  const unknown = slugs.find(slug => !idOf.has(slug))
  if (unknown !== undefined) {
    return c.json({ error: `Unknown section ${unknown}` }, 400)
  }

  c.set('sectionIds', [...idOf.values()])
  await next()
})
