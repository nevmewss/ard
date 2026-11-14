import { createHash, randomInt, randomUUID } from 'node:crypto'
import { access, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { eq, sql } from 'drizzle-orm'
import sharp from 'sharp'
import { afterAll, expect, test } from 'vitest'
import type { AdminPhotoLinkRequest } from '@limans/contracts/admin-photos'
import type { AdminProductRow } from '@limans/contracts/admin-products'
import { createAccount } from '../src/admin/accounts.ts'
import { seedSiteSettings } from './site-settings-seed.ts'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { env } from '../src/env.ts'
import { adminJournal, brands, images, products, sections, siteProducts, sites } from '../src/db/schema.ts'

const PASSWORD = 'secret-pass-1'
const MIB = 1024 * 1024

afterAll(async () => {
  await db.$client.end()
})

function uid() {
  return randomUUID().slice(0, 8)
}

function hex12() {
  return randomUUID().replaceAll('-', '').slice(0, 12)
}

function uniqueIp() {
  return `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`
}

async function signInAs(isOwner: boolean, name = 'Влад') {
  const login = `u${uid()}`
  const created = await createAccount({ login, name, password: PASSWORD, isOwner })
  if (!created.ok) {
    throw new Error(`createAccount failed: ${JSON.stringify(created.problems)}`)
  }
  const res = await app.request('/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client-IP': uniqueIp() },
    body: JSON.stringify({ login, password: PASSWORD }),
  })
  expect(res.status).toBe(200)
  const line = res.headers.getSetCookie().find(part => part.startsWith('admin_session='))
  if (!line) {
    throw new Error('no admin_session cookie in response')
  }
  return { login, name, token: line.split(';')[0]!.slice('admin_session='.length) }
}

function firstId(rows: { id: number }[]) {
  const [row] = rows
  if (!row) {
    throw new Error('insert did not return a row')
  }
  return row.id
}

// Two sites; PU1 on both, PU2 on the first only, PU3 inactive. Every value is unique to the world.
async function makeWorld() {
  const u = uid()
  const sOne = { slug: `s-one-${u}`, id: 0 }
  const sTwo = { slug: `s-two-${u}`, id: 0 }
  sOne.id = firstId(await db.insert(sites).values({ slug: sOne.slug, title: sOne.slug }).returning())
  sTwo.id = firstId(await db.insert(sites).values({ slug: sTwo.slug, title: sTwo.slug }).returning())
  await seedSiteSettings(sOne.id)
  await seedSiteSettings(sTwo.id)
  const sectionId = firstId(
    await db
      .insert(sections)
      .values({ slug: `sec-${u}`, title: 'Розділ' })
      .returning()
  )
  const brandId = firstId(
    await db
      .insert(brands)
      .values({ title: `Brand ${u}` })
      .returning()
  )
  async function product(sku: string, title: string, isActive = true) {
    const id = firstId(
      await db
        .insert(products)
        .values({ sku, sectionId, title, brandId, descriptionHtml: '<p>A</p>', isActive })
        .returning()
    )
    return { id, sku, title, safe: sku.replace(/[^A-Za-z0-9]/g, '') }
  }
  const pu1 = await product(`PU1x${u}`, 'Парфуми PU1')
  const pu2 = await product(`PU2x${u}`, 'Парфуми PU2')
  const pu3 = await product(`PU3x${u}`, 'Парфуми PU3', false)
  await db.insert(siteProducts).values({ siteId: sOne.id, productId: pu1.id, price: 100 })
  await db.insert(siteProducts).values({ siteId: sTwo.id, productId: pu1.id, price: 100 })
  await db.insert(siteProducts).values({ siteId: sOne.id, productId: pu2.id, price: 100 })
  return { u, sOne, sTwo, pu1, pu2, pu3, sectionId, brandId, missingSku: `X${u}нет`, missingSite: `s-нет-${u}` }
}

type World = Awaited<ReturnType<typeof makeWorld>>
type Product = World['pu1']

function pathFor(p: Product, site: string | null, hash = hex12()) {
  return `${site === null ? '' : `${site}/`}${p.safe}-${p.id}-${hash}.webp`
}

async function makeImage(format: 'jpeg' | 'png' | 'webp', width: number, height: number) {
  const canvas = sharp({ create: { width, height, channels: 3, background: '#336699' } })
  return format === 'jpeg'
    ? canvas.jpeg().toBuffer()
    : format === 'png'
      ? canvas.png().toBuffer()
      : canvas.webp().toBuffer()
}

function sha12(bytes: Uint8Array) {
  return createHash('sha256').update(bytes).digest('hex').slice(0, 12)
}

async function exists(folder: string, path: string) {
  try {
    await access(join(env.IMAGES_DIR, folder, path))
    return true
  } catch {
    return false
  }
}

async function metaOf(folder: string, path: string) {
  const meta = await sharp(join(env.IMAGES_DIR, folder, path)).metadata()
  return { format: meta.format, width: meta.width, height: meta.height }
}

async function putFiles(path: string, width = 100, height = 50) {
  const bytes = await makeImage('webp', width, height)
  for (const folder of ['original', '360']) {
    const file = join(env.IMAGES_DIR, folder, path)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, bytes)
  }
}

