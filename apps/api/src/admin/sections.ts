import type {
  AdminSectionsList,
  AdminSectionsProblem,
  AdminSiteSection,
  AdminSiteSections,
} from '@limans/contracts/admin-sections'
import { and, asc, eq, inArray, notExists, sql } from 'drizzle-orm'
import { db } from '../db/client.ts'
import { images, products, sections, siteSections, sites } from '../db/schema.ts'
import { writeJournal } from './journal.ts'

export const SECTION_SLUG = /^[a-z][a-z0-9-]{1,29}$/
export const SECTION_TITLE_MAX = 40

type Result<T> = { ok: true; value: T } | { ok: false; problem: AdminSectionsProblem; section?: string }

function titleProblem(title: string): AdminSectionsProblem | null {
  if (title.trim() === '') {
    return 'title_empty'
  }
  return [...title].length > SECTION_TITLE_MAX ? 'title_too_long' : null
}

function withoutPhoto() {
  return notExists(db.select({ id: images.id }).from(images).where(eq(images.productId, products.id)))
}

export async function listSections(): Promise<AdminSectionsList> {
  const sectionRows = await db
    .select({ slug: sections.slug, title: sections.title, parts: sections.parts })
    .from(sections)
    .orderBy(asc(sections.id))
  const rows = await db
    .select({
      site: sites.slug,
      section: sections.slug,
      enabled: siteSections.enabled,
      menuTitle: siteSections.menuTitle,
      menuVolume: siteSections.menuVolume,
      menuNote: siteSections.menuNote,
      pageTitle: siteSections.pageTitle,
    })
    .from(siteSections)
    .innerJoin(sites, eq(sites.id, siteSections.siteId))
    .innerJoin(sections, eq(sections.id, siteSections.sectionId))
    .orderBy(asc(sites.id), asc(siteSections.position))
  const bySite = new Map<string, AdminSiteSection[]>()
  for (const { site, ...item } of rows) {
    bySite.set(site, [...(bySite.get(site) ?? []), item])
  }
  const noPhotoRows = await db
    .select({ section: sections.slug, count: sql<number>`count(*)::int` })
    .from(products)
    .innerJoin(sections, eq(sections.id, products.sectionId))
    .where(and(eq(products.isActive, true), withoutPhoto()))
    .groupBy(sections.slug)
  return {
    sections: sectionRows.map(({ parts, ...section }) => (parts.length > 0 ? { ...section, parts } : section)),
    sites: [...bySite].map(([site, items]) => ({ site, items })),
    noPhoto: Object.fromEntries(noPhotoRows.map(row => [row.section, row.count])),
  }
}

export async function createSection(slug: string, title: string, accountId: number): Promise<Result<null>> {
  if (!SECTION_SLUG.test(slug)) {
    return { ok: false, problem: 'slug_format' }
  }
  const problem = titleProblem(title)
  if (problem) {
    return { ok: false, problem }
  }
  const inserted = await db
    .insert(sections)
    .values({ slug, title: title.trim() })
    .onConflictDoNothing()
    .returning({ id: sections.id })
  if (inserted.length === 0) {
    return { ok: false, problem: 'slug_taken' }
  }
  await writeJournal({ accountId, action: `Создал раздел "${title.trim()}" (${slug})`, scope: { kind: 'none' } })
  return { ok: true, value: null }
}

// the whole list of a site: order, switches and texts of the menu tiles, a section left out is removed from the site
export async function saveSiteSections(input: AdminSiteSections, accountId: number): Promise<Result<null>> {
  const [site] = await db.select({ id: sites.id }).from(sites).where(eq(sites.slug, input.site))
  if (!site) {
    return { ok: false, problem: 'unknown_site' }
  }
  const slugs = input.items.map(item => item.section)
  const duplicate = slugs.find((slug, index) => slugs.indexOf(slug) !== index)
  if (duplicate !== undefined) {
    return { ok: false, problem: 'duplicate_section', section: duplicate }
  }
  const known =
    slugs.length === 0
      ? []
      : await db
          .select({ id: sections.id, slug: sections.slug, title: sections.title })
          .from(sections)
          .where(inArray(sections.slug, slugs))
  const sectionOf = new Map(known.map(row => [row.slug, row]))
  for (const item of input.items) {
    if (!sectionOf.has(item.section)) {
      return { ok: false, problem: 'unknown_section', section: item.section }
    }
    const problem = titleProblem(item.menuTitle) ?? titleProblem(item.pageTitle)
    if (problem) {
      return { ok: false, problem, section: item.section }
    }
    if ([...item.menuVolume].length > SECTION_TITLE_MAX || [...item.menuNote].length > SECTION_TITLE_MAX) {
      return { ok: false, problem: 'title_too_long', section: item.section }
    }
  }

  await db.transaction(async tx => {
    const before = await tx
      .select({ sectionId: siteSections.sectionId, enabled: siteSections.enabled })
      .from(siteSections)
      .where(eq(siteSections.siteId, site.id))
      .for('update')
    const wasOn = new Map(before.map(row => [row.sectionId, row.enabled]))
    await tx.delete(siteSections).where(eq(siteSections.siteId, site.id))
    if (input.items.length > 0) {
      await tx.insert(siteSections).values(
        input.items.map((item, position) => ({
          siteId: site.id,
          sectionId: sectionOf.get(item.section)!.id,
          enabled: item.enabled,
          position,
          menuTitle: item.menuTitle.trim(),
          menuVolume: item.menuVolume.trim(),
          menuNote: item.menuNote.trim(),
          pageTitle: item.pageTitle.trim(),
        }))
      )
    }
    const switched = input.items.filter(item => wasOn.get(sectionOf.get(item.section)!.id) !== item.enabled)
    const on = switched.filter(item => item.enabled).map(item => sectionOf.get(item.section)!.title)
    const off = switched.filter(item => !item.enabled).map(item => sectionOf.get(item.section)!.title)
    const parts = [
      ...(on.length > 0 ? [`включил ${on.map(title => `"${title}"`).join(', ')}`] : []),
      ...(off.length > 0 ? [`выключил ${off.map(title => `"${title}"`).join(', ')}`] : []),
    ]
    const action = parts.length > 0 ? `Разделы сайта: ${parts.join(', ')}` : 'Поменял разделы сайта'
    await writeJournal({ accountId, action, scope: { kind: 'site', siteId: site.id } }, tx)
  })
  return { ok: true, value: null }
}

// products of a section without a photo are not on any site anyway, this removes them from the admin list too
export async function pruneWithoutPhoto(
  slug: string,
  accountId: number
): Promise<Result<{ removed: number; skus: string[] }>> {
  const [section] = await db
    .select({ id: sections.id, title: sections.title })
    .from(sections)
    .where(eq(sections.slug, slug))
  if (!section) {
    return { ok: false, problem: 'unknown_section', section: slug }
  }
  return db.transaction(async tx => {
    const removed = await tx
      .update(products)
      .set({ isActive: false })
      .where(and(eq(products.sectionId, section.id), eq(products.isActive, true), withoutPhoto()))
      .returning({ sku: products.sku, title: products.title })
    if (removed.length > 0) {
      await writeJournal(
        {
          accountId,
          action: `Удалил ${removed.length} товаров без фото из раздела "${section.title}"`,
          scope: { kind: 'none' },
          products: removed.map(product => ({ sku: product.sku, title: product.title, changes: [] })),
        },
        tx
      )
    }
    return { ok: true, value: { removed: removed.length, skus: removed.map(product => product.sku) } }
  })
}
