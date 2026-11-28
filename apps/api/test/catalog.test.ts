import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, test } from 'vitest'
import { app } from '../src/app.ts'
import { seedSiteSettings } from './site-settings-seed.ts'
import { db } from '../src/db/client.ts'
import { SETTINGS, type SettingKey } from '@limans/domain/site-settings'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import {
  aromaGroups,
  brands,
  hitPositions,
  images,
  productAromaGroups,
  products,
  sections,
  siteProducts,
  siteSettings,
  sites,
  superSaleProducts,
} from '../src/db/schema.ts'

type CatalogProduct = {
  sku: string
  section: string
  volumeMl: number | null
  title: string
  brand: string
  descriptionHtml: string
  price: number
  salePrice?: number
  isTop: boolean
  aromaGroups: string[]
  image: { original: string; small: string; width: number; height: number }
}

type CatalogResponse = {
  sections: { slug: string; title: string }[]
  products: CatalogProduct[]
  hits: string[]
  settings: Record<string, unknown>
}

afterAll(async () => {
  await db.$client.end()
})

function uid() {
  return randomUUID().slice(0, 8)
}

function nonZeroDigit() {
  return String(1 + Math.floor(Math.random() * 9))
}

function digits(length: number) {
  let out = ''
  for (let i = 0; i < length; i++) {
    out += Math.floor(Math.random() * 10)
  }
  return out
}

function fiveMlSku() {
  return '0' + nonZeroDigit() + digits(11)
}

function firstId(rows: { id: number }[]) {
  const [row] = rows
  if (!row) {
    throw new Error('insert did not return a row')
  }
  return row.id
}

async function insertSite(slug: string, overrides?: Partial<Record<SettingKey, SettingValue>>) {
  const rows = await db.insert(sites).values({ slug, title: slug }).returning({ id: sites.id })
  const siteId = firstId(rows)
  await seedSiteSettings(siteId, overrides)
  return siteId
}

async function insertSection(slug: string, title?: string) {
  const rows = await db
    .insert(sections)
    .values({ slug, title: title ?? `${slug} title` })
    .returning({ id: sections.id })
  return firstId(rows)
}

async function insertBrand(title: string) {
  const rows = await db.insert(brands).values({ title }).returning({ id: brands.id })
  return firstId(rows)
}

async function insertAromaGroup(title: string) {
  const rows = await db.insert(aromaGroups).values({ title }).returning({ id: aromaGroups.id })
  return firstId(rows)
}

async function insertProduct(input: {
  sku: string
  sectionId: number
  title: string
  brandId: number
  descriptionHtml: string
  isTop?: boolean
  isActive?: boolean
}) {
  const rows = await db
    .insert(products)
    .values({
      sku: input.sku,
      sectionId: input.sectionId,
      title: input.title,
      brandId: input.brandId,
      descriptionHtml: input.descriptionHtml,
      isTop: input.isTop ?? false,
      isActive: input.isActive ?? true,
    })
    .returning({ id: products.id })
  return firstId(rows)
}

async function insertSiteProduct(input: { siteId: number; productId: number; price?: number }) {
  await db.insert(siteProducts).values({
    siteId: input.siteId,
    productId: input.productId,
    price: input.price ?? 100,
  })
}

async function insertImage(input: {
  productId: number
  siteId?: number | null
  path: string
  width: number
  height: number
}) {
  await db.insert(images).values({
    productId: input.productId,
    siteId: input.siteId ?? null,
    path: input.path,
    width: input.width,
    height: input.height,
  })
}

async function insertCatalogProduct(input: {
  sku: string
  sectionId: number
  brandId?: number
  title?: string
  descriptionHtml?: string
  isTop?: boolean
  isActive?: boolean
  // false leaves the product without any image, a string is the path of its common 10x10 image
  image?: false | string
}) {
  const brandId = input.brandId ?? (await insertBrand(`Brand ${input.sku}`))
  const productId = await insertProduct({
    sku: input.sku,
    sectionId: input.sectionId,
    title: input.title ?? `Title ${input.sku}`,
    brandId,
    descriptionHtml: input.descriptionHtml ?? `<p>${input.sku}</p>`,
    isTop: input.isTop ?? false,
    isActive: input.isActive ?? true,
  })
  if (input.image !== false) {
    await insertImage({ productId, path: input.image ?? `${input.sku}-${uid()}.jpg`, width: 10, height: 10 })
  }
  return { brandId, productId }
}

async function fetchCatalog(slug: string, sections?: string) {
  const headers: Record<string, string> = { 'X-Site': slug }
  if (sections !== undefined) {
    headers['X-Site-Sections'] = sections
  }
  const res = await app.request('/catalog', { headers })
  const body = (await res.json()) as unknown
  return { status: res.status, body }
}

test('CAT-1 a known site responds 200 with sections, products, hits and settings', async () => {
  const prefix = `cat1-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const sku = `${prefix}-sku`
  const { productId } = await insertCatalogProduct({
    sku,
    sectionId,
    title: `${prefix} Title`,
    descriptionHtml: `<p>${prefix}</p>`,
    image: `${prefix}.jpg`,
  })
  await insertSiteProduct({ siteId, productId, price: 173 })

  const { status, body } = await fetchCatalog(`${prefix}-site`, `${prefix}-section`)

  expect(status).toBe(200)
  expect(body).toEqual({
    sections: [{ slug: `${prefix}-section`, title: `${prefix}-section title` }],
    products: [
      {
        sku,
        section: `${prefix}-section`,
        volumeMl: null,
        title: `${prefix} Title`,
        brand: `Brand ${sku}`,
        descriptionHtml: `<p>${prefix}</p>`,
        price: 173,
        isTop: false,
        aromaGroups: [],
        image: {
          original: `/images/original/${prefix}.jpg`,
          small: `/images/360/${prefix}.jpg`,
          width: 10,
          height: 10,
        },
      },
    ],
    hits: [],
    settings: expect.any(Object),
  })
})

test('CAT-16 title and description are common, the price is the one of the requested site', async () => {
  const prefix = `cat16-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteAId = await insertSite(`${prefix}-site-a`)
  const siteBId = await insertSite(`${prefix}-site-b`)
  const sku = `${prefix}-sku`
  const { productId } = await insertCatalogProduct({
    sku,
    sectionId,
    title: 'T',
    descriptionHtml: '<p>D</p>',
  })
  await insertSiteProduct({ siteId: siteAId, productId, price: 199 })
  await insertSiteProduct({ siteId: siteBId, productId, price: 173 })

  const { body: bodyA } = await fetchCatalog(`${prefix}-site-a`, `${prefix}-section`)
  const { body: bodyB } = await fetchCatalog(`${prefix}-site-b`, `${prefix}-section`)
  const catalogA = bodyA as CatalogResponse
  const catalogB = bodyB as CatalogResponse

  expect(catalogA.products).toHaveLength(1)
  expect(catalogB.products).toHaveLength(1)
  expect(catalogA.products[0]).toMatchObject({ sku, title: 'T', descriptionHtml: '<p>D</p>', price: 199 })
  expect(catalogB.products[0]).toMatchObject({ sku, title: 'T', descriptionHtml: '<p>D</p>', price: 173 })
})