// Files written to disk under the given safe SKU prefixes, in the root and in the site folders of the world.
async function leftovers(w: World, prefixes: string[]) {
  const found: string[] = []
  for (const folder of ['original', '360']) {
    for (const sub of ['', w.sOne.slug, w.sTwo.slug, w.missingSite]) {
      const dir = join(env.IMAGES_DIR, folder, sub)
      const names = await readdir(dir).catch(() => [] as string[])
      for (const name of names) {
        if (prefixes.some(prefix => name.startsWith(prefix))) {
          found.push(join(folder, sub, name))
        }
      }
    }
  }
  return found
}

function allPrefixes(w: World) {
  return [w.pu1.safe, w.pu2.safe, w.pu3.safe, `X${w.u}`]
}

type UploadInput = {
  file?: File | string | null
  sku?: string | null
  site?: string | null
}

function uploadBody(input: UploadInput) {
  const form = new FormData()
  if (input.file !== null && input.file !== undefined) {
    form.set('file', input.file)
  }
  if (input.sku !== null && input.sku !== undefined) {
    form.set('sku', input.sku)
  }
  if (input.site !== null && input.site !== undefined) {
    form.set('site', input.site)
  }
  return form
}

function upload(token: string | undefined, input: UploadInput) {
  const headers: Record<string, string> = {}
  if (token !== undefined) {
    headers.Cookie = `admin_session=${token}`
  }
  return app.request('/admin/photos', { method: 'POST', headers, body: uploadBody(input) })
}

function jsonCall(method: string, token: string | undefined, body: unknown) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token !== undefined) {
    headers.Cookie = `admin_session=${token}`
  }
  return app.request('/admin/photos', { method, headers, body: JSON.stringify(body) })
}

function link(token: string | undefined, body: unknown) {
  return jsonCall('PATCH', token, body)
}

async function jpegFile(width = 40, height = 30, name = 'photo.jpg', type = 'image/jpeg') {
  return new File([await makeImage('jpeg', width, height)], name, { type })
}

async function uploaded(token: string, sku: string, site: string | null, file?: File) {
  const res = await upload(token, { file: file ?? (await jpegFile()), sku, site })
  expect(res.status).toBe(200)
  return ((await res.json()) as { path: string }).path
}

async function journalOf(sku: string) {
  return db
    .select()
    .from(adminJournal)
    .where(sql`${adminJournal.products} @> ${JSON.stringify([{ sku }])}::jsonb`)
}

async function imageRows(productId: number) {
  return db.select().from(images).where(eq(images.productId, productId))
}

async function addImage(p: Product, siteId: number | null, path: string, width = 10, height = 10) {
  await db.insert(images).values({ productId: p.id, siteId, path, width, height })
}

// PU-1

test.each([
  { who: 'a manager', isOwner: false },
  { who: 'an owner', isOwner: true },
])('PU-1 $who with a live session uploads and links', async ({ isOwner }) => {
  const w = await makeWorld()
  const actor = await signInAs(isOwner)

  const uploadRes = await upload(actor.token, { file: await jpegFile(), sku: w.pu1.sku })
  const path = ((await uploadRes.json()) as { path: string }).path
  const linkRes = await link(actor.token, { site: null, links: [{ sku: w.pu1.sku, path: null }], undo: false })

  expect(uploadRes.status).toBe(200)
  expect(path).toMatch(/\.webp$/)
  expect(linkRes.status).toBe(200)
})

test('PU-1 without a session both routes are 401 unauthorized', async () => {
  const w = await makeWorld()

  const uploadRes = await upload(undefined, { file: await jpegFile(), sku: w.pu1.sku })
  const linkRes = await link(undefined, { site: null, links: [{ sku: w.pu1.sku, path: null }], undo: false })

  for (const res of [uploadRes, linkRes]) {
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'unauthorized' })
  }
  expect(await leftovers(w, allPrefixes(w))).toEqual([])
})

// PU-2

test.each([
  { name: 'no file', input: (w: World) => ({ sku: w.pu1.sku }) },
  { name: 'file as a plain string', input: (w: World) => ({ file: 'not a file', sku: w.pu1.sku }) },
  { name: 'no sku', input: async () => ({ file: await jpegFile() }) },
  { name: 'empty sku', input: async () => ({ file: await jpegFile(), sku: '' }) },
  { name: 'empty site', input: async (w: World) => ({ file: await jpegFile(), sku: w.pu1.sku, site: '' }) },
])('PU-2 $name is 400 invalid_request and writes nothing', async ({ input }) => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const body = await input(w)

  const res = await upload(actor.token, body)

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
  expect(await leftovers(w, allPrefixes(w))).toEqual([])
})

test('PU-2 a JSON body instead of multipart is 400 invalid_request', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await jsonCall('POST', actor.token, { sku: w.pu1.sku })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
})

test.each([
  { name: 'an unknown SKU', input: (w: World) => ({ sku: w.missingSku }) },
  { name: 'an inactive product', input: (w: World) => ({ sku: w.pu3.sku }) },
  { name: 'an unknown site slug', input: (w: World) => ({ sku: w.pu1.sku, site: w.missingSite }) },
  { name: 'a site the product has no row on', input: (w: World) => ({ sku: w.pu2.sku, site: w.sTwo.slug }) },
])('PU-2 $name is 404 not_found and writes nothing', async ({ input }) => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await upload(actor.token, { file: await jpegFile(), ...input(w) })

  expect(res.status).toBe(404)
  expect(await res.json()).toEqual({ error: 'not_found' })
  expect(await leftovers(w, allPrefixes(w))).toEqual([])
})

