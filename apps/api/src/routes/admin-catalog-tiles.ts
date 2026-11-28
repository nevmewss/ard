import type { AdminCatalogTileImageResponse, AdminCatalogTilesResponse } from '@limans/contracts/admin-catalog-tiles'
import { catalogTilesSchema } from '@limans/domain/catalog-tiles'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { listCatalogTiles, saveCatalogTiles, saveTileImage } from '../admin/catalog-tiles.ts'
import { requireAccount, type AdminEnv } from '../middleware/admin-session.ts'

const IMAGE_MAX_BYTES = 5 * 1024 * 1024
const BODY_MAX_BYTES = IMAGE_MAX_BYTES + 1024 * 1024

const tooLarge = { error: 'too_large' } satisfies AdminCatalogTileImageResponse

export const catalogTilesRoute = new Hono<AdminEnv>()
  .use(requireAccount)
  .get('/', async c => c.json({ sites: await listCatalogTiles() } satisfies AdminCatalogTilesResponse))
  .post('/image', bodyLimit({ maxSize: BODY_MAX_BYTES, onError: c => c.json(tooLarge, 413) }), async c => {
    const form = await c.req.parseBody().catch(() => undefined)
    const file = form?.file
    if (!(file instanceof File)) {
      return c.json({ error: 'invalid_request' } satisfies AdminCatalogTileImageResponse, 400)
    }
    if (file.size > IMAGE_MAX_BYTES) {
      return c.json(tooLarge, 413)
    }
    const saved = await saveTileImage(Buffer.from(await file.arrayBuffer()))
    return saved.ok
      ? c.json({ path: saved.path } satisfies AdminCatalogTileImageResponse)
      : c.json({ error: 'invalid_image' } satisfies AdminCatalogTileImageResponse, 400)
  })
  .put('/', async c => {
    const parsed = catalogTilesSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies AdminCatalogTilesResponse, 400)
    }
    const result = await saveCatalogTiles(parsed.data, c.get('account').id)
    if (!result.ok) {
      return 'noTiles' in result
        ? c.json({ error: 'no_tiles' } satisfies AdminCatalogTilesResponse, 404)
        : c.json({ error: 'invalid_tiles', tile: result.invalid } satisfies AdminCatalogTilesResponse, 400)
    }
    return c.json({ sites: await listCatalogTiles() } satisfies AdminCatalogTilesResponse)
  })
