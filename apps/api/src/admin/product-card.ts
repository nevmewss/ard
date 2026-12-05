import type {
  AdminCard,
  AdminCardField,
  AdminCardOptions,
  AdminCardSite,
  AdminCardUpdate,
} from '@limans/contracts/admin-product-card'
import { cardChanges, type CardValues } from '@limans/domain/admin-card'
import { cardFieldProblem } from '@limans/domain/admin-import'
import { cardPriceProblems, siteSectionMedians } from '@limans/domain/admin-price'
import { cleanDescriptionHtml } from '@limans/domain/description-html'
import { gelCard } from '@limans/domain/gel'
import { skuInFeed } from '@limans/domain/stock'
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { db, type Tx } from '../db/client.ts'
import { ownSection } from '../own-sections.ts'
import {
  aromaGroups,
  brands,
  collections,
  images,
  productAromaGroups,
  productCollections,
  products,
  sections,
  siteProducts,
  sites,
} from '../db/schema.ts'
import { stockFeed } from '../stock-source.ts'
import { writeJournal } from './journal.ts'
import { photoAcceptable, setPhoto } from './photos.ts'

type Executor = Pick<Tx, 'select'>

type Stored = { id: number; card: AdminCard; sectionTitle: string }

export type SaveResult =
  | { ok: true; card: AdminCard }
  | { ok: false; field: AdminCardField }
  | { ok: false; taken: string }
  | { ok: false; notInOpencart: true }
  | null

async function storedCard(executor: Executor, sku: string): Promise<Stored | null> {
  const [product] = await executor
    .select({
      id: products.id,
      sku: products.sku,
      title: products.title,
      section: sections.slug,
      sectionTitle: sections.title,
      brand: brands.title,
      descriptionHtml: products.descriptionHtml,
      isTop: products.isTop,
    })
    .from(products)
    .innerJoin(sections, eq(sections.id, products.sectionId))
    .innerJoin(brands, eq(brands.id, products.brandId))
    .where(and(eq(products.sku, sku), eq(products.isActive, true)))
  if (!product) {
    return null
  }
  const groupRows = await executor
    .select({ title: aromaGroups.title })
    .from(productAromaGroups)
    .innerJoin(aromaGroups, eq(aromaGroups.id, productAromaGroups.aromaGroupId))
    .where(eq(productAromaGroups.productId, product.id))
    .orderBy(asc(aromaGroups.id))
  const collectionRows = await executor
    .select({ slug: collections.slug })
    .from(productCollections)
    .innerJoin(collections, eq(collections.id, productCollections.collectionId))
    .where(eq(productCollections.productId, product.id))
    .orderBy(asc(collections.id))
  const siteRows = await executor
    .select({
      site: sites.slug,
      price: siteProducts.price,
      photo: images.path,
    })
    .from(siteProducts)
    .innerJoin(sites, eq(sites.id, siteProducts.siteId))
    .leftJoin(images, and(eq(images.siteId, sites.id), eq(images.productId, product.id)))
    .where(eq(siteProducts.productId, product.id))
    .orderBy(asc(sites.id))
  const [commonPhoto] = await executor
    .select({ path: images.path })
    .from(images)
    .where(and(eq(images.productId, product.id), isNull(images.siteId)))
  const { id, sectionTitle, ...card } = product
  return {
    id,
    sectionTitle,
    card: {
      ...card,
      photo: commonPhoto?.path ?? null,
      aromaGroups: groupRows.map(group => group.title),
      collections: collectionRows.map(row => row.slug),
      sites: siteRows.map((row): AdminCardSite => ({ ...row, photo: row.photo ?? null })),
    },
  }
}

export async function readCard(sku: string): Promise<AdminCard | null> {
  return (await storedCard(db, sku))?.card ?? null
}

export async function cardOptions(): Promise<AdminCardOptions> {
  const [sectionRows, brandRows, groupRows, collectionRows, priceRows] = await Promise.all([
    db
      .select({ slug: sections.slug, title: sections.title })
      .from(sections)
      .where(ownSection())
      .orderBy(asc(sections.id)),
    db.select({ title: brands.title }).from(brands).orderBy(asc(brands.id)),
    db.select({ title: aromaGroups.title }).from(aromaGroups).orderBy(asc(aromaGroups.id)),
    db.select({ slug: collections.slug, title: collections.title }).from(collections).orderBy(asc(collections.id)),
    db
      .select({ productId: products.id, section: sections.slug, site: sites.slug, price: siteProducts.price })
      .from(products)
      .innerJoin(sections, eq(sections.id, products.sectionId))
      .innerJoin(siteProducts, eq(siteProducts.productId, products.id))
      .innerJoin(sites, eq(sites.id, siteProducts.siteId))
      .where(eq(products.isActive, true)),
  ])
  const pricedProducts = new Map<number, { section: string; sites: { site: string; price: number }[] }>()
  for (const { productId, section, site, price } of priceRows) {
    const product = pricedProducts.get(productId) ?? { section, sites: [] }
    product.sites.push({ site, price })
    pricedProducts.set(productId, product)
  }
  return {
    sections: sectionRows,
    brands: brandRows.map(brand => brand.title),
    aromaGroups: groupRows.map(group => group.title),
    collections: collectionRows,
    sectionMedians: siteSectionMedians([...pricedProducts.values()]),
  }
}

