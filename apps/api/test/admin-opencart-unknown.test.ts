import { randomInt, randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, expect, test } from 'vitest'
import type { AdminCard, AdminCardUpdate } from '@limans/contracts/admin-product-card'

beforeAll(() => {
  process.env.OPENCART_STOCK_URL = 'http://127.0.0.1:9/stock'
})

afterAll(async () => {
  const { db } = await import('../src/db/client.ts')
  await db.$client.end()
})

async function signIn() {
  const { createAccount } = await import('../src/admin/accounts.ts')
  const { app } = await import('../src/app.ts')
  const login = `u${randomUUID().slice(0, 8)}`
  const created = await createAccount({ login, name: 'Влад', password: 'secret-pass-1', isOwner: false })
  if (!created.ok) {
    throw new Error(`createAccount failed: ${JSON.stringify(created.problems)}`)
  }
  const signed = await app.request('/admin/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Client-IP': `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`,
    },
    body: JSON.stringify({ login, password: 'secret-pass-1' }),
  })
  return signed.headers
    .getSetCookie()
    .find(part => part.startsWith('admin_session='))!
    .split(';')[0]!
}

test('PC-17 an unreachable feed answers known null', async () => {
  const { app } = await import('../src/app.ts')

  const res = await app.request('/admin/opencart?sku=PC1', { headers: { Cookie: await signIn() } })

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ known: null })
})

async function makeWorld() {
  const { db } = await import('../src/db/client.ts')
  const { brands, sections, sites } = await import('../src/db/schema.ts')
  const u = randomUUID().slice(0, 8)
  const section = `sec-${u}`
  const brand = `Chanel ${u}`
  const [sectionRow] = await db
    .insert(sections)
    .values({ slug: section, title: 'Розділ А' })
    .returning({ id: sections.id })
  const [brandRow] = await db.insert(brands).values({ title: brand }).returning({ id: brands.id })
  await db.insert(sites).values({ slug: `s-one-${u}`, title: 'one' })
  return { u, section, sectionId: sectionRow!.id, brand, brandId: brandRow!.id }
}

// the body carries every site of the table, read right before the request
async function bodyOf(world: Awaited<ReturnType<typeof makeWorld>>, sku: string): Promise<AdminCardUpdate> {
  const { db } = await import('../src/db/client.ts')
  const { sites } = await import('../src/db/schema.ts')
  const slugs = await db.select({ slug: sites.slug }).from(sites).orderBy(sites.id)
  return {
    sku,
    title: 'Парфуми №1',
    section: world.section,
    brand: world.brand,
    aromaGroups: [],
    descriptionHtml: '<p>A</p>',
    isTop: false,
    sites: slugs.map(({ slug }) => ({ site: slug, price: 166 })),
  }
}

async function send(method: 'POST' | 'PATCH', path: string, body: AdminCardUpdate) {
  const { app } = await import('../src/app.ts')
  const res = await app.request(path, {
    method,
    headers: { Cookie: await signIn(), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { status: res.status, body: (await res.json()) as { product?: AdminCard } }
}

test('PC-22 an unreachable feed does not stop a POST, the product is created', async () => {
  const world = await makeWorld()
  const sku = `PC404-${world.u}`

  const res = await send('POST', '/admin/products', await bodyOf(world, sku))

  expect(res.status).toBe(201)
  expect(res.body.product!.sku).toBe(sku)
})

test('PC-22 an unreachable feed does not stop a PATCH that changes the SKU', async () => {
  const world = await makeWorld()
  const { db } = await import('../src/db/client.ts')
  const { products, siteProducts, sites } = await import('../src/db/schema.ts')
  const sku = `PC1-${world.u}`
  const renamed = `PC404-${world.u}`
  const [row] = await db
    .insert(products)
    .values({
      sku,
      sectionId: world.sectionId,
      title: 'Парфуми №1',
      brandId: world.brandId,
      descriptionHtml: '<p>A</p>',
    })
    .returning({ id: products.id })
  for (const site of await db.select({ id: sites.id }).from(sites)) {
    await db.insert(siteProducts).values({ siteId: site.id, productId: row!.id, price: 166 })
  }

  const res = await send('PATCH', `/admin/products/${encodeURIComponent(sku)}`, await bodyOf(world, renamed))

  expect(res.status).toBe(200)
  expect(res.body.product!.sku).toBe(renamed)
  expect(await db.select().from(products).where(eq(products.sku, renamed))).toHaveLength(1)
})
