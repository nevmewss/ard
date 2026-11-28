import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { app } from '../src/app.ts'
import { env } from '../src/env.ts'

function uid() {
  return randomUUID().slice(0, 8)
}

function binaryContent(p: string) {
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]), Buffer.from(`-${p}`)])
}

async function writeImage(subfolder: string, filename: string, content: Buffer) {
  const dir = join(env.IMAGES_DIR, subfolder)
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, filename), content)
}

async function bodyBytes(res: Response) {
  return Buffer.from(await res.arrayBuffer())
}

test('IMG-1 GET /images/original/<path> returns the file from original byte for byte', async () => {
  const p = uid()
  const originalContent = binaryContent(`original-${p}`)
  const smallContent = binaryContent(`360-${p}`)
  await writeImage('original', `${p}.jpg`, originalContent)
  await writeImage('360', `${p}.jpg`, smallContent)

  const res = await app.request(`/images/original/${p}.jpg`)

  expect(res.status).toBe(200)
  expect(await bodyBytes(res)).toEqual(originalContent)
})

test('IMG-1 GET /images/360/<path> returns the file from 360 byte for byte', async () => {
  const p = uid()
  const originalContent = binaryContent(`original-${p}`)
  const smallContent = binaryContent(`360-${p}`)
  await writeImage('original', `${p}.jpg`, originalContent)
  await writeImage('360', `${p}.jpg`, smallContent)

  const res = await app.request(`/images/360/${p}.jpg`)

  expect(res.status).toBe(200)
  expect(await bodyBytes(res)).toEqual(smallContent)
})

test.each([
  { name: 'IMG-2 a .jpg file gets Content-Type image/jpeg', suffix: '-1.jpg', contentType: 'image/jpeg' },
  { name: 'IMG-2 a .jpeg file gets Content-Type image/jpeg', suffix: '-2.jpeg', contentType: 'image/jpeg' },
  { name: 'IMG-2 a .png file gets Content-Type image/png', suffix: '-3.png', contentType: 'image/png' },
  { name: 'IMG-2 a .webp file gets Content-Type image/webp', suffix: '-4.webp', contentType: 'image/webp' },
])('$name', async ({ suffix, contentType }) => {
  const p = uid()
  const filename = `${p}${suffix}`
  await writeImage('original', filename, binaryContent(p))

  const res = await app.request(`/images/original/${filename}`)

  expect(res.status).toBe(200)
  expect(res.headers.get('Content-Type')).toBe(contentType)
})

test('IMG-3 a 200 response from original carries Cache-Control public, max-age=31536000, immutable', async () => {
  const p = uid()
  await writeImage('original', `${p}.jpg`, binaryContent(p))

  const res = await app.request(`/images/original/${p}.jpg`)

  expect(res.status).toBe(200)
  expect(res.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable')
})

test('IMG-3 a 200 response from 360 carries Cache-Control public, max-age=31536000, immutable', async () => {
  const p = uid()
  await writeImage('360', `${p}.jpg`, binaryContent(p))

  const res = await app.request(`/images/360/${p}.jpg`)

  expect(res.status).toBe(200)
  expect(res.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable')
})

test('IMG-4 a missing file is 404 without a Cache-Control header', async () => {
  const p = uid()

  const res = await app.request(`/images/original/${p}.jpg`)

  expect(res.status).toBe(404)
  expect(res.headers.get('Cache-Control')).toBeNull()
})

test.each([
  {
    name: 'IMG-5 a file present only in original is 404 at /images/360/<path>',
    createFiles: async (p: string) => {
      await writeImage('original', `${p}.jpg`, binaryContent(p))
    },
    path: (p: string) => `/images/360/${p}.jpg`,
  },
  {
    name: 'IMG-5 requesting the original folder itself is 404',
    createFiles: async () => {
      await mkdir(join(env.IMAGES_DIR, 'original'), { recursive: true })
    },
    path: () => `/images/original/`,
  },
  {
    name: 'IMG-5 a file directly in IMAGES_DIR root is not served at /images/<path>',
    createFiles: async (p: string) => {
      await mkdir(env.IMAGES_DIR, { recursive: true })
      await writeFile(join(env.IMAGES_DIR, `${p}.jpg`), binaryContent(p))
    },
    path: (p: string) => `/images/${p}.jpg`,
  },
  {
    name: 'IMG-5 a file in a folder other than original or 360 is 404',
    createFiles: async (p: string) => {
      await writeImage('1200', `${p}.jpg`, binaryContent(p))
    },
    path: (p: string) => `/images/1200/${p}.jpg`,
  },
  {
    name: 'IMG-5 a %2F-encoded .. segment traversing out of 360 is 404',
    createFiles: async (p: string) => {
      await mkdir(env.IMAGES_DIR, { recursive: true })
      await writeFile(join(env.IMAGES_DIR, `${p}.jpg`), binaryContent(p))
    },
    path: (p: string) => `/images/360/..%2F${p}.jpg`,
  },
  {
    name: 'IMG-5 a %5C-encoded .. segment traversing out of 360 is 404',
    createFiles: async (p: string) => {
      await mkdir(env.IMAGES_DIR, { recursive: true })
      await writeFile(join(env.IMAGES_DIR, `${p}.jpg`), binaryContent(p))
    },
    path: (p: string) => `/images/360/..%5C${p}.jpg`,
  },
  {
    name: 'IMG-5 a %2e%2e%2F-encoded .. segment traversing out of original is 404',
    createFiles: async (p: string) => {
      await mkdir(env.IMAGES_DIR, { recursive: true })
      await writeFile(join(env.IMAGES_DIR, `${p}.jpg`), binaryContent(p))
    },
    path: (p: string) => `/images/original/%2e%2e%2F${p}.jpg`,
  },
])('$name', async ({ createFiles, path }) => {
  const p = uid()
  await createFiles(p)

  const res = await app.request(path(p))

  expect(res.status).toBe(404)
})

test('IMG-6 the response is the same with no X-Site header and with an unknown X-Site slug', async () => {
  const p = uid()
  const content = binaryContent(p)
  await writeImage('original', `${p}.jpg`, content)

  const withoutHeader = await app.request(`/images/original/${p}.jpg`)
  const withUnknownSite = await app.request(`/images/original/${p}.jpg`, {
    headers: { 'X-Site': `no-such-site-${p}` },
  })

  expect(withoutHeader.status).toBe(200)
  expect(withUnknownSite.status).toBe(200)
  expect(await bodyBytes(withoutHeader)).toEqual(content)
  expect(await bodyBytes(withUnknownSite)).toEqual(content)
})

test('IMG-7 a route outside /images/* never carries the Cache-Control header from IMG-3', async () => {
  const res = await app.request('/health')

  expect(res.status).toBe(200)
  expect(res.headers.get('Cache-Control')).toBeNull()
})
