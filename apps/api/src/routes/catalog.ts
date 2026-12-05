import type {
  CatalogCollection,
  CatalogProduct,
  CatalogResponse,
  CatalogSection,
  CatalogTile,
  Gender,
} from '@limans/contracts/catalog'
import { fillDescriptionPlaceholders, shortDescriptionHtml } from '@limans/domain/description-html'
import { orderHits } from '@limans/domain/hits'
import { missingSettings, resolveSettings, type SettingKey, type SettingValue } from '@limans/domain/site-settings'
import { bottleSkuOfSample, volumeFromSku } from '@limans/domain/volume'
import { and, asc, eq, inArray, isNull, or } from 'drizzle-orm'
import { Hono } from 'hono'
import { db } from '../db/client.ts'
import {
  aromaGroups,
  brands,
  catalogTiles,
  collections,
  hitPositions,
  images,
  noveltyProducts,
  productAromaGroups,
  productCollections,
  products,
  sections,
  siteProducts,
  siteSettings,
  superSaleProducts,
} from '../db/schema.ts'
import { listedSections, siteFromHeader, siteMenu, siteSectionsFromHeader, type Site } from '../middleware/site.ts'
import { shownOnSite } from '../shown-on-site.ts'

const byUkrainian = new Intl.Collator('uk').compare
const genders: Gender[] = ['women', 'men', 'unisex']