type ImageSetup = 'common' | 'none' | 'other-site-only' | 'own-only'

test.each([
  {
    name: 'CAT-21 shown when its section is named and it has a common image',
    section: 's1',
    header: 's1',
    image: 'common',
    isActive: true,
    expectShown: true,
  },
  {
    name: 'CAT-21 hidden when the section exists but the site did not name it',
    section: 's1',
    header: 's2',
    image: 'common',
    isActive: true,
    expectShown: false,
  },
  {
    name: 'CAT-21 shown when its section is named second',
    section: 's1',
    header: 's2,s1',
    image: 'common',
    isActive: true,
    expectShown: true,
  },
  {
    name: 'CAT-21 hidden without any image',
    section: 's1',
    header: 's1',
    image: 'none',
    isActive: true,
    expectShown: false,
  },
  {
    name: 'CAT-21 hidden when the only image belongs to another site',
    section: 's1',
    header: 's1',
    image: 'other-site-only',
    isActive: true,
    expectShown: false,
  },
  {
    name: 'CAT-21 shown with only its own site image and no common one',
    section: 's1',
    header: 's1',
    image: 'own-only',
    isActive: true,
    expectShown: true,
  },
  {
    name: 'CAT-21 hidden when the product is deleted',
    section: 's1',
    header: 's1',
    image: 'common',
    isActive: false,
    expectShown: false,
  },
] as {
  name: string
  section: 's1' | 's2'
  header: string
  image: ImageSetup
  isActive: boolean
  expectShown: boolean
}[])('$name', async ({ section, header, image, isActive, expectShown }) => {
  const prefix = `cat21-${uid()}`
  const sectionSlugs = { s1: `${prefix}-s1`, s2: `${prefix}-s2` }
  const sectionIds = { s1: await insertSection(sectionSlugs.s1), s2: await insertSection(sectionSlugs.s2) }
  const siteId = await insertSite(`${prefix}-site`)
  const otherSiteId = await insertSite(`${prefix}-other-site`)
  const sku = `${prefix}-sku`
  const { productId } = await insertCatalogProduct({ sku, sectionId: sectionIds[section], isActive, image: false })
  await insertSiteProduct({ siteId, productId })
  await insertSiteProduct({ siteId: otherSiteId, productId })
  if (image === 'common') {
    await insertImage({ productId, path: `${prefix}-common.jpg`, width: 10, height: 10 })
  } else if (image === 'other-site-only') {
    await insertImage({ productId, siteId: otherSiteId, path: `${prefix}-other.jpg`, width: 10, height: 10 })
  } else if (image === 'own-only') {
    await insertImage({ productId, siteId, path: `${prefix}-own.jpg`, width: 10, height: 10 })
  }
  const headerSlugs = header
    .split(',')
    .map(key => sectionSlugs[key as 's1' | 's2'])
    .join(',')

  const { status, body } = await fetchCatalog(`${prefix}-site`, headerSlugs)
  const catalog = body as CatalogResponse

  expect(status).toBe(200)
  expect(catalog.products).toEqual(expectShown ? [expect.objectContaining({ sku })] : [])
})

test('CAT-21 a product without a site_products row of the requested site is absent there and present where the row exists', async () => {
  const prefix = `cat21-norow-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteA = await insertSite(`${prefix}-site-a`)
  const siteB = await insertSite(`${prefix}-site-b`)
  const sku = `${prefix}-sku`
  const { productId } = await insertCatalogProduct({ sku, sectionId })
  await insertSiteProduct({ siteId: siteB, productId })
  expect(siteA).not.toBe(siteB)

  const onA = (await fetchCatalog(`${prefix}-site-a`, `${prefix}-section`)).body as CatalogResponse
  const onB = (await fetchCatalog(`${prefix}-site-b`, `${prefix}-section`)).body as CatalogResponse

  expect(onA.products).toEqual([])
  expect(onB.products.map(p => p.sku)).toEqual([sku])
})

test('CAT-21 the list of sections is read per request, a later request with another list is not affected by the first', async () => {
  const prefix = `cat21-seq-${uid()}`
  const s1 = await insertSection(`${prefix}-s1`)
  await insertSection(`${prefix}-s2`)
  const siteId = await insertSite(`${prefix}-site`)
  const sku = `${prefix}-sku`
  const { productId } = await insertCatalogProduct({ sku, sectionId: s1 })
  await insertSiteProduct({ siteId, productId })

  const first = (await fetchCatalog(`${prefix}-site`, `${prefix}-s1`)).body as CatalogResponse
  const second = (await fetchCatalog(`${prefix}-site`, `${prefix}-s2`)).body as CatalogResponse
  const third = (await fetchCatalog(`${prefix}-site`, `${prefix}-s1`)).body as CatalogResponse

  expect(first.products.map(p => p.sku)).toEqual([sku])
  expect(second.products).toEqual([])
  expect(third.products.map(p => p.sku)).toEqual([sku])
})

test('CAT-21 a deleted product is hidden, a live product with the same sku is shown with its own price', async () => {
  const prefix = `cat21-deleted-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const sku = `${prefix}-sku`
  const { productId: deletedId, brandId } = await insertCatalogProduct({ sku, sectionId, isActive: false })
  await insertSiteProduct({ siteId, productId: deletedId, price: 150 })
  const { productId: liveId } = await insertCatalogProduct({ sku, sectionId, brandId })
  await insertSiteProduct({ siteId, productId: liveId, price: 173 })

  const { body } = await fetchCatalog(`${prefix}-site`, `${prefix}-section`)
  const catalog = body as CatalogResponse

  expect(catalog.products).toHaveLength(1)
  expect(catalog.products[0]).toMatchObject({ sku, price: 173 })
})

