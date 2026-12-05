import type { AdminProductRow, AdminProductSite, AdminSection } from '@limans/contracts/admin-products'
import { applyListEdits, listEditJournal, type ListEdit } from '@limans/domain/admin-list-edit'
import { cardPriceProblems, type CardPriceProblem } from '@limans/domain/admin-price'
import { wizardAction, type WizardNote } from '@limans/domain/admin-price-wizard'
import { volumeFromSku } from '@limans/domain/volume'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { db, type Tx } from '../db/client.ts'
import { ownSection } from '../own-sections.ts'
import { brands, images, products, sections, siteProducts, sites } from '../db/schema.ts'
import { writeJournal } from './journal.ts'

type Executor = Pick<Tx, 'select'>

export async function listProductRows(executor: Executor, skus?: string[]): Promise<AdminProductRow[]> {
  const bySku = skus ? inArray(products.sku, skus) : undefined
  const productRows = await executor
    .select({
      id: products.id,
      sku: products.sku,
      title: products.title,
      section: sections.slug,
      brand: brands.title,
      isTop: products.isTop,
    })
    .from(products)
    .innerJoin(sections, eq(sections.id, products.sectionId))
    .innerJoin(brands, eq(brands.id, products.brandId))
    .where(and(eq(products.isActive, true), bySku))
    .orderBy(asc(products.id))
  const ids = productRows.map(product => product.id)
  const [siteProductRows, imageRows] = ids.length
    ? await Promise.all([
        executor
          .select({
            productId: siteProducts.productId,
            site: sites.slug,
            price: siteProducts.price,
            inTicker: siteProducts.inTicker,
          })
          .from(siteProducts)
          .innerJoin(sites, eq(sites.id, siteProducts.siteId))
          .where(skus ? inArray(siteProducts.productId, ids) : undefined)
          .orderBy(asc(sites.id)),
        executor
          .select({ productId: images.productId, siteId: images.siteId, path: images.path })
          .from(images)
          .where(skus ? inArray(images.productId, ids) : undefined)
          .orderBy(asc(images.siteId)),
      ])
    : [[], []]

  const sitesOf = new Map<number, AdminProductSite[]>()
  for (const { productId, inTicker, ...site } of siteProductRows) {
    sitesOf.set(productId, [
      ...(sitesOf.get(productId) ?? []),
      { ...site, ...(inTicker ? { inTicker: true as const } : {}) },
    ])
  }
  // the common photo wins; a product photographed only for sites (EMILORA gels) shows the photo of the first such site
  const imageOf = new Map<number, string>()
  for (const image of imageRows) {
    const current = imageOf.get(image.productId)
    if (current === undefined || image.siteId === null) {
      imageOf.set(image.productId, image.path)
    }
  }

  return productRows.map(({ id, ...product }) => {
    const image = imageOf.get(id)
    return {
      ...product,
      volumeMl: volumeFromSku(product.sku),
      image: image ? `/images/360/${image}` : null,
      sites: sitesOf.get(id) ?? [],
    }
  })
}

export async function listProducts(): Promise<{ products: AdminProductRow[]; sections: AdminSection[] }> {
  const [rows, sectionRows] = await Promise.all([
    listProductRows(db),
    db
      .select({ slug: sections.slug, title: sections.title })
      .from(sections)
      .where(ownSection())
      .orderBy(asc(sections.id)),
  ])
  return { products: rows, sections: sectionRows }
}

export type ListSaveResult =
  | { ok: true; products: AdminProductRow[] }
  | { ok: false; error: 'invalid_edits'; sku: string }
  | { ok: false; error: 'invalid_prices'; products: { sku: string; problems: CardPriceProblem[] }[] }

function inOrder(edits: ListEdit[]): string[] {
  return [...new Set(edits.map(edit => edit.sku))]
}

export async function saveListEdits(
  edits: ListEdit[],
  accountId: number,
  wizard?: WizardNote
): Promise<ListSaveResult> {
  const skus = inOrder(edits)
  const result = await db.transaction(async (tx): Promise<ListSaveResult> => {
    await tx
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.isActive, true), inArray(products.sku, skus)))
      .for('update')
    const rows = await listProductRows(tx, skus)
    const rowOf = new Map(rows.map(row => [row.sku, row]))
    for (const edit of edits) {
      const row = rowOf.get(edit.sku)
      if (!row || (edit.site !== null && !row.sites.some(site => site.site === edit.site))) {
        return { ok: false, error: 'invalid_edits', sku: edit.sku }
      }
    }
    const before = skus.map(sku => rowOf.get(sku)!)
    const after = before.map(product => applyListEdits(product, edits))
    const problems = after.flatMap(product => {
      const found = cardPriceProblems(product)
      return found.length ? [{ sku: product.sku, problems: found }] : []
    })
    if (problems.length) {
      return { ok: false, error: 'invalid_prices', products: problems }
    }
    const entries = listEditJournal(before, after, edits).map(entry =>
      wizard ? { ...entry, action: wizardAction(wizard, entry.products.length) } : entry
    )
    if (!entries.length) {
      return { ok: true, products: [] }
    }
    const siteIds = new Map(
      (await tx.select({ id: sites.id, slug: sites.slug }).from(sites)).map(site => [site.slug, site.id])
    )
    const productIds = new Map(
      (
        await tx
          .select({ id: products.id, sku: products.sku })
          .from(products)
          .where(and(eq(products.isActive, true), inArray(products.sku, skus)))
      ).map(product => [product.sku, product.id])
    )
    for (const [index, next] of after.entries()) {
      const was = before[index]!
      const productId = productIds.get(next.sku)!
      if (next.isTop !== was.isTop) {
        await tx.update(products).set({ isTop: next.isTop }).where(eq(products.id, productId))
      }
      for (const site of next.sites) {
        const old = was.sites.find(item => item.site === site.site)!
        if (site.price !== old.price || (site.inTicker ?? false) !== (old.inTicker ?? false)) {
          await tx
            .update(siteProducts)
            .set({ price: site.price, inTicker: site.inTicker ?? false })
            .where(and(eq(siteProducts.productId, productId), eq(siteProducts.siteId, siteIds.get(site.site)!)))
        }
      }
    }
    for (const entry of entries) {
      await writeJournal(
        {
          accountId,
          action: entry.action,
          scope: entry.scope === 'common' ? { kind: 'common' } : { kind: 'site', siteId: siteIds.get(entry.scope)! },
          products: entry.products,
        },
        tx
      )
    }
    return { ok: true, products: [] }
  })
  if (!result.ok) {
    return result
  }
  const fresh = await listProductRows(db, skus)
  const freshOf = new Map(fresh.map(row => [row.sku, row]))
  return { ok: true, products: skus.map(sku => freshOf.get(sku)!) }
}
