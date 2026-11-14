import { visitAttribution } from '@limans/domain/visit-attribution'

const COOKIE = 'attribution'
const WEEK_S = 7 * 24 * 60 * 60

export default defineNuxtPlugin(() => {
  const request = useRequestURL()
  // the error page is rendered by an inner request, the address the visitor asked for comes in the error
  const failed = (useError().value as { url?: unknown } | null | undefined)?.url
  const pageUrl = typeof failed === 'string' ? request.origin + failed : request.href
  // only the server writes this cookie: Safari keeps one written by a script for a single day after an ad click
  const kept = useCookie<unknown>(COOKIE, { maxAge: WEEK_S, sameSite: 'lax', httpOnly: true })
  const marks = visitAttribution({ saved: kept.value, pageUrl, referrer: useRequestHeader('referer') ?? '' })
  useAttributionStore().marks = marks

  // Nuxt sends the cookie only when its value changed, so a visit that keeps the set does not restart the 7 days
  if (Object.keys(marks).length > 0) {
    kept.value = marks
  }
})