test('PU-2 an unknown product with a text file is 404 not_found, the product is checked before the content', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await upload(actor.token, {
    file: new File(['just text'], 'x.jpg', { type: 'image/jpeg' }),
    sku: w.missingSku,
  })

  expect(res.status).toBe(404)
  expect(await res.json()).toEqual({ error: 'not_found' })
})

// PU-3

test('PU-3 a file of 20 MiB plus one byte is 413 too_large even though it is not an image, nothing is written', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await upload(actor.token, {
    file: new File([new Uint8Array(20 * MIB + 1)], 'big.jpg', { type: 'image/jpeg' }),
    sku: w.pu1.sku,
  })

  expect(res.status).toBe(413)
  expect(await res.json()).toEqual({ error: 'too_large' })
  expect(await leftovers(w, allPrefixes(w))).toEqual([])
})

test('PU-3 a request body many times over the limit is 413 too_large', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await upload(actor.token, {
    file: new File([new Uint8Array(64 * MIB)], 'huge.jpg', { type: 'image/jpeg' }),
    sku: w.pu1.sku,
  })

  expect(res.status).toBe(413)
  expect(await res.json()).toEqual({ error: 'too_large' })
})

test('PU-3 exactly 20 MiB passes the size check and is rejected as not an image', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await upload(actor.token, {
    file: new File([new Uint8Array(20 * MIB)], 'edge.jpg', { type: 'image/jpeg' }),
    sku: w.pu1.sku,
  })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_image' })
})

// PU-4

test('PU-4 a png named x.jpg with Content-Type text/plain is accepted', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const file = new File([await makeImage('png', 30, 20)], 'x.jpg', { type: 'text/plain' })

  const res = await upload(actor.token, { file, sku: w.pu1.sku })

  expect(res.status).toBe(200)
})

test.each([
  {
    name: 'text named x.jpg with Content-Type image/jpeg',
    bytes: async () => Buffer.from('plain text, not a picture'),
  },
  { name: 'an empty file', bytes: async () => Buffer.alloc(0) },
  {
    name: 'a broken jpeg',
    bytes: async () => (await makeImage('jpeg', 40, 30)).subarray(0, 60),
  },
  {
    name: 'a gif',
    bytes: async () => Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'),
  },
  {
    name: 'an svg',
    bytes: async () =>
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>'
      ),
  },
  {
    name: 'a tiff',
    bytes: async () =>
      sharp({ create: { width: 10, height: 10, channels: 3, background: '#000000' } })
        .tiff()
        .toBuffer(),
  },
])('PU-4 $name is 400 invalid_image and writes nothing', async ({ bytes }) => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const file = new File([await bytes()], 'x.jpg', { type: 'image/jpeg' })

  const res = await upload(actor.token, { file, sku: w.pu1.sku })

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_image' })
  expect(await leftovers(w, allPrefixes(w))).toEqual([])
})

// PU-5

test.each([
  {
    name: 'a wide jpeg is fitted into 1600 and the small one is 360 wide',
    format: 'jpeg',
    size: [3000, 2000],
    original: [1600, 1067],
    small: [360, 240],
  },
  {
    name: 'a tall jpeg is fitted into 1600 high and the small one is 360 wide',
    format: 'jpeg',
    size: [2000, 3000],
    original: [1067, 1600],
    small: [360, 540],
  },
  {
    name: 'a png of 1254 is not enlarged',
    format: 'png',
    size: [1254, 1254],
    original: [1254, 1254],
    small: [360, 360],
  },
  {
    name: 'a small webp keeps its size and the small copy is enlarged to 360 wide',
    format: 'webp',
    size: [200, 300],
    original: [200, 300],
    small: [360, 540],
  },
] as const)('PU-5 $name', async ({ format, size, original, small }) => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const file = new File([await makeImage(format, size[0], size[1])], `p.${format}`, { type: `image/${format}` })

  const res = await upload(actor.token, { file, sku: w.pu1.sku })

  expect(res.status).toBe(200)
  const { path } = (await res.json()) as { path: string }
  expect(await metaOf('original', path)).toEqual({ format: 'webp', width: original[0], height: original[1] })
  expect(await metaOf('360', path)).toEqual({ format: 'webp', width: small[0], height: small[1] })
})

test('PU-5 the EXIF orientation is applied to the original', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const bytes = await sharp({ create: { width: 100, height: 50, channels: 3, background: '#336699' } })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer()

  const res = await upload(actor.token, { file: new File([bytes], 'r.jpg', { type: 'image/jpeg' }), sku: w.pu1.sku })

  expect(res.status).toBe(200)
  const { path } = (await res.json()) as { path: string }
  expect(await metaOf('original', path)).toMatchObject({ width: 50, height: 100 })
  expect(await metaOf('360', path)).toMatchObject({ width: 360, height: 720 })
})

test('PU-5 a site upload lands in the site folder of both original and 360', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const path = await uploaded(actor.token, w.pu1.sku, w.sOne.slug)

  expect(path.startsWith(`${w.sOne.slug}/`)).toBe(true)
  expect(await metaOf('original', path)).toMatchObject({ format: 'webp' })
  expect(await metaOf('360', path)).toMatchObject({ format: 'webp' })
})

// PU-6

test('PU-6 the common path is safe SKU part, product number and the first 12 hex of the SHA-256 of the sent bytes', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const bytes = await makeImage('jpeg', 40, 30)

  const res = await upload(actor.token, {
    file: new File([bytes], 'a.jpg', { type: 'image/jpeg' }),
    sku: w.pu1.sku,
  })

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ path: `${w.pu1.safe}-${w.pu1.id}-${sha12(bytes)}.webp` })
})