describe('CAT-22', () => {
  async function setup() {
    const prefix = `cat22-${uid()}`
    const s1 = `${prefix}-s1`
    const s2 = `${prefix}-s2`
    const s1Id = await insertSection(s1)
    const s2Id = await insertSection(s2)
    const siteId = await insertSite(`${prefix}-site`)
    const sku1 = `${prefix}-sku1`
    const sku2 = `${prefix}-sku2`
    const { productId: p1 } = await insertCatalogProduct({ sku: sku1, sectionId: s1Id })
    const { productId: p2 } = await insertCatalogProduct({ sku: sku2, sectionId: s2Id })
    await insertSiteProduct({ siteId, productId: p1 })
    await insertSiteProduct({ siteId, productId: p2 })
    return { prefix, site: `${prefix}-site`, s1, s2, sku1, sku2 }
  }

  test.each([
    { name: 'a missing header', header: () => undefined },
    { name: 'an empty header', header: () => '' },
    { name: 'a header of blanks and commas only', header: () => ' , ,' },
  ])('CAT-22 $name is 400 X-Site-Sections header is missing', async ({ header }) => {
    const f = await setup()

    const { status, body } = await fetchCatalog(f.site, header())

    expect(status).toBe(400)
    expect(body).toEqual({ error: 'X-Site-Sections header is missing' })
  })

  test('CAT-22 spaces around slugs are trimmed', async () => {
    const f = await setup()

    const { status, body } = await fetchCatalog(f.site, ` ${f.s1} , ${f.s2} `)

    expect(status).toBe(200)
    expect((body as CatalogResponse).products.map(p => p.sku)).toEqual([f.sku1, f.sku2])
  })

  test('CAT-22 a repeated slug is not an error and shows the product once', async () => {
    const f = await setup()

    const { status, body } = await fetchCatalog(f.site, `${f.s1},${f.s1}`)

    expect(status).toBe(200)
    expect((body as CatalogResponse).products.map(p => p.sku)).toEqual([f.sku1])
  })

  test('CAT-22 the first unknown slug in header order is named', async () => {
    const f = await setup()

    const { status, body } = await fetchCatalog(f.site, `${f.s1},${f.prefix}-nope-b,${f.prefix}-nope-a`)

    expect(status).toBe(400)
    expect(body).toEqual({ error: `Unknown section ${f.prefix}-nope-b` })
  })

  test('CAT-22 the slug case matters', async () => {
    const f = await setup()

    const { status, body } = await fetchCatalog(f.site, f.s1.toUpperCase())

    expect(status).toBe(400)
    expect(body).toEqual({ error: `Unknown section ${f.s1.toUpperCase()}` })
  })

  test('CAT-22 a missing X-Site wins over the sections header', async () => {
    const f = await setup()

    const res = await app.request('/catalog', { headers: { 'X-Site-Sections': f.s1 } })

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'X-Site header is missing' })
  })

  test('CAT-22 an unknown site wins over an unknown section', async () => {
    const f = await setup()

    const { status, body } = await fetchCatalog(`${f.prefix}-no-site`, `${f.prefix}-nope`)

    expect(status).toBe(404)
    expect(body).toEqual({ error: `Unknown site ${f.prefix}-no-site` })
  })
})

test('CAT-19 isTop true of the product is exposed in the response', async () => {
  const prefix = `cat19-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const sku = `${prefix}-sku`
  const { productId } = await insertCatalogProduct({ sku, sectionId, isTop: true })
  await insertSiteProduct({ siteId, productId })

  const { body } = await fetchCatalog(`${prefix}-site`, `${prefix}-section`)
  const catalog = body as CatalogResponse

  expect(catalog.products).toHaveLength(1)
  expect(catalog.products[0]).toMatchObject({ sku, isTop: true })
})

test('CAT-5 aroma group titles are returned alphabetically in Ukrainian order, not by codepoint', async () => {
  const prefix = `cat5-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const sku = `${prefix}-sku`
  const { productId } = await insertCatalogProduct({ sku, sectionId })
  await insertSiteProduct({ siteId, productId })

  const suffix = uid()
  const groupFuzhirni = `Фужерні-${suffix}`
  const groupIrysovi = `Ірисові-${suffix}`
  const groupDerevyani = `Дерев'яні-${suffix}`
  const groupAmbrovi = `Амброві-${suffix}`

  const fuzhirniId = await insertAromaGroup(groupFuzhirni)
  const irysoviId = await insertAromaGroup(groupIrysovi)
  const derevyaniId = await insertAromaGroup(groupDerevyani)
  const ambroviId = await insertAromaGroup(groupAmbrovi)

  await db.insert(productAromaGroups).values([
    { productId, aromaGroupId: fuzhirniId },
    { productId, aromaGroupId: irysoviId },
    { productId, aromaGroupId: derevyaniId },
    { productId, aromaGroupId: ambroviId },
  ])

  const { body } = await fetchCatalog(`${prefix}-site`, `${prefix}-section`)
  const catalog = body as CatalogResponse

  expect(catalog.products).toHaveLength(1)
  const product = catalog.products.find(p => p.sku === sku)
  expect(product).toBeDefined()
  expect(product).toMatchObject({ aromaGroups: [groupAmbrovi, groupDerevyani, groupIrysovi, groupFuzhirni] })
})

test('CAT-23 the common image is used when the site has none of its own', async () => {
  const prefix = `cat6-common-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const sku = `${prefix}-sku`
  const { productId } = await insertCatalogProduct({ sku, sectionId, image: false })
  await insertSiteProduct({ siteId, productId })
  await insertImage({ productId, siteId: null, path: `${prefix}-2.jpg`, width: 1254, height: 1254 })

  const { body } = await fetchCatalog(`${prefix}-site`, `${prefix}-section`)
  const catalog = body as CatalogResponse

  expect(catalog.products).toHaveLength(1)
  const product = catalog.products.find(p => p.sku === sku)
  expect(product).toBeDefined()
  expect(product).toMatchObject({
    image: {
      original: `/images/original/${prefix}-2.jpg`,
      small: `/images/360/${prefix}-2.jpg`,
      width: 1254,
      height: 1254,
    },
  })
})

test('CAT-23 the site image wins over the common image when the common image was inserted first', async () => {
  const prefix = `cat6-own-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const sku = `${prefix}-sku`
  const { productId } = await insertCatalogProduct({ sku, sectionId, image: false })
  await insertSiteProduct({ siteId, productId })
  await insertImage({ productId, siteId: null, path: `${prefix}-2.jpg`, width: 1254, height: 1254 })
  await insertImage({ productId, siteId, path: `${prefix}-2-own.jpg`, width: 800, height: 600 })

  const { body } = await fetchCatalog(`${prefix}-site`, `${prefix}-section`)
  const catalog = body as CatalogResponse

  expect(catalog.products).toHaveLength(1)
  const product = catalog.products.find(p => p.sku === sku)
  expect(product).toBeDefined()
  expect(product).toMatchObject({
    image: {
      original: `/images/original/${prefix}-2-own.jpg`,
      small: `/images/360/${prefix}-2-own.jpg`,
      width: 800,
      height: 600,
    },
  })
})

