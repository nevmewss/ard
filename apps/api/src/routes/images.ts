import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { env } from '../env.ts'

export const imageFiles = new Hono().get(
  '/:size{original|360}/*',
  // onFound of @hono/node-server runs after the response is built, a header set there is lost
  async (c, next) => {
    await next()
    if (c.res.status === 200) {
      c.header('Cache-Control', 'public, max-age=31536000, immutable')
    }
  },
  serveStatic({ root: env.IMAGES_DIR, rewriteRequestPath: path => path.replace(/^\/images/, '') })
)