test('PU-6 a site upload puts the site slug folder in front of the same name', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const bytes = await makeImage('jpeg', 40, 30)

  const res = await upload(actor.token, {
    file: new File([bytes], 'a.jpg', { type: 'image/jpeg' }),
    sku: w.pu1.sku,
    site: w.sOne.slug,
  })

  expect(await res.json()).toEqual({ path: `${w.sOne.slug}/${w.pu1.safe}-${w.pu1.id}-${sha12(bytes)}.webp` })
  expect(await exists('original', `${w.sOne.slug}/${w.pu1.safe}-${w.pu1.id}-${sha12(bytes)}.webp`)).toBe(true)
})

test('PU-6 a SKU with dots and slashes gives a path without them and no folder is made', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const sku = `PU.a/b${w.u}`
  const id = firstId(
    await db
      .insert(products)
      .values({
        sku,
        sectionId: w.sectionId,
        title: 'Парфуми',
        brandId: w.brandId,
        descriptionHtml: '<p>A</p>',
      })
      .returning()
  )
  const bytes = await makeImage('jpeg', 40, 30)

  const res = await upload(actor.token, { file: new File([bytes], 'a.jpg', { type: 'image/jpeg' }), sku })

  expect(res.status).toBe(200)
  const { path } = (await res.json()) as { path: string }
  expect(path).toBe(`PUab${w.u}-${id}-${sha12(bytes)}.webp`)
  expect(await exists('original', path)).toBe(true)
  expect(await exists('original', 'PU.a')).toBe(false)
})

test('PU-6 the same file for two products gives different paths', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const bytes = await makeImage('jpeg', 40, 30)
  const send = (sku: string) => upload(actor.token, { file: new File([bytes], 'a.jpg', { type: 'image/jpeg' }), sku })

  const one = (await (await send(w.pu1.sku)).json()) as { path: string }
  const two = (await (await send(w.pu2.sku)).json()) as { path: string }

  expect(one.path).toBe(`${w.pu1.safe}-${w.pu1.id}-${sha12(bytes)}.webp`)
  expect(two.path).toBe(`${w.pu2.safe}-${w.pu2.id}-${sha12(bytes)}.webp`)
})

// PU-7

test('PU-7 files already lying at the path are neither rewritten nor touched', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const bytes = await makeImage('jpeg', 40, 30)
  const path = `${w.pu1.safe}-${w.pu1.id}-${sha12(bytes)}.webp`
  const marker = { original: Buffer.from('original marker'), small: Buffer.from('small marker') }
  for (const [folder, content] of [
    ['original', marker.original],
    ['360', marker.small],
  ] as const) {
    await mkdir(join(env.IMAGES_DIR, folder), { recursive: true })
    await writeFile(join(env.IMAGES_DIR, folder, path), content)
  }

  const res = await upload(actor.token, { file: new File([bytes], 'a.jpg', { type: 'image/jpeg' }), sku: w.pu1.sku })

  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ path })
  expect(await readFile(join(env.IMAGES_DIR, 'original', path))).toEqual(marker.original)
  expect(await readFile(join(env.IMAGES_DIR, '360', path))).toEqual(marker.small)
})

test('PU-7 each file is written on its own, a missing 360 is created next to an untouched original', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const bytes = await makeImage('jpeg', 40, 30)
  const path = `${w.pu1.safe}-${w.pu1.id}-${sha12(bytes)}.webp`
  const marker = await makeImage('webp', 33, 33)
  await mkdir(join(env.IMAGES_DIR, 'original'), { recursive: true })
  await writeFile(join(env.IMAGES_DIR, 'original', path), marker)

  const res = await upload(actor.token, { file: new File([bytes], 'a.jpg', { type: 'image/jpeg' }), sku: w.pu1.sku })

  expect(res.status).toBe(200)
  expect(await readFile(join(env.IMAGES_DIR, 'original', path))).toEqual(marker)
  expect(await metaOf('360', path)).toMatchObject({ format: 'webp', width: 360 })
})

test('PU-7 another file of the same product gets another path and the first files stay', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const first = await uploaded(actor.token, w.pu1.sku, null, await jpegFile(40, 30))
  const before = await readFile(join(env.IMAGES_DIR, 'original', first))

  const second = await uploaded(actor.token, w.pu1.sku, null, await jpegFile(50, 60))

  expect(second).not.toBe(first)
  expect(await readFile(join(env.IMAGES_DIR, 'original', first))).toEqual(before)
  expect(await exists('360', first)).toBe(true)
})

// PU-8

test('PU-8 a successful upload leaves images and the journal untouched', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const path = `${w.pu1.safe}-${w.pu1.id}.jpg`
  await addImage(w.pu1, null, path)

  await uploaded(actor.token, w.pu1.sku, null)
  await uploaded(actor.token, w.pu1.sku, w.sOne.slug)

  expect(await imageRows(w.pu1.id)).toMatchObject([{ siteId: null, path, width: 10, height: 10 }])
  expect(await journalOf(w.pu1.sku)).toEqual([])
})

// Batch

type LinkResponse = { products: AdminProductRow[]; previous: { sku: string; path: string | null }[] }

function batch(
  site: string | null,
  links: { sku: string; path: string | null }[],
  undo = false
): AdminPhotoLinkRequest {
  return { site, links, undo }
}