test('CAT-23 the site image wins over the common image even when the site image was inserted first', async () => {
  const prefix = `cat6-own-first-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const sku = `${prefix}-sku`
  const { productId } = await insertCatalogProduct({ sku, sectionId, image: false })
  await insertSiteProduct({ siteId, productId })
  await insertImage({ productId, siteId, path: `${prefix}-2-own.jpg`, width: 800, height: 600 })
  await insertImage({ productId, siteId: null, path: `${prefix}-2.jpg`, width: 1254, height: 1254 })

  const { body } = await fetchCatalog(`${prefix}-site`, `${prefix}-section`)
  const catalog = body as CatalogResponse

  expect(catalog.products).toHaveLength(1)
  const product = catalog.products.find(p => p.sku === sku)
  expect(product).toBeDefined()
  expect(product).toMatchObject({
    image: {
      original: `/images/original/${prefix}-2-own.jpg`,
      small: `/images/360/${prefix}-2-own.jpg`,
      width: 800,
      height: 600,
    },
  })
})

test('CAT-23 an image belonging to another site is never used, the product with only that image is not in the answer', async () => {
  const prefix = `cat6-other-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const otherSiteId = await insertSite(`${prefix}-other-site`)
  const sku = `${prefix}-sku`
  const { productId } = await insertCatalogProduct({ sku, sectionId, image: false })
  await insertSiteProduct({ siteId, productId })
  await insertImage({ productId, siteId: otherSiteId, path: `${prefix}-2-other.jpg`, width: 500, height: 500 })

  const { body } = await fetchCatalog(`${prefix}-site`, `${prefix}-section`)
  const catalog = body as CatalogResponse

  expect(catalog.products).toEqual([])
})

test('CAT-7 a section without any shown product is excluded', async () => {
  const prefix = `cat7-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)
  const sku = `${prefix}-sku`
  const { productId } = await insertCatalogProduct({ sku, sectionId })
  await insertSiteProduct({ siteId, productId })
  await insertSection(`${prefix}-empty-section`)

  const { body } = await fetchCatalog(`${prefix}-site`, `${prefix}-section,${prefix}-empty-section`)
  const catalog = body as CatalogResponse

  expect(catalog.sections).toEqual([{ slug: `${prefix}-section`, title: `${prefix}-section title` }])
})

test('CAT-7 a section whose products are all not shown is excluded, unlike a section with a shown product', async () => {
  const prefix = `cat7-hidden-${uid()}`
  const shownSectionId = await insertSection(`${prefix}-shown-section`)
  const hiddenSectionId = await insertSection(`${prefix}-hidden-section`)
  const unnamedSectionId = await insertSection(`${prefix}-unnamed-section`)
  const siteId = await insertSite(`${prefix}-site`)

  const { productId: shownProductId } = await insertCatalogProduct({
    sku: `${prefix}-shown-sku`,
    sectionId: shownSectionId,
  })
  await insertSiteProduct({ siteId, productId: shownProductId })

  const { productId: noImageId } = await insertCatalogProduct({
    sku: `${prefix}-no-image-sku`,
    sectionId: hiddenSectionId,
    image: false,
  })
  await insertSiteProduct({ siteId, productId: noImageId })

  const { productId: deletedId } = await insertCatalogProduct({
    sku: `${prefix}-deleted-sku`,
    sectionId: hiddenSectionId,
    isActive: false,
  })
  await insertSiteProduct({ siteId, productId: deletedId })

  const { productId: unnamedId } = await insertCatalogProduct({
    sku: `${prefix}-unnamed-sku`,
    sectionId: unnamedSectionId,
  })
  await insertSiteProduct({ siteId, productId: unnamedId })

  const { body } = await fetchCatalog(`${prefix}-site`, `${prefix}-shown-section,${prefix}-hidden-section`)
  const catalog = body as CatalogResponse

  expect(catalog.sections).toEqual([{ slug: `${prefix}-shown-section`, title: `${prefix}-shown-section title` }])
})

test('CAT-7 sections are ordered by ascending section id, not by which section got a product first', async () => {
  const prefix = `cat7-order-${uid()}`
  const siteId = await insertSite(`${prefix}-site`)
  const sectionZId = await insertSection(`${prefix}-z-section`)
  const sectionAId = await insertSection(`${prefix}-a-section`)

  const { productId: productAId } = await insertCatalogProduct({ sku: `${prefix}-a-sku`, sectionId: sectionAId })
  const { productId: productZId } = await insertCatalogProduct({ sku: `${prefix}-z-sku`, sectionId: sectionZId })
  await insertSiteProduct({ siteId, productId: productAId })
  await insertSiteProduct({ siteId, productId: productZId })

  const { body } = await fetchCatalog(`${prefix}-site`, `${prefix}-a-section,${prefix}-z-section`)
  const catalog = body as CatalogResponse

  expect(catalog.sections.map(s => s.slug)).toEqual([`${prefix}-z-section`, `${prefix}-a-section`])
})

test('CAT-8 products are ordered by ascending product id, not by sku', async () => {
  const prefix = `cat8-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const siteId = await insertSite(`${prefix}-site`)

  const { productId: productZId } = await insertCatalogProduct({ sku: `${prefix}-z-sku`, sectionId })
  const { productId: productAId } = await insertCatalogProduct({ sku: `${prefix}-a-sku`, sectionId })
  await insertSiteProduct({ siteId, productId: productZId })
  await insertSiteProduct({ siteId, productId: productAId })

  const { body } = await fetchCatalog(`${prefix}-site`, `${prefix}-section`)
  const catalog = body as CatalogResponse

  expect(catalog.products.map(p => p.sku)).toEqual([`${prefix}-z-sku`, `${prefix}-a-sku`])
})

test('CAT-9 a site with no shown products responds 200 with empty arrays and its settings', async () => {
  const prefix = `cat9-${uid()}`
  await insertSite(`${prefix}-site`)
  await insertSection(`${prefix}-section`)

  const { status, body } = await fetchCatalog(`${prefix}-site`, `${prefix}-section`)

  expect(status).toBe(200)
  expect(body).toEqual({ sections: [], products: [], hits: [], settings: expect.any(Object) })
})

test('CAT-10 a request without X-Site is rejected with 400', async () => {
  const res = await app.request('/catalog')

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'X-Site header is missing' })
})

test('CAT-10 an unknown site slug is rejected with 404', async () => {
  const slug = `cat10-unknown-${uid()}`

  const { status, body } = await fetchCatalog(slug)

  expect(status).toBe(404)
  expect(body).toEqual({ error: `Unknown site ${slug}` })
})

test('CAT-11 the sku determines the volume, ignoring a misleading section title', async () => {
  const prefix = `cat11-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`, 'Унісекс 100 мл')
  const siteId = await insertSite(`${prefix}-site`)
  const sku = fiveMlSku()
  const { productId } = await insertCatalogProduct({ sku, sectionId })
  await insertSiteProduct({ siteId, productId })

  const { body } = await fetchCatalog(`${prefix}-site`, `${prefix}-section`)
  const catalog = body as CatalogResponse

  expect(catalog.products).toHaveLength(1)
  const product = catalog.products.find(p => p.sku === sku)
  expect(product).toBeDefined()
  expect(product).toMatchObject({ volumeMl: 5 })
})

