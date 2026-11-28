import type { AdminAccountsError } from '@limans/contracts/admin-accounts'
import type { AdminLoginResponse, AdminMeResponse } from '@limans/contracts/admin-auth'
import { normalizeLogin } from '@limans/domain/admin-account'
import { Hono } from 'hono'
import { deleteCookie, getCookie } from 'hono/cookie'
import { createMiddleware } from 'hono/factory'
import { z } from 'zod'
import { accountByCredentials, accountView, setPassword } from '../admin/accounts.ts'
import { writeJournal } from '../admin/journal.ts'
import { attemptKeys, limitedAttempt } from '../admin/login-attempts.ts'
import { closeSession, openSession } from '../admin/sessions.ts'
import {
  requireAccount,
  requireAccountOrBuyer,
  SESSION_COOKIE,
  sessionCookieOptions,
  setSessionCookie,
  type AdminEnv,
} from '../middleware/admin-session.ts'
import { accountsRoute } from './admin-accounts.ts'
import { catalogTilesRoute } from './admin-catalog-tiles.ts'
import { feedbackRoute } from './admin-feedback.ts'
import { hitsRoute } from './admin-hits.ts'
import { journalRoute, sitesRoute } from './admin-journal.ts'
import { adminLeadsRoute, adminOrdersRoute } from './admin-orders.ts'
import { noveltyRoute } from './admin-novelty.ts'
import { opencartRoute } from './admin-opencart.ts'
import { photosRoute } from './admin-photos.ts'
import { adminPwaRoute } from './admin-pwa.ts'
import { productFileRoute } from './admin-product-file.ts'
import { productsRoute } from './admin-products.ts'
import { settingsRoute } from './admin-settings.ts'
import { statsRoute } from './admin-stats.ts'
import { adminStockRoute } from './admin-stock.ts'
import { superSaleRoute } from './admin-super-sale.ts'
import { sectionsRoute } from './admin-sections.ts'
import { tickerRoute } from './admin-ticker.ts'

const FIELD_MAX_LENGTH = 200

const field = z.string().refine(value => [...value].length <= FIELD_MAX_LENGTH)
const loginSchema = z.object({ login: field, password: field })
const ownPasswordSchema = z.object({ currentPassword: field, newPassword: z.string() })

const onlyWithoutSite = createMiddleware(async (c, next) => {
  if (c.req.header('x-site') !== undefined) {
    return c.json({ error: 'not_found' } satisfies AdminMeResponse, 404)
  }
  await next()
})

export const adminRoute = new Hono<AdminEnv>()
  .use(onlyWithoutSite)
  .post('/login', async c => {
    const ip = c.req.header('x-client-ip')
    if (!ip) {
      return c.json({ error: 'client_ip_missing' } satisfies AdminLoginResponse, 500)
    }
    const parsed = loginSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies AdminLoginResponse, 400)
    }

    const attempt = await limitedAttempt(attemptKeys(ip, normalizeLogin(parsed.data.login)), () =>
      accountByCredentials(parsed.data.login, parsed.data.password)
    )
    if ('waitSeconds' in attempt) {
      c.header('Retry-After', String(attempt.waitSeconds))
      return c.json({ error: 'too_many_attempts' } satisfies AdminLoginResponse, 429)
    }
    const account = attempt.value
    if (!account) {
      return c.json({ error: 'invalid_credentials' } satisfies AdminLoginResponse, 401)
    }
    setSessionCookie(c, await openSession(account.id))
    return c.json({ account: accountView(account) } satisfies AdminLoginResponse)
  })
  .post('/logout', async c => {
    const token = getCookie(c, SESSION_COOKIE)
    if (token) {
      await closeSession(token)
    }
    deleteCookie(c, SESSION_COOKIE, sessionCookieOptions)
    return c.body(null, 204)
  })
  .get('/me', requireAccountOrBuyer, c => c.json({ account: accountView(c.get('account')) } satisfies AdminMeResponse))
  .post('/me/password', requireAccount, async c => {
    const ip = c.req.header('x-client-ip')
    if (!ip) {
      return c.json({ error: 'client_ip_missing' } satisfies AdminAccountsError, 500)
    }
    const parsed = ownPasswordSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies AdminAccountsError, 400)
    }
    const account = c.get('account')
    const attempt = await limitedAttempt(attemptKeys(ip, account.login), () =>
      accountByCredentials(account.login, parsed.data.currentPassword)
    )
    if ('waitSeconds' in attempt) {
      c.header('Retry-After', String(attempt.waitSeconds))
      return c.json({ error: 'too_many_attempts' } satisfies AdminAccountsError, 429)
    }
    if (!attempt.value) {
      return c.json({ error: 'wrong_current_password' } satisfies AdminAccountsError, 422)
    }
    const result = await setPassword(account.id, parsed.data.newPassword, c.get('token'))
    if (!result.ok) {
      return c.json({ error: 'invalid_account', problems: result.problems } satisfies AdminAccountsError, 422)
    }
    await writeJournal({ accountId: account.id, action: 'Сменил свой пароль', scope: { kind: 'none' } })
    return c.body(null, 204)
  })
  .route('/accounts', accountsRoute)
  .route('/journal', journalRoute)
  .route('/stats', statsRoute)
  .route('/sites', sitesRoute)
  .route('/products', productFileRoute)
  .route('/products', productsRoute)
  .route('/opencart', opencartRoute)
  .route('/stock', adminStockRoute)
  .route('/photos', photosRoute)
  .route('/settings', settingsRoute)
  .route('/hits', hitsRoute)
  .route('/super-sale', superSaleRoute)
  .route('/ticker', tickerRoute)
  .route('/sections', sectionsRoute)
  .route('/novelty', noveltyRoute)
  .route('/catalog-tiles', catalogTilesRoute)
  .route('/feedback', feedbackRoute)
  .route('/orders', adminOrdersRoute)
  .route('/leads', adminLeadsRoute)
  .route('/pwa', adminPwaRoute)
  .all('*', c => c.json({ error: 'not_found' } satisfies AdminMeResponse, 404))
