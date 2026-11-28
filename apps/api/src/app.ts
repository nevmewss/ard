import type { CabinetError } from '@limans/contracts/cabinet'
import { Scalar } from '@scalar/hono-api-reference'
import { Hono } from 'hono'
import { openAPIRouteHandler } from 'hono-openapi'
import { env } from './env.ts'
import { rateLimit } from './middleware/rate-limit.ts'
import { adminRoute } from './routes/admin.ts'
import { cabinetRoute } from './routes/cabinet.ts'
import { catalog } from './routes/catalog.ts'
import { imageFiles } from './routes/images.ts'
import { leadsRoute } from './routes/leads.ts'
import { ordersRoute } from './routes/orders.ts'
import { pwaRoute } from './routes/pwa.ts'
import { stock } from './routes/stock.ts'

export const app = new Hono()

app.get('/health', c => c.json({ status: 'ok' }))
app.route('/catalog', catalog)
app.use(
  '/cabinet/code',
  rateLimit('cabinet-code', {
    limit: 10,
    windowMs: 60 * 60 * 1000,
    tooMany: c => c.json({ error: 'try_later' } satisfies CabinetError, 429),
  })
)
for (const path of ['/cabinet/confirmation', '/cabinet/confirm']) {
  app.use(
    path,
    rateLimit('cabinet-confirm', {
      tooMany: c => c.json({ error: 'try_later' } satisfies CabinetError, 429),
    })
  )
}
app.route('/cabinet', cabinetRoute)
app.route('/images', imageFiles)
app.use('/leads', rateLimit('leads'))
app.route('/leads', leadsRoute)
app.use('/orders', rateLimit('orders'))
app.route('/orders', ordersRoute)
app.use('/pwa/events', rateLimit('pwa-events'))
app.use('/pwa/subscription', rateLimit('pwa-subscription'))
app.use('/pwa/permission', rateLimit('pwa-permission'))
app.route('/pwa', pwaRoute)
app.route('/stock', stock)
app.route('/admin', adminRoute)

if (env.NODE_ENV === 'development') {
  app.get(
    '/openapi.json',
    openAPIRouteHandler(app, {
      documentation: { info: { title: 'Limans API', version: '0.0.0' } },
      includeEmptyPaths: true,
      exclude: '/docs',
    })
  )
  app.get('/docs', Scalar({ url: '/openapi.json' }))
}