type SettingValue = { min: number; max: number } | string | number | { name: string; line: string }[] | string[]

const COMMON_AND_BOTH_KEYS = Object.freeze([
  'contacts.phone1',
  'contacts.phone2',
  'contacts.hours',
  'contacts.viber',
  'cart.bottleFee',
  'cart.sprayFee',
  'cart.packingFee',
  'cart.fopDiscount',
  'cart.setTitle',
  'cart.setText',
  'cart.fopName',
  'cart.fopIban',
  'cart.fopTaxId',
  'cart.fopCard',
  'labels.custom',
  'labels.customSections',
  'labels.volume',
  'labels.volumeSections',
  'labels.longevity',
  'labels.longevitySections',
  'labels.oils',
  'labels.oilsSections',
])

const SEEDED_SITE_VALUES = Object.freeze({
  'home.visitors': { min: 700, max: 900 },
  'home.checkouts': { min: 50, max: 60 },
  'card.leftTop': { min: 4, max: 8 },
  'card.leftRegular': { min: 6, max: 13 },
  'card.orderedTop': { min: 70000, max: 85000 },
  'card.orderedRegular': { min: 30000, max: 40000 },
  'contacts.addresses': [],
  'cart.setPrice': 135,
  'description.oils': 35,
  'description.longevity': 28,
})

async function commonRows() {
  const rows = await db
    .select({ key: siteSettings.key, value: siteSettings.value })
    .from(siteSettings)
    .where(and(isNull(siteSettings.siteId), inArray(siteSettings.key, [...COMMON_AND_BOTH_KEYS])))
  return Object.fromEntries(rows.map(row => [row.key, row.value])) as Record<string, SettingValue>
}

async function insertOwnSetting(siteId: number, key: string, value: SettingValue) {
  await db.insert(siteSettings).values({ key, siteId, value })
}

async function settingsOf(slug: string) {
  const sectionSlug = `${slug}-section`
  await db
    .insert(sections)
    .values({ slug: sectionSlug, title: `${sectionSlug} title` })
    .onConflictDoNothing()
  const { status, body } = await fetchCatalog(slug, sectionSlug)
  expect(status).toBe(200)
  return (body as CatalogResponse).settings
}

test('CAT-12 a site takes its own site values, its own eyes range, and the common rows for the shared keys', async () => {
  const prefix = `cat12-a-${uid()}`
  await insertSite(`${prefix}-a`, {
    'home.visitors': { min: 11, max: 12 },
    'card.watchingTop': { min: 21, max: 22 },
  })
  await insertSite(`${prefix}-b`)
  const common = await commonRows()

  const settings = await settingsOf(`${prefix}-a`)

  expect(Object.keys(settings).sort()).toEqual(
    SETTINGS.map(s => s.key)
      .filter(
        k =>
          k !== 'card.watchingRegular' &&
          k !== 'sale.timerMinutes' &&
          !k.startsWith('labels.menu') &&
          !k.endsWith('Alt') &&
          !k.endsWith('AltSections') &&
          k !== 'description.shortSections' &&
          k !== 'description.composition' &&
          k !== 'stock.staticSections' &&
          k !== 'pixels.meta' &&
          k !== 'pixels.tiktok' &&
          k !== 'pixels.gtm'
      )
      .sort()
  )
  expect(settings).toEqual({
    ...SEEDED_SITE_VALUES,
    ...common,
    'home.visitors': { min: 11, max: 12 },
    'card.watchingTop': { min: 21, max: 22 },
  })
  expect(settings).not.toHaveProperty('sale.timerMinutes')
})

test('CAT-12 the other site gets its own seeded values and nothing of the first one, no eyes ranges', async () => {
  const prefix = `cat12-b-${uid()}`
  await insertSite(`${prefix}-a`, {
    'home.visitors': { min: 11, max: 12 },
    'card.watchingTop': { min: 21, max: 22 },
  })
  await insertSite(`${prefix}-b`)
  const common = await commonRows()

  const settings = await settingsOf(`${prefix}-b`)

  expect(settings).toEqual({ ...SEEDED_SITE_VALUES, ...common })
  expect(settings).not.toHaveProperty('card.watchingTop')
  expect(settings).not.toHaveProperty('card.watchingRegular')
  expect(settings).not.toHaveProperty('card.watchingOn')
})

test('CAT-12 each site gets its own value while an empty site still gets settings', async () => {
  const prefix = `cat12-e-${uid()}`
  const a = await insertSite(`${prefix}-a`, { 'home.checkouts': { min: 5, max: 6 } })
  await insertSite(`${prefix}-b`, { 'home.checkouts': { min: 7, max: 8 } })
  const sectionId = await insertSection(`${prefix}-section`)
  const { productId } = await insertCatalogProduct({ sku: `${prefix}-sku`, sectionId })
  await insertSiteProduct({ siteId: a, productId })

  const responseA = await fetchCatalog(`${prefix}-a`, `${prefix}-section`)
  const responseB = await fetchCatalog(`${prefix}-b`, `${prefix}-section`)

  const catalogA = responseA.body as CatalogResponse
  const catalogB = responseB.body as CatalogResponse
  expect(catalogA.settings['home.checkouts']).toEqual({ min: 5, max: 6 })
  expect(catalogA.products).toHaveLength(1)
  expect(catalogB.settings['home.checkouts']).toEqual({ min: 7, max: 8 })
  expect(catalogB.sections).toEqual([])
  expect(catalogB.products).toEqual([])
})

test('CAT-12 a change in the table shows in the next response', async () => {
  const prefix = `cat12-f-${uid()}`
  const a = await insertSite(`${prefix}-a`, { 'home.visitors': { min: 11, max: 12 } })
  const first = await settingsOf(`${prefix}-a`)

  await db
    .update(siteSettings)
    .set({ value: { min: 30, max: 40 } })
    .where(and(eq(siteSettings.siteId, a), eq(siteSettings.key, 'home.visitors')))
  const second = await settingsOf(`${prefix}-a`)

  expect(first['home.visitors']).toEqual({ min: 11, max: 12 })
  expect(second['home.visitors']).toEqual({ min: 30, max: 40 })
})

test('CAT-12 an address list is returned in its order and an empty list is a value, per site', async () => {
  const prefix = `cat12-g-${uid()}`
  const list = [
    { name: 'Склад Y', line: 'вул. Друга, 2' },
    { name: 'Офіс X', line: 'вул. Перша, 1' },
  ]
  await insertSite(`${prefix}-a`, { 'contacts.addresses': list })
  await insertSite(`${prefix}-b`)

  const settingsA = await settingsOf(`${prefix}-a`)
  const settingsB = await settingsOf(`${prefix}-b`)

  expect(settingsA['contacts.addresses']).toEqual(list)
  expect(settingsB['contacts.addresses']).toEqual([])
  expect(settingsB).toHaveProperty(['contacts.addresses'])
})