async function catalogImage(slug: string, sections: string, sku: string) {
  const res = await app.request('/catalog', { headers: { 'X-Site': slug, 'X-Site-Sections': sections } })
  const body = (await res.json()) as { products: { sku: string; image: { small: string } }[] }
  return body.products.find(p => p.sku === sku)?.image ?? null
}

async function addProduct(w: World, label: string) {
  const sku = `${label}x${w.u}`
  const id = firstId(
    await db
      .insert(products)
      .values({
        sku,
        sectionId: w.sectionId,
        title: `Парфуми ${label}`,
        brandId: w.brandId,
        descriptionHtml: '<p>A</p>',
      })
      .returning()
  )
  return { id, sku, title: `Парфуми ${label}`, safe: sku }
}

// PU-10

test.each([
  { name: 'links is empty', body: () => batch(null, []) },
  {
    name: 'links has 501 entries',
    body: () =>
      batch(
        null,
        Array.from({ length: 501 }, (_, i) => ({ sku: `S${i}`, path: null }))
      ),
  },
  {
    name: 'one SKU appears twice',
    body: (w: World) =>
      batch(null, [
        { sku: w.pu1.sku, path: null },
        { sku: w.pu1.sku, path: null },
      ]),
  },
  {
    name: 'undo is missing',
    body: (w: World) => ({ site: null, links: [{ sku: w.pu1.sku, path: null }] }),
  },
  {
    name: 'undo is not a boolean',
    body: (w: World) => ({ site: null, links: [{ sku: w.pu1.sku, path: null }], undo: 'yes' }),
  },
  {
    name: 'site is a number',
    body: (w: World) => ({ site: 5, links: [{ sku: w.pu1.sku, path: null }], undo: false }),
  },
  {
    name: 'a link has no path field',
    body: (w: World) => ({ site: null, links: [{ sku: w.pu1.sku }], undo: false }),
  },
])('PU-10 $name is 400 invalid_request', async ({ body }) => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await link(actor.token, body(w))

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_request' })
})

test('PU-10 exactly 500 links are not rejected for their count', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await link(
    actor.token,
    batch(
      null,
      Array.from({ length: 500 }, (_, i) => ({ sku: `S${i}x${w.u}`, path: null }))
    )
  )

  expect(await res.json()).toEqual({ error: 'invalid_photos', sku: `S0x${w.u}` })
})

// PU-11

test('PU-11 the first bad link is named, the good one before it is not saved and nothing is journaled', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const c1 = `${w.pu1.safe}-${w.pu1.id}.jpg`
  const n1 = pathFor(w.pu1, null)
  await addImage(w.pu1, null, c1)
  await putFiles(n1)

  const res = await link(
    actor.token,
    batch(null, [
      { sku: w.pu1.sku, path: n1 },
      { sku: w.pu2.sku, path: pathFor(w.pu2, null) },
    ])
  )

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_photos', sku: w.pu2.sku })
  expect(await imageRows(w.pu1.id)).toMatchObject([{ siteId: null, path: c1 }])
  expect(await journalOf(w.pu1.sku)).toEqual([])
  expect(await journalOf(w.pu2.sku)).toEqual([])
})

test('PU-11 with two bad links the earlier one is reported', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await link(
    actor.token,
    batch(null, [
      { sku: w.pu2.sku, path: pathFor(w.pu2, null) },
      { sku: w.pu1.sku, path: pathFor(w.pu1, null) },
    ])
  )

  expect(await res.json()).toEqual({ error: 'invalid_photos', sku: w.pu2.sku })
})

test.each([
  {
    name: 'a site path on the common side',
    prepare: async (w: World) => {
      const path = pathFor(w.pu1, w.sOne.slug)
      await putFiles(path)
      return { site: null, sku: w.pu1.sku, path }
    },
  },
  {
    name: 'a path built for the other product with files on disk',
    prepare: async (w: World) => {
      const path = pathFor(w.pu2, null)
      await putFiles(path)
      return { site: null, sku: w.pu1.sku, path }
    },
  },
  {
    name: 'a path that climbs out of the folder',
    prepare: async (w: World) => ({ site: null, sku: w.pu1.sku, path: `../x-${w.pu1.id}.webp` }),
  },
  {
    name: 'a path with the original file but no 360 copy',
    prepare: async (w: World) => {
      const path = pathFor(w.pu1, null)
      await mkdir(join(env.IMAGES_DIR, 'original'), { recursive: true })
      await writeFile(join(env.IMAGES_DIR, 'original', path), await makeImage('webp', 10, 10))
      return { site: null, sku: w.pu1.sku, path }
    },
  },
  {
    name: 'a path with the 360 copy but no original file',
    prepare: async (w: World) => {
      const path = pathFor(w.pu1, null)
      await mkdir(join(env.IMAGES_DIR, '360'), { recursive: true })
      await writeFile(join(env.IMAGES_DIR, '360', path), await makeImage('webp', 10, 10))
      return { site: null, sku: w.pu1.sku, path }
    },
  },
  {
    name: 'a product without a row on the site',
    prepare: async (w: World) => {
      const path = pathFor(w.pu2, w.sTwo.slug)
      await putFiles(path)
      return { site: w.sTwo.slug, sku: w.pu2.sku, path }
    },
  },
  {
    name: 'a site slug that does not exist',
    prepare: async (w: World) => ({ site: w.missingSite, sku: w.pu1.sku, path: null }),
  },
  {
    name: 'an inactive product',
    prepare: async (w: World) => ({ site: null, sku: w.pu3.sku, path: null }),
  },
  {
    name: 'an unknown SKU',
    prepare: async (w: World) => ({ site: null, sku: w.missingSku, path: null }),
  },
])('PU-11 $name is 400 invalid_photos with the SKU', async ({ prepare }) => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const { site, sku, path } = await prepare(w)

  const res = await link(actor.token, batch(site, [{ sku, path }]))

  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'invalid_photos', sku })
})

