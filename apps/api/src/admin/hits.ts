import type { AdminHitsOrder, AdminHitsRequest } from '@limans/contracts/admin-hits'
import type { JournalProduct } from '@limans/contracts/admin-journal'
import { orderHits } from '@limans/domain/hits'
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { db, type Tx } from '../db/client.ts'
import { hitPositions, products } from '../db/schema.ts'
import { writeJournal } from './journal.ts'

type Executor = Pick<Tx, 'select'>

type Member = { sku: string; title: string }

export async function readHits(executor: Executor = db): Promise<AdminHitsOrder> {
  const rows = await executor
    .select({ sku: products.sku })
    .from(hitPositions)
    .innerJoin(products, and(eq(products.id, hitPositions.productId), eq(products.isActive, true)))
    .orderBy(asc(hitPositions.position))
  return rows.map(row => row.sku)
}

async function readMembers(executor: Executor): Promise<Member[]> {
  return executor
    .select({ sku: products.sku, title: products.title })
    .from(products)
    .where(and(eq(products.isActive, true), eq(products.isTop, true)))
    .orderBy(asc(products.id))
}

function sameOrder(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((sku, index) => sku === b[index])
}

function moves(was: string[], now: string[], members: Member[]): JournalProduct[] {
  const titleOf = new Map(members.map(member => [member.sku, member.title]))
  return now.flatMap((sku, index) => {
    const before = was.indexOf(sku)
    return before === index
      ? []
      : [
          {
            sku,
            title: titleOf.get(sku) ?? sku,
            changes: [{ field: 'место в хитах', before: String(before + 1), after: String(index + 1) }],
          },
        ]
  })
}

function mergeOrder(previous: string[], requested: string[]): string[] {
  const requestedSet = new Set(requested)
  const queue = [...requested]
  const merged = previous.map(sku => (requestedSet.has(sku) ? queue.shift()! : sku))
  return [...merged, ...queue]
}

export async function saveHits(request: AdminHitsRequest, accountId: number): Promise<AdminHitsOrder | null> {
  const saved = await db.transaction(async tx => {
    await tx.execute(sql`lock table ${hitPositions} in exclusive mode`)
    const before = await readHits(tx)
    const productRows = await tx
      .select({ id: products.id, sku: products.sku })
      .from(products)
      .where(and(eq(products.isActive, true), inArray(products.sku, [...new Set([...request.hits, ...before])])))
    const productId = new Map(productRows.map(row => [row.sku, row.id]))
    if (request.hits.some(sku => !productId.has(sku))) {
      return false
    }

    const after = mergeOrder(before, request.hits)
    const members = await readMembers(tx)
    const keys = members.map(member => member.sku)
    const was = orderHits(keys, before)
    const now = orderHits(keys, after)
    if (sameOrder(was, now)) {
      return true
    }

    await tx.delete(hitPositions)
    await tx.insert(hitPositions).values(after.map((sku, position) => ({ productId: productId.get(sku)!, position })))
    await writeJournal(
      { accountId, action: 'Поменял порядок хитов', scope: { kind: 'common' }, products: moves(was, now, members) },
      tx
    )
    return true
  })
  return saved ? readHits() : null
}
