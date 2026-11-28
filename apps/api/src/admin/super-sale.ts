import type { JournalProduct } from '@limans/contracts/admin-journal'
import type { SuperSaleChange, SuperSaleProblem, SuperSaleProduct } from '@limans/contracts/admin-super-sale'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { db, type Tx } from '../db/client.ts'
import { products, siteProducts, siteSettings, superSaleProducts } from '../db/schema.ts'
import { writeJournal } from './journal.ts'

type Executor = Pick<Tx, 'select'>

export type SaveSuperSaleResult =
  { ok: true; products: SuperSaleProduct[] } | { ok: false; problems: { sku: string; problem: SuperSaleProblem }[] }

export async function hasSuperSale(siteId: number, executor: Executor = db): Promise<boolean> {
  const rows = await executor
    .select({ id: siteSettings.id })
    .from(siteSettings)
    .where(and(eq(siteSettings.key, 'sale.timerMinutes'), eq(siteSettings.siteId, siteId)))
  return rows.length > 0
}

export async function readSuperSale(siteId: number, executor: Executor = db): Promise<SuperSaleProduct[]> {
  const rows = await executor
    .select({
      sku: products.sku,
      title: products.title,
      price: siteProducts.price,
      salePrice: superSaleProducts.salePrice,
    })
    .from(superSaleProducts)
    .innerJoin(products, and(eq(products.id, superSaleProducts.productId), eq(products.isActive, true)))
    .innerJoin(siteProducts, and(eq(siteProducts.productId, products.id), eq(siteProducts.siteId, siteId)))
    .where(eq(superSaleProducts.siteId, siteId))
    .orderBy(asc(superSaleProducts.id))
  return rows.map(row => ({ ...row, active: row.salePrice < row.price }))
}

function priceProblem(salePrice: unknown, price: number): SuperSaleProblem | null {
  if (typeof salePrice !== 'number' || !Number.isInteger(salePrice)) {
    return 'type'
  }
  if (salePrice < 1) {
    return 'not_positive'
  }
  return salePrice >= price ? 'not_below_price' : null
}

export async function saveSuperSale(
  siteId: number,
  changes: { sku: string; salePrice: unknown }[],
  accountId: number
): Promise<SaveSuperSaleResult> {
  const saved = await db.transaction(async tx => {
    const productRows = await tx
      .select({ id: products.id, sku: products.sku, title: products.title, price: siteProducts.price })
      .from(products)
      .leftJoin(siteProducts, and(eq(siteProducts.productId, products.id), eq(siteProducts.siteId, siteId)))
      .where(
        and(
          eq(products.isActive, true),
          inArray(
            products.sku,
            changes.map(change => change.sku)
          )
        )
      )
    const productOf = new Map(productRows.map(row => [row.sku, row]))

    const problems = changes.flatMap(change => {
      const product = productOf.get(change.sku)
      const problem =
        product?.price == null
          ? 'unknown_product'
          : change.salePrice === null
            ? null
            : priceProblem(change.salePrice, product.price)
      return problem ? [{ sku: change.sku, problem }] : []
    })
    if (problems.length > 0) {
      return { ok: false, problems } as const
    }

    const before = new Map(
      (
        await tx
          .select({ productId: superSaleProducts.productId, salePrice: superSaleProducts.salePrice })
          .from(superSaleProducts)
          .where(eq(superSaleProducts.siteId, siteId))
      ).map(row => [row.productId, row.salePrice])
    )
    const touched: JournalProduct[] = []
    for (const change of changes as SuperSaleChange[]) {
      const product = productOf.get(change.sku)!
      const was = before.get(product.id)
      if (change.salePrice === was || (change.salePrice === null && was === undefined)) {
        continue
      }
      if (change.salePrice === null) {
        await tx
          .delete(superSaleProducts)
          .where(and(eq(superSaleProducts.siteId, siteId), eq(superSaleProducts.productId, product.id)))
      } else {
        await tx
          .insert(superSaleProducts)
          .values({ siteId, productId: product.id, salePrice: change.salePrice })
          .onConflictDoUpdate({
            target: [superSaleProducts.siteId, superSaleProducts.productId],
            set: { salePrice: change.salePrice },
          })
      }
      touched.push({
        sku: change.sku,
        title: product.title,
        changes: [
          {
            field: 'цена супер скидки',
            ...(was === undefined ? {} : { before: String(was) }),
            ...(change.salePrice === null ? {} : { after: String(change.salePrice) }),
          },
        ],
      })
    }
    if (touched.length > 0) {
      await writeJournal(
        { accountId, action: 'Поменял список супер скидки', scope: { kind: 'site', siteId }, products: touched },
        tx
      )
    }
    return { ok: true } as const
  })
  return saved.ok ? { ok: true, products: await readSuperSale(siteId) } : saved
}