test('PU-11 the stored path is accepted without checks, even outside the path scheme and without files, and changes nothing', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  await addImage(w.pu1, null, `legacy-${w.u}.jpg`, 5, 6)

  const res = await link(actor.token, batch(null, [{ sku: w.pu1.sku, path: `legacy-${w.u}.jpg` }]))

  expect(res.status).toBe(200)
  expect(await imageRows(w.pu1.id)).toMatchObject([{ siteId: null, path: `legacy-${w.u}.jpg`, width: 5, height: 6 }])
  expect(await journalOf(w.pu1.sku)).toEqual([])
})

// PU-12

test('PU-12 a common link replaces the common row, takes the size from the original file and leaves site rows alone', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const n1 = pathFor(w.pu1, null)
  const own = `${w.sOne.slug}/${w.pu1.safe}-${w.pu1.id}.webp`
  await addImage(w.pu1, null, `${w.pu1.safe}-${w.pu1.id}.jpg`)
  await addImage(w.pu1, w.sOne.id, own, 3, 4)
  await putFiles(n1, 80, 60)
  await writeFile(join(env.IMAGES_DIR, '360', n1), await makeImage('webp', 360, 270))

  const res = await link(actor.token, batch(null, [{ sku: w.pu1.sku, path: n1 }]))

  expect(res.status).toBe(200)
  const rows = await imageRows(w.pu1.id)
  expect(rows).toHaveLength(2)
  expect(rows.find(r => r.siteId === null)).toMatchObject({ path: n1, width: 80, height: 60 })
  expect(rows.find(r => r.siteId === w.sOne.id)).toMatchObject({ path: own, width: 3, height: 4 })
})

test('PU-12 a site link creates the site row, the common row stays and the catalog gives each site its photo', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const c1 = `${w.pu1.safe}-${w.pu1.id}.jpg`
  const s1 = pathFor(w.pu1, w.sOne.slug)
  await addImage(w.pu1, null, c1, 7, 9)
  await putFiles(s1, 90, 70)

  const res = await link(actor.token, batch(w.sOne.slug, [{ sku: w.pu1.sku, path: s1 }]))

  expect(res.status).toBe(200)
  const rows = await imageRows(w.pu1.id)
  expect(rows).toHaveLength(2)
  expect(rows.find(r => r.siteId === w.sOne.id)).toMatchObject({ path: s1, width: 90, height: 70 })
  expect(rows.find(r => r.siteId === null)).toMatchObject({ path: c1, width: 7, height: 9 })
  expect(await catalogImage(w.sOne.slug, `sec-${w.u}`, w.pu1.sku)).toMatchObject({ small: `/images/360/${s1}` })
  expect(await catalogImage(w.sTwo.slug, `sec-${w.u}`, w.pu1.sku)).toMatchObject({ small: `/images/360/${c1}` })
})

test('PU-12 a null link removes the own row of the site and the catalog falls back to the common photo', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const c1 = `${w.pu1.safe}-${w.pu1.id}.jpg`
  await addImage(w.pu1, null, c1)
  await addImage(w.pu1, w.sOne.id, `${w.sOne.slug}/${w.pu1.safe}-${w.pu1.id}.webp`)

  const res = await link(actor.token, batch(w.sOne.slug, [{ sku: w.pu1.sku, path: null }]))

  expect(res.status).toBe(200)
  expect(await imageRows(w.pu1.id)).toMatchObject([{ siteId: null, path: c1 }])
  expect(await catalogImage(w.sOne.slug, `sec-${w.u}`, w.pu1.sku)).toMatchObject({ small: `/images/360/${c1}` })
})

test('PU-12 a null link on a side without a row is 200 and changes nothing', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)

  const res = await link(actor.token, batch(null, [{ sku: w.pu1.sku, path: null }]))

  expect(res.status).toBe(200)
  expect(await imageRows(w.pu1.id)).toEqual([])
})

// PU-13

test('PU-13 products are fresh rows in the order of links and previous holds the paths before the batch', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const c1 = `${w.pu1.safe}-${w.pu1.id}.jpg`
  const c2 = `${w.pu2.safe}-${w.pu2.id}.jpg`
  const n1 = pathFor(w.pu1, null)
  await addImage(w.pu1, null, c1)
  await addImage(w.pu2, null, c2)
  await putFiles(n1)

  const res = await link(
    actor.token,
    batch(null, [
      { sku: w.pu2.sku, path: null },
      { sku: w.pu1.sku, path: n1 },
    ])
  )

  expect(res.status).toBe(200)
  const body = (await res.json()) as LinkResponse
  expect(body.products.map(p => p.sku)).toEqual([w.pu2.sku, w.pu1.sku])
  expect(body.products.map(p => p.image)).toEqual([null, `/images/360/${n1}`])
  expect(body.previous).toEqual([
    { sku: w.pu2.sku, path: c2 },
    { sku: w.pu1.sku, path: c1 },
  ])
})

