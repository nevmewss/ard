import { and, asc, eq, inArray } from 'drizzle-orm'
import { createMiddleware } from 'hono/factory'
import { db } from '../db/client.ts'
import { sections, siteSections, sites } from '../db/schema.ts'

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

// the header is checked as before (CAT-22), a site with rows in site_sections then shows its switched on sections instead
export const siteSectionsFromHeader = createMiddleware<{
  Variables: { site: Site; sectionIds: number[] }
}>(async (c, next) => {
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

  const own = await managedSectionIds(c.get('site').id)
  c.set('sectionIds', own ?? [...idOf.values()])
  await next()
})

// null - the site has no rows in site_sections and its sections come from the header.
// These are the sections whose products the site sells: a switched on combined section brings the products of its
// parts even when the parts themselves are switched off.
export async function managedSectionIds(siteId: number): Promise<number[] | null> {
  const listed = await listedSections(siteId)
  if (listed === null) {
    return null
  }
  const parts = [...new Set(listed.flatMap(row => row.parts))]
  const partRows =
    parts.length === 0 ? [] : await db.select({ id: sections.id }).from(sections).where(inArray(sections.slug, parts))
  const ids = new Set([
    ...listed.filter(row => row.parts.length === 0).map(row => row.id),
    ...partRows.map(row => row.id),
  ])
  return [...ids]
}

// null - the site has no rows in site_sections; otherwise its switched on sections, combined ones with their parts
export async function listedSections(
  siteId: number
): Promise<{ id: number; slug: string; title: string; parts: string[] }[] | null> {
  const rows = await db
    .select({
      id: sections.id,
      slug: sections.slug,
      title: sections.title,
      parts: sections.parts,
      enabled: siteSections.enabled,
    })
    .from(siteSections)
    .innerJoin(sections, eq(sections.id, siteSections.sectionId))
    .where(eq(siteSections.siteId, siteId))
    .orderBy(asc(siteSections.position))
  if (rows.length === 0) {
    return null
  }
  return rows.filter(row => row.enabled).map(({ id, slug, title, parts }) => ({ id, slug, title, parts }))
}

export async function siteMenu(siteId: number) {
  return db
    .select({
      section: sections.slug,
      title: siteSections.menuTitle,
      volume: siteSections.menuVolume,
      note: siteSections.menuNote,
      pageTitle: siteSections.pageTitle,
    })
    .from(siteSections)
    .innerJoin(sections, eq(sections.id, siteSections.sectionId))
    .where(and(eq(siteSections.siteId, siteId), eq(siteSections.enabled, true)))
    .orderBy(asc(siteSections.position))
}