function comparable(card: AdminCard, sectionTitle: string, collectionTitles: Map<string, string>): CardValues {
  return {
    sku: card.sku,
    title: card.title,
    sectionTitle,
    brand: card.brand,
    aromaGroups: card.aromaGroups,
    collections: card.collections.map(slug => collectionTitles.get(slug) ?? slug),
    descriptionHtml: cleanDescriptionHtml(card.descriptionHtml),
    isTop: card.isTop,
    photo: card.photo,
    sites: card.sites,
  }
}

type Named = { id: number; title: string }

async function findByTitle(tx: Tx, table: typeof brands | typeof aromaGroups, names: string[]): Promise<Named[]> {
  if (!names.length) {
    return []
  }
  return tx
    .select({ id: table.id, title: table.title })
    .from(table)
    .where(
      inArray(
        sql`lower(${table.title})`,
        names.map(name => name.toLowerCase())
      )
    )
    .orderBy(asc(table.id))
}

export async function createByTitle(
  tx: Tx,
  table: typeof brands | typeof aromaGroups,
  titles: string[]
): Promise<Named[]> {
  if (!titles.length) {
    return []
  }
  await tx
    .insert(table)
    .values(titles.map(title => ({ title })))
    .onConflictDoNothing()
  return findByTitle(tx, table, titles)
}

function uniqueTrimmed(names: string[]): string[] {
  const seen = new Set<string>()
  return names
    .map(name => name.trim())
    .filter(name => {
      const key = name.toLowerCase()
      return seen.has(key) ? false : (seen.add(key), true)
    })
}

type Context = {
  productId: number | null
  sku: string
  allowedSites: Set<string>
  storedSites: AdminCardSite[]
  storedPhoto: string | null
  feed: unknown
}

async function resolveUpdate(tx: Tx, update: AdminCardUpdate, isOwner: boolean, context: Context) {
  const sku = update.sku.trim()
  if (cardFieldProblem('sku', sku)) {
    return { ok: false, field: 'sku' } as const
  }
  // a gel SKU sets the section and the shape of the title itself (GEL-4, GEL-5)
  const gel = gelCard(sku, update.title.trim())
  const title = gel ? gel.title : update.title.trim()
  if (cardFieldProblem('title', title)) {
    return { ok: false, field: 'title' } as const
  }
  const sectionSlug = gel ? gel.section : update.section
  const [section] = await tx
    .select({ id: sections.id, title: sections.title })
    .from(sections)
    .where(and(eq(sections.slug, sectionSlug), ownSection()))
  if (!section) {
    return { ok: false, field: 'section' } as const
  }
  const brandTitle = update.brand.trim()
  const [brand] = await findByTitle(tx, brands, brandTitle ? [brandTitle] : [])
  if (!brandTitle || (!brand && cardFieldProblem('brand', brandTitle))) {
    return { ok: false, field: 'brand' } as const
  }
  const groupTitles = uniqueTrimmed(update.aromaGroups)
  const groups = await findByTitle(tx, aromaGroups, groupTitles)
  const known = new Set(groups.map(group => group.title.toLowerCase()))
  const newGroups = groupTitles.filter(group => !known.has(group.toLowerCase()))
  if (newGroups.length && (!isOwner || newGroups.some(group => cardFieldProblem('group', group)))) {
    return { ok: false, field: 'aromaGroups' } as const
  }
  const knownCollections = await tx
    .select({ id: collections.id, slug: collections.slug, title: collections.title })
    .from(collections)
    .orderBy(asc(collections.id))
  const wantedCollections = update.collections === undefined ? null : new Set(update.collections)
  if (wantedCollections && [...wantedCollections].some(slug => !knownCollections.some(item => item.slug === slug))) {
    return { ok: false, field: 'collections' } as const
  }
  const listed = update.sites.map(site => site.site)
  if (
    listed.length !== context.allowedSites.size ||
    new Set(listed).size !== listed.length ||
    listed.some(slug => !context.allowedSites.has(slug))
  ) {
    return { ok: false, field: 'sites' } as const
  }
  const photoChecks = [
    { path: update.photo, stored: context.storedPhoto, site: null },
    ...update.sites.map(site => ({
      path: site.photo,
      stored: context.storedSites.find(item => item.site === site.site)?.photo ?? null,
      site: site.site,
    })),
  ]
  for (const check of photoChecks) {
    if (check.path === undefined || check.path === null || check.path === check.stored) {
      continue
    }
    if (
      context.productId === null ||
      !(await photoAcceptable(check.path, check.stored, {
        sku: context.sku,
        productId: context.productId,
        site: check.site,
      }))
    ) {
      return { ok: false, field: 'photo' } as const
    }
  }
  if (cardPriceProblems({ sites: update.sites }).length) {
    return { ok: false, field: 'prices' } as const
  }
  const [owner] = await tx
    .select({ id: products.id, title: products.title })
    .from(products)
    .where(and(eq(products.sku, sku), eq(products.isActive, true)))
  if (owner && owner.id !== context.productId) {
    return { ok: false, taken: owner.title } as const
  }
  // gels are on test without OpenCart (28.11), a gel SKU is not looked up there
  if (!gel && sku !== context.sku && skuInFeed(context.feed, sku) === false) {
    return { ok: false, notInOpencart: true } as const
  }
  return {
    ok: true,
    sku,
    title,
    section,
    sectionSlug,
    brand,
    brandTitle,
    groups,
    newGroups,
    knownCollections,
    wantedCollections,
  } as const
}