test('PU-13 on a site side previous is the own path of the site, null when only the common photo exists', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const s1 = pathFor(w.pu1, w.sOne.slug)
  await addImage(w.pu1, null, `${w.pu1.safe}-${w.pu1.id}.jpg`)
  await putFiles(s1)

  const res = await link(actor.token, batch(w.sOne.slug, [{ sku: w.pu1.sku, path: s1 }]))

  const body = (await res.json()) as LinkResponse
  expect(body.previous).toEqual([{ sku: w.pu1.sku, path: null }])
  expect(body.products[0]!.image).toBe(`/images/360/${w.pu1.safe}-${w.pu1.id}.jpg`)
})

// PU-14

test('PU-14 one journal entry per batch with the SKUs in the action and one photo row per product', async () => {
  const w = await makeWorld()
  const manager = await signInAs(false, 'Марія')
  const n1 = pathFor(w.pu1, null)
  const n2 = pathFor(w.pu2, null)
  await putFiles(n1)
  await putFiles(n2)

  const res = await link(
    manager.token,
    batch(null, [
      { sku: w.pu2.sku, path: n2 },
      { sku: w.pu1.sku, path: n1 },
    ])
  )

  expect(res.status).toBe(200)
  const entries = await journalOf(w.pu1.sku)
  expect(entries).toHaveLength(1)
  expect(entries[0]).toMatchObject({
    action: `Заменил фото пачкой, товары ${w.pu2.sku}, ${w.pu1.sku}`,
    scope: 'common',
    siteId: null,
    login: manager.login,
    name: 'Марія',
    products: [
      { sku: w.pu2.sku, title: w.pu2.title, changes: [{ field: 'фото', before: '-', after: n2 }] },
      { sku: w.pu1.sku, title: w.pu1.title, changes: [{ field: 'фото', before: '-', after: n1 }] },
    ],
  })
  expect(await journalOf(w.pu2.sku)).toHaveLength(1)
})

test('PU-14 an undo batch on a site is a site entry with the word Вернул', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const s1 = pathFor(w.pu1, w.sOne.slug)
  await putFiles(s1)

  const res = await link(actor.token, batch(w.sOne.slug, [{ sku: w.pu1.sku, path: s1 }], true))

  expect(res.status).toBe(200)
  const entries = await journalOf(w.pu1.sku)
  expect(entries).toHaveLength(1)
  expect(entries[0]).toMatchObject({
    action: `Вернул фото пачкой, товар ${w.pu1.sku}`,
    scope: 'site',
    siteId: w.sOne.id,
  })
})

test('PU-14 a link that changed nothing is left out of the entry', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const n1 = pathFor(w.pu1, null)
  await addImage(w.pu2, null, `${w.pu2.safe}-${w.pu2.id}.jpg`)
  await putFiles(n1)

  const res = await link(
    actor.token,
    batch(null, [
      { sku: w.pu1.sku, path: n1 },
      { sku: w.pu2.sku, path: `${w.pu2.safe}-${w.pu2.id}.jpg` },
    ])
  )

  expect(res.status).toBe(200)
  const entries = await journalOf(w.pu1.sku)
  expect(entries).toHaveLength(1)
  expect(entries[0]).toMatchObject({
    action: `Заменил фото пачкой, товар ${w.pu1.sku}`,
    products: [{ sku: w.pu1.sku, title: w.pu1.title, changes: [{ field: 'фото', before: '-', after: n1 }] }],
  })
  expect(await journalOf(w.pu2.sku)).toEqual([])
})

test('PU-14 a common replacement writes the old common path as before', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const c1 = `${w.pu1.safe}-${w.pu1.id}.jpg`
  const n1 = pathFor(w.pu1, null)
  await addImage(w.pu1, null, c1)
  await putFiles(n1)

  await link(actor.token, batch(null, [{ sku: w.pu1.sku, path: n1 }]))

  const entries = await journalOf(w.pu1.sku)
  expect(entries).toHaveLength(1)
  expect(entries[0]!.products).toEqual([
    { sku: w.pu1.sku, title: w.pu1.title, changes: [{ field: 'фото', before: c1, after: n1 }] },
  ])
})

test('PU-14 removing the common photo writes a dash as after', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const c1 = `${w.pu1.safe}-${w.pu1.id}.jpg`
  await addImage(w.pu1, null, c1)

  await link(actor.token, batch(null, [{ sku: w.pu1.sku, path: null }]))

  const entries = await journalOf(w.pu1.sku)
  expect(entries).toHaveLength(1)
  expect(entries[0]!.products).toEqual([
    { sku: w.pu1.sku, title: w.pu1.title, changes: [{ field: 'фото', before: c1, after: '-' }] },
  ])
})

test('PU-14 a site photo set over the common one writes the common path as inherited before', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const c1 = `${w.pu1.safe}-${w.pu1.id}.jpg`
  const s1 = pathFor(w.pu1, w.sOne.slug)
  await addImage(w.pu1, null, c1)
  await putFiles(s1)

  await link(actor.token, batch(w.sOne.slug, [{ sku: w.pu1.sku, path: s1 }]))

  const entries = await journalOf(w.pu1.sku)
  expect(entries).toHaveLength(1)
  expect(entries[0]!.products).toEqual([
    { sku: w.pu1.sku, title: w.pu1.title, changes: [{ field: 'фото', before: `как в общем (${c1})`, after: s1 }] },
  ])
})

