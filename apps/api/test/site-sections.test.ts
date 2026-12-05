import { randomInt, randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { afterAll, expect, test } from 'vitest'
import { createAccount } from '../src/admin/accounts.ts'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import {
  brands,
  images,
  products,
  sections,
  siteProducts,
  siteSections,
  siteSettings,
  sites,
} from '../src/db/schema.ts'
import { seedSiteSettings } from './site-settings-seed.ts'

afterAll(async () => {
  await db.$client.end()
})

function uid() {
  return randomUUID().slice(0, 8)
}

async function login() {
  const name = `u${uid()}`
  const result = await createAccount({ login: name, name: 'Влад', password: 'secret-pass-1', isOwner: true })
  if (!result.ok) {
    throw new Error('createAccount failed')
  }
  const res = await app.request('/admin/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Client-IP': `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`,
    },
    body: JSON.stringify({ login: name, password: 'secret-pass-1' }),
  })
  const line = res.headers.getSetCookie().find(part => part.startsWith('admin_session='))!
  return line.split(';')[0]!
}

const DESCRIPTION =
  '<p>Група аромату - Квіткові</p><p>Початкові ноти - Лимон</p><p>Масла - 40%</p><p><strong>Кому підходить:</strong> всім</p>'

async function makeWorld() {
  const prefix = `ss-${uid()}`
  const [perfume, gel] = await db
    .insert(sections)
    .values([
      { slug: `${prefix}-p`, title: 'Парфуми' },
      { slug: `${prefix}-g`, title: 'Гель' },
    ])
    .returning({ id: sections.id, slug: sections.slug })
  const [site] = await db
    .insert(sites)
    .values({ slug: `${prefix}-site`, title: 'S' })
    .returning({ id: sites.id })
  await seedSiteSettings(site!.id, {
    'description.shortSections': [] as string[],
    'description.composition': 'Вода, гліцерин',
  })
  const [brand] = await db
    .insert(brands)
    .values({ title: `Brand ${prefix}` })
    .returning({ id: brands.id })
  const rows = await db
    .insert(products)
    .values([
      { sku: `${prefix}-1`, sectionId: perfume!.id, title: 'Парфум', brandId: brand!.id, descriptionHtml: DESCRIPTION },
      { sku: `${prefix}-2`, sectionId: gel!.id, title: 'Гель', brandId: brand!.id, descriptionHtml: DESCRIPTION },
      { sku: `${prefix}-3`, sectionId: gel!.id, title: 'Гель без фото', brandId: brand!.id, descriptionHtml: '' },
    ])
    .returning({ id: products.id, sku: products.sku })
  await db.insert(siteProducts).values(rows.map(row => ({ siteId: site!.id, productId: row.id, price: 100 })))
  await db
    .insert(images)
    .values(rows.slice(0, 2).map(row => ({ productId: row.id, path: `${row.sku}.jpg`, width: 10, height: 10 })))
  const catalog = async () => {
    const res = await app.request('/catalog', {
      headers: { 'X-Site': `${prefix}-site`, 'X-Site-Sections': `${prefix}-p` },
    })
    return (await res.json()) as {
      menu?: { section: string; title: string }[]
      products: { sku: string; descriptionHtml: string }[]
    }
  }
  return { prefix, site: site!, perfume: perfume!, gel: gel!, catalog }
}

function item(section: string, enabled: boolean) {
  return { section, enabled, menuTitle: 'Плитка', menuVolume: '250 мл', menuNote: '', pageTitle: 'ЗАГОЛОВОК' }
}

test('SS-1 a site without rows in site_sections keeps the sections of its header and has no menu', async () => {
  const world = await makeWorld()
  const body = await world.catalog()
  expect(body.products.map(product => product.sku)).toEqual([`${world.prefix}-1`])
  expect(body.menu).toBeUndefined()
})

test('SS-2 the admin switches sections of a site, the header no longer matters and the menu follows', async () => {
  const world = await makeWorld()
  const cookie = await login()
  const put = (items: ReturnType<typeof item>[]) =>
    app.request('/admin/sections', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ site: `${world.prefix}-site`, items }),
    })

  expect((await put([item(`${world.prefix}-g`, true), item(`${world.prefix}-p`, false)])).status).toBe(200)
  let body = await world.catalog()
  expect(body.products.map(product => product.sku)).toEqual([`${world.prefix}-2`])
  expect(body.menu?.map(entry => entry.section)).toEqual([`${world.prefix}-g`])

  expect((await put([item(`${world.prefix}-p`, true), item(`${world.prefix}-g`, true)])).status).toBe(200)
  body = await world.catalog()
  expect(body.products.map(product => product.sku).sort()).toEqual([`${world.prefix}-1`, `${world.prefix}-2`])
  expect(body.menu?.map(entry => entry.section)).toEqual([`${world.prefix}-p`, `${world.prefix}-g`])

  // switching off hides the products only on the site, the products themselves stay active for the admin and OpenCart
  expect((await put([item(`${world.prefix}-p`, false), item(`${world.prefix}-g`, false)])).status).toBe(200)
  body = await world.catalog()
  expect(body.products).toEqual([])
  const [still] = await db
    .select({ isActive: products.isActive })
    .from(products)
    .where(eq(products.sku, `${world.prefix}-1`))
  expect(still!.isActive).toBe(true)

  const unknown = await put([item(`${world.prefix}-nope`, true)])
  expect(unknown.status).toBe(422)
  expect(await unknown.json()).toEqual({
    error: 'invalid_sections',
    problem: 'unknown_section',
    section: `${world.prefix}-nope`,
  })
})