test('CAT-12 an own row of a site for a common key does not act', async () => {
  const prefix = `cat12-h-${uid()}`
  const a = await insertSite(`${prefix}-a`)
  await insertOwnSetting(a, 'cart.bottleFee', 99)
  const common = await commonRows()

  const settings = await settingsOf(`${prefix}-a`)

  expect(settings['cart.bottleFee']).toBe(common['cart.bottleFee'])
  expect(settings['cart.bottleFee']).not.toBe(99)
})

test('PX-6 the catalog carries the pixel lists of a site as stored, PX-4 a site without pixel rows answers 200 and has no pixel keys', async () => {
  const prefix = `px6-${uid()}`
  await insertSite(`${prefix}-a`, {
    'pixels.meta': ['1413855910857120', '1104238154433554'],
    'pixels.tiktok': ['DB92VAJC77U57RLA36NG', 'DAHF0DRC77U250DBOL5G'],
  })
  await insertSite(`${prefix}-b`)
  await insertSite(`${prefix}-c`, { 'pixels.tiktok': [] })

  const settingsA = await settingsOf(`${prefix}-a`)
  const settingsB = await settingsOf(`${prefix}-b`)
  const settingsC = await settingsOf(`${prefix}-c`)

  expect(settingsA['pixels.meta']).toEqual(['1413855910857120', '1104238154433554'])
  expect(settingsA['pixels.tiktok']).toEqual(['DB92VAJC77U57RLA36NG', 'DAHF0DRC77U250DBOL5G'])
  expect(settingsB).not.toHaveProperty('pixels.meta')
  expect(settingsB).not.toHaveProperty('pixels.tiktok')
  expect(settingsB['cart.setPrice']).toBe(135)
  expect(settingsC['pixels.tiktok']).toEqual([])
  expect(settingsC).not.toHaveProperty('pixels.meta')
})

test('CAT-12 an optional key without a value of the site is absent and a common row of it does not stand in', async () => {
  const prefix = `cat12-i-${uid()}`
  const e = await insertSite(`${prefix}-e`)
  await db
    .delete(siteSettings)
    .where(and(eq(siteSettings.siteId, e), inArray(siteSettings.key, ['home.visitors', 'contacts.addresses'])))
  await db.insert(siteSettings).values({ key: 'home.visitors', siteId: null, value: { min: 1, max: 2 } })

  try {
    await insertSection(`${prefix}-e-section`)
    const { status, body } = await fetchCatalog(`${prefix}-e`, `${prefix}-e-section`)

    expect(status).toBe(200)
    const settings = (body as CatalogResponse).settings
    expect(settings).not.toHaveProperty('home.visitors')
    expect(settings).not.toHaveProperty('contacts.addresses')
    expect(settings['home.checkouts']).toEqual({ min: 50, max: 60 })
  } finally {
    await db.delete(siteSettings).where(and(isNull(siteSettings.siteId), eq(siteSettings.key, 'home.visitors')))
  }
})

test('CAT-12 a required key without a value of the site answers 500 and a common row of it does not stand in', async () => {
  const prefix = `cat12-j-${uid()}`
  const d = await insertSite(`${prefix}-d`)
  await db.delete(siteSettings).where(and(eq(siteSettings.siteId, d), eq(siteSettings.key, 'description.oils')))
  await db.insert(siteSettings).values({ key: 'description.oils', siteId: null, value: 99 })

  try {
    await insertSection(`${prefix}-d-section`)
    const res = await app.request('/catalog', {
      headers: { 'X-Site': `${prefix}-d`, 'X-Site-Sections': `${prefix}-d-section` },
    })

    expect(res.status).toBe(500)
  } finally {
    await db.delete(siteSettings).where(and(isNull(siteSettings.siteId), eq(siteSettings.key, 'description.oils')))
  }
})

test('CAT-14 requisites arrive as stored strings, a site with its own IBAN keeps the common recipient, tax id and card', async () => {
  const prefix = `cat14-${uid()}`
  const a = await insertSite(`${prefix}-a`)
  await insertSite(`${prefix}-b`)
  await insertOwnSetting(a, 'cart.fopIban', 'UA213223130000026007233566001')
  const common = await commonRows()

  const settingsA = await settingsOf(`${prefix}-a`)
  const settingsB = await settingsOf(`${prefix}-b`)

  expect(settingsA['cart.fopIban']).toBe('UA213223130000026007233566001')
  expect(settingsA['cart.fopName']).toBe(common['cart.fopName'])
  expect(settingsA['cart.fopTaxId']).toBe(common['cart.fopTaxId'])
  expect(settingsA['cart.fopCard']).toBe(common['cart.fopCard'])
  expect(settingsB['cart.fopName']).toBe(common['cart.fopName'])
  expect(settingsB['cart.fopIban']).toBe(common['cart.fopIban'])
  expect(settingsB['cart.fopTaxId']).toBe(common['cart.fopTaxId'])
  expect(settingsB['cart.fopCard']).toBe(common['cart.fopCard'])
  expect(settingsB['cart.fopIban']).not.toBe('UA213223130000026007233566001')
  expect(settingsB['cart.fopCard']).toMatch(/^\d{16}$/)
  expect(settingsB['cart.fopIban']).toMatch(/^UA\d{27}$/)
})

test('CAT-14 own tax id and card of a site come as stored, with the leading zero and without spaces', async () => {
  const prefix = `cat14-own-${uid()}`
  const a = await insertSite(`${prefix}-a`)
  await insertOwnSetting(a, 'cart.fopTaxId', '01234567')
  await insertOwnSetting(a, 'cart.fopCard', '4111111111111111')
  await insertOwnSetting(a, 'cart.fopName', 'ФОП Тест Тестович')

  const settings = await settingsOf(`${prefix}-a`)

  expect(settings['cart.fopTaxId']).toBe('01234567')
  expect(settings['cart.fopCard']).toBe('4111111111111111')
  expect(settings['cart.fopName']).toBe('ФОП Тест Тестович')
})

const PLACEHOLDER_DESCRIPTION = '<p>Масла - {масла}%, стойкость {стойкость} год</p>'

