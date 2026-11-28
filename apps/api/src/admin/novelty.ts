import type { JournalProduct } from '@limans/contracts/admin-journal'
import type { NoveltySite } from '@limans/contracts/admin-novelty'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { db } from '../db/client.ts'
import { noveltyProducts, products, siteProducts, sites } from '../db/schema.ts'
import { writeJournal } from './journal.ts'

export type SaveNoveltyResult = { ok: true } | { ok: false; unknown: string[] } | { ok: false; noNovelty: true }

export async function listNovelty(): Promise<NoveltySite[]> {
  const siteRows = await db
    .select({ id: sites.id, slug: sites.slug })
    .from(sites)
    .where(eq(sites.noveltyEnabled, true))
    .orderBy(asc(sites.id))
  const rows = await db
    .select({ siteId: noveltyProducts.siteId, sku: products.sku, title: products.title })
    .from(noveltyProducts)
    .innerJoin(products, and(eq(products.id, noveltyProducts.productId), eq(products.isActive, true)))
    .orderBy(asc(noveltyProducts.id))
  return siteRows.map(site => ({
    site: site.slug,
    products: rows.filter(row => row.siteId === site.id).map(({ sku, title }) => ({ sku, title })),
  }))
}

export async function saveNovelty(slug: string, skus: string[], accountId: number): Promise<SaveNoveltyResult> {
  return db.transaction(async tx => {
    const [site] = await tx
      .select({ id: sites.id, enabled: sites.noveltyEnabled })
      .from(sites)
      .where(eq(sites.slug, slug))
    if (!site?.enabled) {
      return { ok: false, noNovelty: true } as const
    }
    const productRows = skus.length
      ? await tx
          .select({ id: products.id, sku: products.sku, title: products.title })
          .from(products)
          .innerJoin(siteProducts, and(eq(siteProducts.productId, products.id), eq(siteProducts.siteId, site.id)))
          .where(and(eq(products.isActive, true), inArray(products.sku, skus)))
      : []
    const productOf = new Map(productRows.map(row => [row.sku, row]))
    const unknown = skus.filter(sku => !productOf.has(sku))
    if (unknown.length > 0) {
      return { ok: false, unknown } as const
    }

    const stored = await tx
      .select({ productId: noveltyProducts.productId, sku: products.sku, title: products.title })
      .from(noveltyProducts)
      .innerJoin(products, eq(products.id, noveltyProducts.productId))
      .where(eq(noveltyProducts.siteId, site.id))
    const wanted = new Set(productRows.map(row => row.id))
    const touched: JournalProduct[] = []
    for (const row of stored.filter(item => !wanted.has(item.productId))) {
      await tx
        .delete(noveltyProducts)
        .where(and(eq(noveltyProducts.siteId, site.id), eq(noveltyProducts.productId, row.productId)))
      touched.push({ sku: row.sku, title: row.title, changes: [{ field: 'новинка', before: 'да', after: 'нет' }] })
    }
    const had = new Set(stored.map(item => item.productId))
    for (const sku of skus.filter(item => !had.has(productOf.get(item)!.id))) {
      const product = productOf.get(sku)!
      await tx.insert(noveltyProducts).values({ siteId: site.id, productId: product.id })
      touched.push({ sku, title: product.title, changes: [{ field: 'новинка', before: 'нет', after: 'да' }] })
    }
    if (touched.length > 0) {
      await writeJournal(
        { accountId, action: 'Поменял список новинок', scope: { kind: 'site', siteId: site.id }, products: touched },
        tx
      )
    }
    return { ok: true } as const
  })
}