test('SS-3 a short description section drops notes and oils and gets the composition', async () => {
  const world = await makeWorld()
  await db.insert(siteSections).values({
    siteId: world.site.id,
    sectionId: world.gel.id,
    enabled: true,
    position: 0,
    menuTitle: 'Гель',
    menuVolume: '250 мл',
    pageTitle: 'ГЕЛІ',
  })
  await db
    .update(siteSettings)
    .set({ value: [`${world.prefix}-g`] })
    .where(and(eq(siteSettings.siteId, world.site.id), eq(siteSettings.key, 'description.shortSections')))
  const body = await world.catalog()
  expect(body.products[0]!.descriptionHtml).toBe(
    '<p>Група аромату - Квіткові</p><p><strong>Склад товару:</strong> Вода, гліцерин</p><p><strong>Кому підходить:</strong> всім</p>'
  )
})

test('SS-4 a new section is created once, prune removes only products without a photo', async () => {
  const world = await makeWorld()
  const cookie = await login()
  const create = (slug: string) =>
    app.request('/admin/sections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ slug, title: 'Гель для душу' }),
    })
  const slug = `n${uid()}`
  expect((await create(slug)).status).toBe(200)
  expect(await (await create(slug)).json()).toEqual({ error: 'invalid_sections', problem: 'slug_taken' })
  expect(await (await create('Bad Slug')).json()).toEqual({ error: 'invalid_sections', problem: 'slug_format' })

  const res = await app.request('/admin/sections/prune', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ section: `${world.prefix}-g` }),
  })
  expect(await res.json()).toEqual({ removed: 1, skus: [`${world.prefix}-3`] })
  const left = await db
    .select({ sku: products.sku })
    .from(products)
    .where(and(eq(products.sectionId, world.gel.id), eq(products.isActive, true)))
  expect(left.map(row => row.sku)).toEqual([`${world.prefix}-2`])
})

test('ST-15 a section with static stock is never hidden and is capped by its own number, not by OpenCart', async () => {
  const { staticStock } = await import('@limans/domain/stock')
  const world = await makeWorld()
  await db
    .update(siteSettings)
    .set({ value: [`${world.prefix}-g`] })
    .where(and(eq(siteSettings.siteId, world.site.id), eq(siteSettings.key, 'description.shortSections')))
  await db
    .insert(siteSettings)
    .values({ key: 'stock.staticSections', siteId: world.site.id, value: [`${world.prefix}-g`] })
  const res = await app.request('/stock', {
    headers: { 'X-Site': `${world.prefix}-site`, 'X-Site-Sections': `${world.prefix}-p,${world.prefix}-g` },
  })
  const body = (await res.json()) as { hidden: string[]; caps: Record<string, number> }
  expect(body.hidden).not.toContain(`${world.prefix}-2`)
  expect(body.caps[`${world.prefix}-2`]).toBe(staticStock(`${world.prefix}-2`))
  expect(body.caps[`${world.prefix}-1`]).toBeUndefined()
})

test('SS-5 a combined section shows the products of its switched off parts, with its own tile and no part tiles', async () => {
  const world = await makeWorld()
  const cookie = await login()
  const combined = `${world.prefix}-all`
  await db.insert(sections).values({ slug: combined, title: 'Усе', parts: [`${world.prefix}-p`, `${world.prefix}-g`] })
  const put = (items: ReturnType<typeof item>[]) =>
    app.request('/admin/sections', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ site: `${world.prefix}-site`, items }),
    })
  const catalog = async () =>
    (await (
      await app.request('/catalog', {
        headers: { 'X-Site': `${world.prefix}-site`, 'X-Site-Sections': `${world.prefix}-p` },
      })
    ).json()) as {
      sections: { slug: string; parts?: string[] }[]
      menu?: { section: string }[]
      products: { sku: string; section: string }[]
    }

  expect(
    (await put([item(`${world.prefix}-p`, false), item(`${world.prefix}-g`, false), item(combined, true)])).status
  ).toBe(200)
  let body = await catalog()
  expect(body.products.map(product => product.sku).sort()).toEqual([`${world.prefix}-1`, `${world.prefix}-2`])
  expect(body.sections).toEqual([{ slug: combined, title: 'Усе', parts: [`${world.prefix}-p`, `${world.prefix}-g`] }])
  expect(body.menu?.map(entry => entry.section)).toEqual([combined])

  // a part switched on by itself gets its own tile again, next to the combined one
  expect(
    (await put([item(`${world.prefix}-p`, true), item(`${world.prefix}-g`, false), item(combined, true)])).status
  ).toBe(200)
  body = await catalog()
  expect(body.sections.map(section => section.slug)).toEqual([`${world.prefix}-p`, combined])
  expect(body.menu?.map(entry => entry.section)).toEqual([`${world.prefix}-p`, combined])

  // switched off, it takes its products with it
  expect(
    (await put([item(`${world.prefix}-p`, false), item(`${world.prefix}-g`, false), item(combined, false)])).status
  ).toBe(200)
  expect((await catalog()).products).toEqual([])

  // the admin shows what it gathers, and no product can be put into it
  const list = (await (await app.request('/admin/sections', { headers: { Cookie: cookie } })).json()) as {
    sections: { slug: string; parts?: string[] }[]
  }
  expect(list.sections.find(section => section.slug === combined)?.parts).toEqual([
    `${world.prefix}-p`,
    `${world.prefix}-g`,
  ])
  expect(list.sections.find(section => section.slug === `${world.prefix}-p`)?.parts).toBeUndefined()
  const productList = (await (await app.request('/admin/products', { headers: { Cookie: cookie } })).json()) as {
    sections: { slug: string }[]
  }
  expect(productList.sections.some(section => section.slug === combined)).toBe(false)
})