async function setupDescriptionSites(input: {
  description: string
  title?: string
  a?: Partial<Record<'description.oils' | 'description.longevity', number>>
  b?: Partial<Record<'description.oils' | 'description.longevity', number>>
}) {
  const prefix = `cat13-${uid()}`
  const a = await insertSite(`${prefix}-a`, input.a)
  const b = await insertSite(`${prefix}-b`, input.b)
  const sectionId = await insertSection(`${prefix}-section`)
  const { productId } = await insertCatalogProduct({
    sku: `${prefix}-sku`,
    sectionId,
    descriptionHtml: input.description,
    title: input.title,
  })
  await insertSiteProduct({ siteId: a, productId })
  await insertSiteProduct({ siteId: b, productId })
  return { a, slugA: `${prefix}-a`, slugB: `${prefix}-b`, sections: `${prefix}-section` }
}

async function descriptionOf(slug: string, sections: string) {
  const { status, body } = await fetchCatalog(slug, sections)
  expect(status).toBe(200)
  const catalog = body as CatalogResponse
  expect(catalog.products).toHaveLength(1)
  return catalog.products[0]!
}

test.each([
  { site: 'slugA', expected: '<p>Масла - 35%, стойкость 28 год</p>' },
  { site: 'slugB', expected: '<p>Масла - 40%, стойкость 24 год</p>' },
] as const)('CAT-13 the common description is filled with the values of $site', async ({ site, expected }) => {
  const slugs = await setupDescriptionSites({
    description: PLACEHOLDER_DESCRIPTION,
    a: { 'description.oils': 35, 'description.longevity': 28 },
    b: { 'description.oils': 40, 'description.longevity': 24 },
  })

  const product = await descriptionOf(slugs[site], slugs.sections)

  expect(product.descriptionHtml).toBe(expected)
})

test('CAT-13 a description without a placeholder is returned as in the base', async () => {
  const slugs = await setupDescriptionSites({
    description: '<p>Масла - 40%</p>',
    a: { 'description.oils': 35, 'description.longevity': 28 },
  })

  const product = await descriptionOf(slugs.slugA, slugs.sections)

  expect(product.descriptionHtml).toBe('<p>Масла - 40%</p>')
})

test('CAT-13 only the description is filled, a title with a placeholder stays as it is', async () => {
  const slugs = await setupDescriptionSites({
    description: '<p>{масла}</p>',
    title: '{масла}',
    a: { 'description.oils': 35, 'description.longevity': 28 },
  })

  const product = await descriptionOf(slugs.slugA, slugs.sections)

  expect(product.descriptionHtml).toBe('<p>35</p>')
  expect(product.title).toBe('{масла}')
})

test('CAT-13 a change of the oils value shows in the next description without a cache', async () => {
  const slugs = await setupDescriptionSites({
    description: PLACEHOLDER_DESCRIPTION,
    a: { 'description.oils': 35, 'description.longevity': 28 },
  })
  const first = await descriptionOf(slugs.slugA, slugs.sections)

  await db
    .update(siteSettings)
    .set({ value: 36 })
    .where(and(eq(siteSettings.siteId, slugs.a), eq(siteSettings.key, 'description.oils')))
  const second = await descriptionOf(slugs.slugA, slugs.sections)

  expect(first.descriptionHtml).toBe('<p>Масла - 35%, стойкость 28 год</p>')
  expect(second.descriptionHtml).toBe('<p>Масла - 36%, стойкость 28 год</p>')
})

const SKU_SUFFIXES = ['d', 'c', 'b', 'a', 'e', 'e']

type HitProduct = { isTop?: boolean; isActive?: boolean; unnamedSection?: boolean; ownImageOnly?: boolean }

// P1..P4 get ascending ids and skus that sort against the ids; P5 and P6 (index 4, 5) are optional extras
async function hitsScenario(input: {
  rows: [number, number][]
  products?: Record<number, HitProduct>
  withP5P6?: boolean
}) {
  const prefix = `cat18-${uid()}`
  const sectionId = await insertSection(`${prefix}-s1`)
  const unnamedSectionId = await insertSection(`${prefix}-s2`)
  const siteAId = await insertSite(`${prefix}-site-a`)
  const siteBId = await insertSite(`${prefix}-site-b`)
  const brandId = await insertBrand(`Brand ${prefix}`)
  const ids: number[] = []
  const count = input.withP5P6 ? 6 : 4
  for (let i = 0; i < count; i++) {
    const spec = input.products?.[i] ?? {}
    const { productId } = await insertCatalogProduct({
      sku: `${prefix}-${SKU_SUFFIXES[i]}`,
      sectionId: spec.unnamedSection ? unnamedSectionId : sectionId,
      brandId,
      isTop: spec.isTop ?? true,
      isActive: spec.isActive ?? true,
      image: spec.ownImageOnly ? false : undefined,
    })
    if (spec.ownImageOnly) {
      await insertImage({ productId, siteId: siteAId, path: `${prefix}-own-${i}.jpg`, width: 10, height: 10 })
    }
    await insertSiteProduct({ siteId: siteAId, productId, price: 100 })
    await insertSiteProduct({ siteId: siteBId, productId, price: 100 })
    ids.push(productId)
  }
  await db.insert(hitPositions).values(input.rows.map(([i, position]) => ({ productId: ids[i]!, position })))
  const a = (await fetchCatalog(`${prefix}-site-a`, `${prefix}-s1`)).body as CatalogResponse
  const b = (await fetchCatalog(`${prefix}-site-b`, `${prefix}-s1`)).body as CatalogResponse
  return { prefix, hitsA: a.hits, hitsB: b.hits }
}

function names(prefix: string, indexes: number[]) {
  return indexes.map(i => `${prefix}-${SKU_SUFFIXES[i - 1]}`)
}

test('CAT-18 rows order the tops, the rest follow by product id, and both sites see one order', async () => {
  const { prefix, hitsA, hitsB } = await hitsScenario({
    rows: [
      [2, 5],
      [0, 9],
    ],
  })

  expect(hitsA).toEqual(names(prefix, [3, 1, 2, 4]))
  expect(hitsB).toEqual(names(prefix, [3, 1, 2, 4]))
})

test('CAT-18 a non-top product with a row is left out and takes no place', async () => {
  const { prefix, hitsA } = await hitsScenario({
    rows: [
      [3, 1],
      [1, 2],
    ],
    products: { 1: { isTop: false } },
  })

  expect(hitsA).toEqual(names(prefix, [4, 1, 3]))
})

test('CAT-18 a product of a section the site did not name is left out and takes no place', async () => {
  const { prefix, hitsA } = await hitsScenario({
    rows: [
      [3, 1],
      [1, 2],
    ],
    products: { 1: { unnamedSection: true } },
  })

  expect(hitsA).toEqual(names(prefix, [4, 1, 3]))
})

test('CAT-18 a product with only the own site image is shown among the hits', async () => {
  const { prefix, hitsA } = await hitsScenario({
    rows: [
      [3, 1],
      [1, 2],
    ],
    products: { 1: { ownImageOnly: true } },
  })

  expect(hitsA).toEqual(names(prefix, [4, 2, 1, 3]))
})

