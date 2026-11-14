import type { AdminPhotoLinkResponse, AdminPhotoUploadResponse } from '@limans/contracts/admin-photos'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { linkPhotos, uploadPhoto } from '../admin/photos.ts'
import { requireAccount, type AdminEnv } from '../middleware/admin-session.ts'

const FILE_MAX_BYTES = 20 * 1024 * 1024
const BODY_MAX_BYTES = FILE_MAX_BYTES + 1024 * 1024
const MAX_LINKS = 500

const linkSchema = z
  .object({
    site: z.string().nullable(),
    links: z
      .array(z.object({ sku: z.string(), path: z.string().nullable() }))
      .min(1)
      .max(MAX_LINKS),
    undo: z.boolean(),
  })
  .refine(({ links }) => new Set(links.map(link => link.sku)).size === links.length)

const tooLarge = { error: 'too_large' } satisfies AdminPhotoUploadResponse

export const photosRoute = new Hono<AdminEnv>()
  .use(requireAccount)
  .post('/', bodyLimit({ maxSize: BODY_MAX_BYTES, onError: c => c.json(tooLarge, 413) }), async c => {
    const form = await c.req.parseBody().catch(() => undefined)
    const file = form?.file
    const sku = form?.sku
    const site = form?.site
    if (
      !(file instanceof File) ||
      typeof sku !== 'string' ||
      !sku ||
      (site !== undefined && (typeof site !== 'string' || !site))
    ) {
      return c.json({ error: 'invalid_request' } satisfies AdminPhotoUploadResponse, 400)
    }
    if (file.size > FILE_MAX_BYTES) {
      return c.json(tooLarge, 413)
    }
    const result = await uploadPhoto({ bytes: Buffer.from(await file.arrayBuffer()), sku, site: site ?? null })
    if (!result.ok) {
      return c.json(
        { error: result.error } satisfies AdminPhotoUploadResponse,
        result.error === 'not_found' ? 404 : 400
      )
    }
    return c.json({ path: result.path } satisfies AdminPhotoUploadResponse)
  })
  .patch('/', async c => {
    const parsed = linkSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies AdminPhotoLinkResponse, 400)
    }
    const result = await linkPhotos(parsed.data, c.get('account').id)
    if (!result.ok) {
      return c.json({ error: 'invalid_photos', sku: result.sku } satisfies AdminPhotoLinkResponse, 400)
    }
    return c.json({ products: result.products, previous: result.previous } satisfies AdminPhotoLinkResponse)
  })
