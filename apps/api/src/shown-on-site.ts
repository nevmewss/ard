import { and, eq, exists, inArray, isNull, or } from 'drizzle-orm'
import { db } from './db/client.ts'
import { images, products } from './db/schema.ts'

export function shownOnSite(siteId: number, sectionIds: number[]) {
  return and(
    eq(products.isActive, true),
    inArray(products.sectionId, sectionIds),
    exists(
      db
        .select({ id: images.id })
        .from(images)
        .where(and(eq(images.productId, products.id), or(eq(images.siteId, siteId), isNull(images.siteId))))
    )
  )
}