type Resolved = Extract<Awaited<ReturnType<typeof resolveUpdate>>, { ok: true }>

async function namedRefs(tx: Tx, resolved: Resolved) {
  const brand = resolved.brand ?? (await createByTitle(tx, brands, [resolved.brandTitle]))[0]
  if (!brand) {
    throw new Error(`Brand ${resolved.brandTitle} was not created`)
  }
  const groups = resolved.newGroups.length
    ? [...resolved.groups, ...(await createByTitle(tx, aromaGroups, resolved.newGroups))].sort((a, b) => a.id - b.id)
    : resolved.groups
  return { brand, groups }
}

function journalAction(head: string, newBrand: string | null, newGroups: string[]): string {
  return [
    head,
    newBrand ? `новый бренд ${newBrand}` : null,
    newGroups.length === 1 ? `новая группа ${newGroups[0]}` : null,
    newGroups.length > 1 ? `новые группы ${newGroups.join(', ')}` : null,
  ]
    .filter(part => part !== null)
    .join(', ')
}

async function siteIds(tx: Tx): Promise<Map<string, number>> {
  return new Map((await tx.select({ id: sites.id, slug: sites.slug }).from(sites)).map(site => [site.slug, site.id]))
}

export async function saveCard(
  sku: string,
  update: AdminCardUpdate,
  account: { id: number; isOwner: boolean }
): Promise<SaveResult> {
  const feed = update.sku.trim() === sku ? null : ((await stockFeed.read())?.payload ?? null)
  const result = await db.transaction(async (tx): Promise<SaveResult | { ok: true; sku: string }> => {
    const [locked] = await tx
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.sku, sku), eq(products.isActive, true)))
      .for('update')
    const stored = locked ? await storedCard(tx, sku) : null
    if (!stored) {
      return null
    }
    const resolved = await resolveUpdate(tx, update, account.isOwner, {
      productId: stored.id,
      sku: stored.card.sku,
      allowedSites: new Set(stored.card.sites.map(site => site.site)),
      storedSites: stored.card.sites,
      storedPhoto: stored.card.photo,
      feed,
    })
    if (!resolved.ok) {
      return resolved
    }
    const { title, section, newGroups, knownCollections, wantedCollections } = resolved
    const { brand, groups } = await namedRefs(tx, resolved)
    const collectionTitles = new Map(knownCollections.map(item => [item.slug, item.title]))
    const nextCollections = wantedCollections ? knownCollections.filter(item => wantedCollections.has(item.slug)) : null
    const next: AdminCard = {
      ...stored.card,
      sku: resolved.sku,
      title,
      section: resolved.sectionSlug,
      brand: brand.title,
      aromaGroups: groups.map(group => group.title),
      collections: nextCollections ? nextCollections.map(item => item.slug) : stored.card.collections,
      descriptionHtml: cleanDescriptionHtml(update.descriptionHtml),
      isTop: update.isTop,
      photo: update.photo === undefined ? stored.card.photo : update.photo,
      sites: stored.card.sites.map(site => ({ ...site, ...update.sites.find(item => item.site === site.site) })),
    }
    const changes = cardChanges(
      comparable(stored.card, stored.sectionTitle, collectionTitles),
      comparable(next, section.title, collectionTitles)
    )
    if (changes.length === 0) {
      return { ok: true, sku }
    }
    await tx
      .update(products)
      .set({
        sku: resolved.sku,
        title,
        sectionId: section.id,
        brandId: brand.id,
        descriptionHtml: next.descriptionHtml,
        isTop: next.isTop,
      })
      .where(eq(products.id, stored.id))
    await tx.delete(productAromaGroups).where(eq(productAromaGroups.productId, stored.id))
    if (groups.length) {
      await tx
        .insert(productAromaGroups)
        .values(groups.map(group => ({ productId: stored.id, aromaGroupId: group.id })))
    }
    if (nextCollections) {
      await tx.delete(productCollections).where(eq(productCollections.productId, stored.id))
      if (nextCollections.length) {
        await tx
          .insert(productCollections)
          .values(nextCollections.map(item => ({ productId: stored.id, collectionId: item.id })))
      }
    }
    const ids = await siteIds(tx)
    if (next.photo !== stored.card.photo) {
      await setPhoto(tx, stored.id, null, next.photo)
    }
    for (const site of update.sites) {
      const was = stored.card.sites.find(item => item.site === site.site)?.photo ?? null
      if (site.photo !== undefined && site.photo !== was) {
        await setPhoto(tx, stored.id, ids.get(site.site)!, site.photo)
      }
      await tx
        .update(siteProducts)
        .set({ price: site.price })
        .where(and(eq(siteProducts.productId, stored.id), eq(siteProducts.siteId, ids.get(site.site)!)))
    }
    const head = resolved.sku === sku ? `Изменил товар ${sku}` : `Изменил товар ${resolved.sku}, был артикул ${sku}`
    await writeJournal(
      {
        accountId: account.id,
        action: journalAction(head, resolved.brand ? null : brand.title, newGroups),
        scope: { kind: 'none' },
        products: [{ sku: resolved.sku, title, changes }],
      },
      tx
    )
    return { ok: true, sku: resolved.sku }
  })
  if (!result || !result.ok || 'card' in result) {
    return result
  }
  const card = await readCard(result.sku)
  return card ? { ok: true, card } : null
}