export const catalog = new Hono<{ Variables: { site: Site; sectionIds: number[] } }>()
  .use(siteFromHeader)
  .use(siteSectionsFromHeader)
  .get('/', async c => {
    const site = c.get('site')

    const settingRows = await db
      .select({ key: siteSettings.key, siteId: siteSettings.siteId, value: siteSettings.value })
      .from(siteSettings)
      .where(or(eq(siteSettings.siteId, site.id), isNull(siteSettings.siteId)))
    const common: Partial<Record<SettingKey, SettingValue>> = {}
    const own: Partial<Record<SettingKey, SettingValue>> = {}
    for (const row of settingRows) {
      ;(row.siteId === null ? common : own)[row.key as SettingKey] = row.value
    }
    const settings = resolveSettings(common, own)
    const missing = missingSettings(settings)
    if (missing.length > 0) {
      throw new Error(`Settings ${missing.join(', ')} are missing for site ${site.id}`)
    }
    const placeholderValues = {
      oils: settings['description.oils'] as number,
      longevity: settings['description.longevity'] as number,
    }
    const shortSections = (settings['description.shortSections'] as string[] | undefined) ?? []
    const composition = (settings['description.composition'] as string | undefined) ?? ''
    const describe = (html: string, section: string) => {
      const filled = fillDescriptionPlaceholders(html, placeholderValues)
      return shortSections.includes(section) ? shortDescriptionHtml(filled, composition) : filled
    }

    const rows = await db
      .select({
        id: products.id,
        sku: products.sku,
        sectionId: sections.id,
        sectionSlug: sections.slug,
        sectionTitle: sections.title,
        brand: brands.title,
        isTop: products.isTop,
        title: products.title,
        descriptionHtml: products.descriptionHtml,
        price: siteProducts.price,
        inTicker: siteProducts.inTicker,
      })
      .from(products)
      .innerJoin(siteProducts, and(eq(siteProducts.productId, products.id), eq(siteProducts.siteId, site.id)))
      .innerJoin(sections, eq(sections.id, products.sectionId))
      .innerJoin(brands, eq(brands.id, products.brandId))
      .where(shownOnSite(site.id, c.get('sectionIds')))
      .orderBy(products.id)

    if (rows.length === 0) {
      return c.json({ sections: [], products: [], hits: [], settings } satisfies CatalogResponse)
    }

    const productIds = rows.map(row => row.id)
    const groupRows = await db
      .select({ productId: productAromaGroups.productId, title: aromaGroups.title })
      .from(productAromaGroups)
      .innerJoin(aromaGroups, eq(aromaGroups.id, productAromaGroups.aromaGroupId))
      .where(inArray(productAromaGroups.productId, productIds))
    const imageRows = await db
      .select()
      .from(images)
      .where(and(inArray(images.productId, productIds), or(eq(images.siteId, site.id), isNull(images.siteId))))
    const collectionRows = await db
      .select({ productId: productCollections.productId, slug: collections.slug, title: collections.title })
      .from(productCollections)
      .innerJoin(collections, eq(collections.id, productCollections.collectionId))
      .where(inArray(productCollections.productId, productIds))
      .orderBy(asc(collections.id))
    const tileRows = await db
      .select({ key: catalogTiles.key, image: catalogTiles.image, priceText: catalogTiles.priceText })
      .from(catalogTiles)
      .where(eq(catalogTiles.siteId, site.id))
      .orderBy(asc(catalogTiles.id))
    const noveltyRows = await db
      .select({ productId: noveltyProducts.productId })
      .from(noveltyProducts)
      .where(eq(noveltyProducts.siteId, site.id))
      .orderBy(asc(noveltyProducts.id))
    const positionRows = await db
      .select({ sku: products.sku })
      .from(hitPositions)
      .innerJoin(products, and(eq(products.id, hitPositions.productId), eq(products.isActive, true)))
      .orderBy(asc(hitPositions.position))

    const saleOf = new Map<number, number>()
    if (settings['sale.timerMinutes'] !== undefined) {
      const saleRows = await db
        .select({ productId: superSaleProducts.productId, salePrice: superSaleProducts.salePrice })
        .from(superSaleProducts)
        .where(eq(superSaleProducts.siteId, site.id))
      for (const { productId, salePrice } of saleRows) {
        saleOf.set(productId, salePrice)
      }
    }

    const groupsOf = new Map<number, string[]>()
    for (const group of groupRows) {
      groupsOf.set(group.productId, [...(groupsOf.get(group.productId) ?? []), group.title])
    }
    const collectionsOf = new Map<number, string[]>()
    for (const row of collectionRows) {
      collectionsOf.set(row.productId, [...(collectionsOf.get(row.productId) ?? []), row.slug])
    }
    const imageOf = new Map<number, (typeof imageRows)[number]>()
    for (const image of imageRows) {
      if (image.siteId !== null || !imageOf.has(image.productId)) {
        imageOf.set(image.productId, image)
      }
    }
    const shown = rows.flatMap(row => {
      const image = imageOf.get(row.id)
      return image ? [{ ...row, image }] : []
    })
    const bottleSkus = [...new Set(shown.flatMap(row => bottleSkuOfSample(row.sku) ?? []))]
    const genderOfBottle = new Map<string, Gender>()
    if (bottleSkus.length > 0) {
      const bottleRows = await db
        .select({ sku: products.sku, section: sections.slug })
        .from(products)
        .innerJoin(sections, eq(sections.id, products.sectionId))
        .where(and(eq(products.isActive, true), inArray(products.sku, bottleSkus), inArray(sections.slug, genders)))
      for (const { sku, section } of bottleRows) {
        genderOfBottle.set(sku, section as Gender)
      }
    }

    const sectionOf = new Map<number, { slug: string; title: string }>()
    for (const row of shown) {
      sectionOf.set(row.sectionId, { slug: row.sectionSlug, title: row.sectionTitle })
    }
    const shownSections = new Set(shown.map(row => row.sectionSlug))
    let catalogSections: CatalogSection[] = [...sectionOf].sort(([a], [b]) => a - b).map(([, section]) => section)
    // a site whose sections are switched in the admin lists only its switched on sections: the parts of a combined
    // section that are switched off themselves sell inside it and have no page, tile or block of their own
    const listed = await listedSections(site.id)
    if (listed !== null) {
      const own = new Set(listed.filter(row => row.parts.length === 0).map(row => row.slug))
      const combined = listed
        .filter(row => row.parts.some(part => shownSections.has(part)))
        .map(({ slug, title, parts }) => ({ slug, title, parts }))
      catalogSections = [...catalogSections.filter(section => own.has(section.slug)), ...combined]
    }
    const listedSlugs = new Set(catalogSections.map(section => section.slug))
    const menu = (await siteMenu(site.id)).filter(item => listedSlugs.has(item.section))
    const shownIds = new Set(shown.map(row => row.id))
    const listedCollections = new Map<string, CatalogCollection>(
      collectionRows.filter(row => shownIds.has(row.productId)).map(({ slug, title }) => [slug, { slug, title }])
    )
    const skuOfShown = new Map(shown.map(row => [row.id, row.sku]))
    const novelties = noveltyRows.flatMap(row => skuOfShown.get(row.productId) ?? [])
    const order = positionRows.map(row => row.sku)
    const topSkus = shown.filter(row => row.isTop).map(row => row.sku)

    return c.json({
      sections: catalogSections,
      ...(listedCollections.size > 0 ? { collections: [...listedCollections.values()] } : {}),
      ...(tileRows.length > 0 ? { tiles: tileRows satisfies CatalogTile[] } : {}),
      ...(menu.length > 0 ? { menu } : {}),
      products: shown.map((row): CatalogProduct => {
        const salePrice = saleOf.get(row.id)
        const bottleSku = bottleSkuOfSample(row.sku)
        const gender = bottleSku === null ? undefined : genderOfBottle.get(bottleSku)
        return {
          sku: row.sku,
          section: row.sectionSlug,
          volumeMl: volumeFromSku(row.sku),
          title: row.title,
          descriptionHtml: describe(row.descriptionHtml, row.sectionSlug),
          price: row.price,
          ...(salePrice !== undefined && salePrice < row.price ? { salePrice } : {}),
          brand: row.brand,
          isTop: row.isTop,
          ...(site.tickerEnabled && row.inTicker ? { inTicker: true } : {}),
          ...(collectionsOf.has(row.id) ? { collections: collectionsOf.get(row.id) } : {}),
          aromaGroups: (groupsOf.get(row.id) ?? []).sort(byUkrainian),
          ...(gender ? { gender } : {}),
          image: {
            original: `/images/original/${row.image.path}`,
            small: `/images/360/${row.image.path}`,
            width: row.image.width,
            height: row.image.height,
          },
        }
      }),
      hits: orderHits(topSkus, order),
      ...(novelties.length > 0 ? { novelties } : {}),
      settings,
    } satisfies CatalogResponse)
  })
