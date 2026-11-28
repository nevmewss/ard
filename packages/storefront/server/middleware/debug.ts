const YEAR_S = 365 * 24 * 60 * 60

export default defineEventHandler(event => {
  const url = getRequestURL(event)
  const key = url.searchParams.get('debug')
  if (key === null) {
    return
  }
  const { debugKey } = useRuntimeConfig(event)
  if (debugKey && key === debugKey) {
    setCookie(event, 'debug', 'true', { maxAge: YEAR_S, sameSite: 'lax', path: '/' })
  }
  url.searchParams.delete('debug')
  return sendRedirect(event, url.pathname + url.search, 302)
})