test('PU-14 a site photo set where there is no common photo writes a dash inside the inherited before', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const s1 = pathFor(w.pu1, w.sOne.slug)
  await putFiles(s1)

  await link(actor.token, batch(w.sOne.slug, [{ sku: w.pu1.sku, path: s1 }]))

  const entries = await journalOf(w.pu1.sku)
  expect(entries).toHaveLength(1)
  expect(entries[0]!.products).toEqual([
    { sku: w.pu1.sku, title: w.pu1.title, changes: [{ field: 'фото', before: 'как в общем (-)', after: s1 }] },
  ])
})

test('PU-14 dropping the own site photo writes the common path as inherited after', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const c1 = `${w.pu1.safe}-${w.pu1.id}.jpg`
  const s1 = pathFor(w.pu1, w.sOne.slug)
  await addImage(w.pu1, null, c1)
  await addImage(w.pu1, w.sOne.id, s1)

  await link(actor.token, batch(w.sOne.slug, [{ sku: w.pu1.sku, path: null }]))

  const entries = await journalOf(w.pu1.sku)
  expect(entries).toHaveLength(1)
  expect(entries[0]!.products).toEqual([
    { sku: w.pu1.sku, title: w.pu1.title, changes: [{ field: 'фото', before: s1, after: `как в общем (${c1})` }] },
  ])
})

test('PU-14 when every link equals the stored path there is no entry', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  await addImage(w.pu1, null, `${w.pu1.safe}-${w.pu1.id}.jpg`)

  const res = await link(
    actor.token,
    batch(null, [
      { sku: w.pu1.sku, path: `${w.pu1.safe}-${w.pu1.id}.jpg` },
      { sku: w.pu2.sku, path: null },
    ])
  )

  expect(res.status).toBe(200)
  expect(await journalOf(w.pu1.sku)).toEqual([])
  expect(await journalOf(w.pu2.sku)).toEqual([])
})

test('PU-14 four changed products are named by their count', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const four = [w.pu1, w.pu2, await addProduct(w, 'PU4'), await addProduct(w, 'PU5')]
  const links = []
  for (const p of four) {
    const path = pathFor(p, null)
    await putFiles(path)
    links.push({ sku: p.sku, path })
  }

  const res = await link(actor.token, batch(null, links))

  expect(res.status).toBe(200)
  const entries = await journalOf(w.pu1.sku)
  expect(entries).toHaveLength(1)
  expect(entries[0]!.action).toBe('Заменил фото пачкой, 4 товара')
  expect(entries[0]!.products.map(p => p.sku)).toEqual(four.map(p => p.sku))
})

// PU-15

test('PU-15 undo returns a row to an old import path and writes a second entry', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const old = `${w.pu1.safe}-${w.pu1.id}.jpg`
  const n1 = pathFor(w.pu1, null)
  await addImage(w.pu1, null, old)
  await putFiles(old)
  await putFiles(n1)
  const first = await link(actor.token, batch(null, [{ sku: w.pu1.sku, path: n1 }]))
  const { previous } = (await first.json()) as LinkResponse

  const res = await link(actor.token, batch(null, previous, true))

  expect(res.status).toBe(200)
  expect(await imageRows(w.pu1.id)).toMatchObject([{ siteId: null, path: old }])
  const entries = (await journalOf(w.pu1.sku)).sort((a, b) => a.id - b.id)
  expect(entries.map(e => e.action)).toEqual([
    `Заменил фото пачкой, товар ${w.pu1.sku}`,
    `Вернул фото пачкой, товар ${w.pu1.sku}`,
  ])
})

test.each([
  { name: 'common <SKU>.jpg', site: null as 'one' | null, old: (w: World) => `${w.pu1.safe}.jpg` },
  {
    name: 'site <slug>/<SKU>.webp',
    site: 'one' as 'one' | null,
    old: (w: World) => `${w.sOne.slug}/${w.pu1.safe}.webp`,
  },
])('PU-15 undo returns a row to the oldest import name without a product number, $name', async ({ site, old }) => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const slug = site === null ? null : w.sOne.slug
  const oldPath = old(w)
  const n1 = pathFor(w.pu1, slug)
  await addImage(w.pu1, site === null ? null : w.sOne.id, oldPath)
  await putFiles(oldPath)
  await putFiles(n1)
  const first = await link(actor.token, batch(slug, [{ sku: w.pu1.sku, path: n1 }]))
  const { previous } = (await first.json()) as LinkResponse
  expect(previous).toEqual([{ sku: w.pu1.sku, path: oldPath }])

  const res = await link(actor.token, batch(slug, previous, true))

  expect(res.status).toBe(200)
  expect(await imageRows(w.pu1.id)).toMatchObject([{ siteId: site === null ? null : w.sOne.id, path: oldPath }])
})

test('PU-15 undo of a null previous removes the row that did not exist before', async () => {
  const w = await makeWorld()
  const actor = await signInAs(false)
  const n1 = pathFor(w.pu1, null)
  await putFiles(n1)
  const first = await link(actor.token, batch(null, [{ sku: w.pu1.sku, path: n1 }]))
  const { previous } = (await first.json()) as LinkResponse
  expect(await imageRows(w.pu1.id)).toHaveLength(1)

  const res = await link(actor.token, batch(null, previous, true))

  expect(res.status).toBe(200)
  expect(await imageRows(w.pu1.id)).toEqual([])
})