export async function createCard(
  update: AdminCardUpdate,
  account: { id: number; isOwner: boolean }
): Promise<Exclude<SaveResult, null>> {
  const feed = (await stockFeed.read())?.payload ?? null
  const result = await db.transaction(async (tx): Promise<Exclude<SaveResult, null> | { ok: true; sku: string }> => {
    const ids = await siteIds(tx)
    const resolved = await resolveUpdate(tx, update, account.isOwner, {
      productId: null,
      sku: '',
      allowedSites: new Set(ids.keys()),
      storedSites: [],
      storedPhoto: null,
      feed,
    })
    if (!resolved.ok) {
      return resolved
    }
    const { sku, title, section, newGroups, knownCollections, wantedCollections } = resolved
    const { brand, groups } = await namedRefs(tx, resolved)
    const [created] = await tx
      .insert(products)
      .values({
        sku,
        title,
        sectionId: section.id,
        brandId: brand.id,
        descriptionHtml: cleanDescriptionHtml(update.descriptionHtml),
        isTop: update.isTop,
      })
      .returning({ id: products.id })
    if (!created) {
      throw new Error(`Product ${sku} was not created`)
    }
    if (groups.length) {
      await tx
        .insert(productAromaGroups)
        .values(groups.map(group => ({ productId: created.id, aromaGroupId: group.id })))
    }
    const chosenCollections = knownCollections.filter(item => wantedCollections?.has(item.slug))
    if (chosenCollections.length) {
      await tx
        .insert(productCollections)
        .values(chosenCollections.map(item => ({ productId: created.id, collectionId: item.id })))
    }
    await tx.insert(siteProducts).values(
      update.sites.map(site => ({
        siteId: ids.get(site.site)!,
        productId: created.id,
        price: site.price,
      }))
    )
    await writeJournal(
      {
        accountId: account.id,
        action: journalAction(`Добавил товар ${sku} - ${title}`, resolved.brand ? null : brand.title, newGroups),
        scope: { kind: 'none' },
        products: [{ sku, title, changes: [] }],
      },
      tx
    )
    return { ok: true, sku }
  })
  if (!result.ok || 'card' in result) {
    return result
  }
  const card = await readCard(result.sku)
  if (!card) {
    throw new Error(`Product ${result.sku} is missing after creation`)
  }
  return { ok: true, card }
}

export async function deleteCard(sku: string, accountId: number): Promise<boolean> {
  return db.transaction(async tx => {
    const [product] = await tx
      .select({ id: products.id, title: products.title })
      .from(products)
      .where(and(eq(products.sku, sku), eq(products.isActive, true)))
      .for('update')
    if (!product) {
      return false
    }
    await tx.update(products).set({ isActive: false }).where(eq(products.id, product.id))
    await writeJournal(
      {
        accountId,
        action: `Удалил товар ${sku} - ${product.title}`,
        scope: { kind: 'none' },
        products: [{ sku, title: product.title, changes: [] }],
      },
      tx
    )
    return true
  })
}
