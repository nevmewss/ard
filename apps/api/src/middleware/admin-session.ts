import type { AdminAccountsError } from '@limans/contracts/admin-accounts'
import { getCookie, setCookie } from 'hono/cookie'
import type { Context } from 'hono'
import { createMiddleware } from 'hono/factory'
import type { Account } from '../admin/accounts.ts'
import { SESSION_MAX_AGE_S, sessionAccount } from '../admin/sessions.ts'
import { env } from '../env.ts'

export type AdminEnv = { Variables: { account: Account; token: string } }

export const SESSION_COOKIE = 'admin_session'

export const sessionCookieOptions = {
  path: '/',
  httpOnly: true,
  sameSite: 'Lax',
  secure: env.NODE_ENV === 'production',
} as const

export function setSessionCookie(c: Context, token: string) {
  setCookie(c, SESSION_COOKIE, token, { ...sessionCookieOptions, maxAge: SESSION_MAX_AGE_S })
}

async function authenticate(c: Context<AdminEnv>): Promise<Response | null> {
  const token = getCookie(c, SESSION_COOKIE)
  const session = token ? await sessionAccount(token) : null
  if (!token || !session) {
    return c.json({ error: 'unauthorized' } satisfies AdminAccountsError, 401)
  }
  if (session.renewed) {
    setSessionCookie(c, token)
  }
  c.set('account', session.account)
  c.set('token', token)
  return null
}

// Buyers are shut out of every route by default; a route opens for them only by using this one (buyer-role.md, rule 11)
export const requireAccountOrBuyer = createMiddleware<AdminEnv>(async (c, next) => {
  const denied = await authenticate(c)
  if (denied) {
    return denied
  }
  await next()
})

export const requireAccount = createMiddleware<AdminEnv>(async (c, next) => {
  const denied = await authenticate(c)
  if (denied) {
    return denied
  }
  if (c.get('account').isBuyer) {
    return c.json({ error: 'buyers_pixels_only' } satisfies AdminAccountsError, 403)
  }
  await next()
})

export const requireOwner = createMiddleware<AdminEnv>(async (c, next) => {
  if (!c.get('account').isOwner) {
    return c.json({ error: 'owners_only' } satisfies AdminAccountsError, 403)
  }
  await next()
})
