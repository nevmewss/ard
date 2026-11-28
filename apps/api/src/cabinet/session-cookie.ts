import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { env } from '../env.ts'
import { CABINET_SESSION_MAX_AGE_S, findCabinetSession, type CabinetSession } from './sessions.ts'

export const CABINET_COOKIE = 'cabinet_session'
export const CABINET_MARKER_COOKIE = 'cabinet'

// path /api, so the browser sends the cookie to /api/orders as well
const cookieOptions = { path: '/api', httpOnly: true, sameSite: 'Lax', secure: env.NODE_ENV === 'production' } as const

// the session cookie is HttpOnly, so the page learns "there is a session" from this one; it carries no secret, and its path is / because document.cookie hides cookies of other paths
const markerOptions = { path: '/', httpOnly: false, sameSite: 'Lax', secure: env.NODE_ENV === 'production' } as const

export function setCabinetCookie(c: Context, token: string) {
  setCookie(c, CABINET_COOKIE, token, { ...cookieOptions, maxAge: CABINET_SESSION_MAX_AGE_S })
  setCookie(c, CABINET_MARKER_COOKIE, '1', { ...markerOptions, maxAge: CABINET_SESSION_MAX_AGE_S })
}

/** The session was extended, so the cookie lives as long again. */
export function refreshCabinetCookie(c: Context) {
  const token = getCookie(c, CABINET_COOKIE)
  if (token) {
    setCabinetCookie(c, token)
  }
}

export function clearCabinetCookie(c: Context) {
  deleteCookie(c, CABINET_COOKIE, cookieOptions)
  deleteCookie(c, CABINET_MARKER_COOKIE, markerOptions)
}

export async function sessionFromCookie(c: Context, siteId: number): Promise<CabinetSession | null> {
  const token = getCookie(c, CABINET_COOKIE)
  const session = token ? await findCabinetSession(token, siteId) : null
  if (!session && (token || getCookie(c, CABINET_MARKER_COOKIE))) {
    clearCabinetCookie(c)
  }
  return session
}