test('CAT-18 a deleted top product does not take the place of a live one with the same sku', async () => {
  const { prefix, hitsA } = await hitsScenario({
    rows: [
      [4, 1],
      [3, 2],
    ],
    products: { 4: { isActive: false } },
    withP5P6: true,
  })

  expect(hitsA).toEqual([`${prefix}-a`, `${prefix}-d`, `${prefix}-c`, `${prefix}-b`, `${prefix}-e`])
})

test('CAT-12 an own sale.timerMinutes of a site is returned, a site without it gets no key although a common row exists', async () => {
  const prefix = `cat12-t-${uid()}`
  await insertSite(`${prefix}-a`, { 'sale.timerMinutes': 5 })
  await insertSite(`${prefix}-b`)
  await db.insert(siteSettings).values({ key: 'sale.timerMinutes', siteId: null, value: 9 })

  try {
    const settingsA = await settingsOf(`${prefix}-a`)
    const settingsB = await settingsOf(`${prefix}-b`)

    expect(settingsA['sale.timerMinutes']).toBe(5)
    expect(settingsB).not.toHaveProperty('sale.timerMinutes')
  } finally {
    await db.delete(siteSettings).where(and(isNull(siteSettings.siteId), eq(siteSettings.key, 'sale.timerMinutes')))
  }
})

async function setupSuperSale() {
  const prefix = `cat20-${uid()}`
  const sectionId = await insertSection(`${prefix}-section`)
  const l = await insertSite(`${prefix}-L`, { 'sale.timerMinutes': 5 })
  const l2 = await insertSite(`${prefix}-L2`, { 'sale.timerMinutes': 5 })
  const n = await insertSite(`${prefix}-N`)
  const skuA = `${prefix}-a`
  const skuB = `${prefix}-b`
  const skuC = `${prefix}-c`
  const { productId: productA } = await insertCatalogProduct({ sku: skuA, sectionId })
  const { productId: productB } = await insertCatalogProduct({ sku: skuB, sectionId })
  const { productId: productC } = await insertCatalogProduct({ sku: skuC, sectionId })
  for (const siteId of [l, l2, n]) {
    await insertSiteProduct({ siteId, productId: productA, price: 159 })
  }
  await insertSiteProduct({ siteId: l, productId: productB, price: 149 })
  await insertSiteProduct({ siteId: l2, productId: productB, price: 149 })
  await insertSiteProduct({ siteId: l, productId: productC, price: 173 })
  return { prefix, sections: `${prefix}-section`, sectionId, l, l2, n, skuA, skuB, skuC, productA, productB, productC }
}

async function listProduct(siteId: number, productId: number, salePrice: number) {
  await db.insert(superSaleProducts).values({ siteId, productId, salePrice })
}

async function catalogProduct(slug: string, sku: string, sections: string) {
  const { status, body } = await fetchCatalog(slug, sections)
  expect(status).toBe(200)
  const found = (body as CatalogResponse).products.filter(product => product.sku === sku)
  expect(found).toHaveLength(1)
  return found[0]!
}

test('CAT-20 a listed product with a sale price below the site price carries salePrice and keeps the full price', async () => {
  const f = await setupSuperSale()
  await listProduct(f.l, f.productA, 113)

  const product = await catalogProduct(`${f.prefix}-L`, f.skuA, f.sections)

  expect(product.price).toBe(159)
  expect(product.salePrice).toBe(113)
})

test.each([
  { name: 'equal to the site price', listPrice: 149 },
  { name: 'above the site price', listPrice: 150 },
])('CAT-20 a sale price $name gives no salePrice key', async ({ listPrice }) => {
  const f = await setupSuperSale()
  await listProduct(f.l, f.productB, listPrice)

  const product = await catalogProduct(`${f.prefix}-L`, f.skuB, f.sections)

  expect(product.price).toBe(149)
  expect(product).not.toHaveProperty('salePrice')
})

test('CAT-20 a list row of a deleted product with the same sku gives the live product no salePrice', async () => {
  const f = await setupSuperSale()
  const { productId: deletedId } = await insertCatalogProduct({
    sku: f.skuC,
    sectionId: f.sectionId,
    isActive: false,
    brandId: await insertBrand(`Brand deleted ${f.prefix}`),
  })
  await insertSiteProduct({ siteId: f.l, productId: deletedId, price: 150 })
  await listProduct(f.l, deletedId, 113)

  const product = await catalogProduct(`${f.prefix}-L`, f.skuC, f.sections)

  expect(product.price).toBe(173)
  expect(product).not.toHaveProperty('salePrice')
})

test('CAT-20 a site without sale.timerMinutes gives no salePrice even with a row in the table', async () => {
  const f = await setupSuperSale()
  await listProduct(f.n, f.productA, 113)

  const product = await catalogProduct(`${f.prefix}-N`, f.skuA, f.sections)

  expect(product.price).toBe(159)
  expect(product).not.toHaveProperty('salePrice')
})

test('CAT-20 each site with a feature reads its own list, in one test for both sites', async () => {
  const f = await setupSuperSale()
  await listProduct(f.l, f.productA, 113)
  await listProduct(f.l, f.productB, 118)
  await listProduct(f.l2, f.productA, 99)

  const onLA = await catalogProduct(`${f.prefix}-L`, f.skuA, f.sections)
  const onLB = await catalogProduct(`${f.prefix}-L`, f.skuB, f.sections)
  const onL2A = await catalogProduct(`${f.prefix}-L2`, f.skuA, f.sections)
  const onL2B = await catalogProduct(`${f.prefix}-L2`, f.skuB, f.sections)

  expect(onLA.salePrice).toBe(113)
  expect(onLB.salePrice).toBe(118)
  expect(onL2A.salePrice).toBe(99)
  expect(onL2B).not.toHaveProperty('salePrice')
})

test('CAT-20 an edit and a removal of the list row are visible in the next responses', async () => {
  const f = await setupSuperSale()
  await listProduct(f.l, f.productA, 113)
  const seen: (number | undefined)[] = []

  seen.push((await catalogProduct(`${f.prefix}-L`, f.skuA, f.sections)).salePrice)
  await db
    .update(superSaleProducts)
    .set({ salePrice: 119 })
    .where(and(eq(superSaleProducts.siteId, f.l), eq(superSaleProducts.productId, f.productA)))
  seen.push((await catalogProduct(`${f.prefix}-L`, f.skuA, f.sections)).salePrice)
  await db
    .delete(superSaleProducts)
    .where(and(eq(superSaleProducts.siteId, f.l), eq(superSaleProducts.productId, f.productA)))
  const last = await catalogProduct(`${f.prefix}-L`, f.skuA, f.sections)

  expect(seen).toEqual([113, 119])
  expect(last).not.toHaveProperty('salePrice')
})
