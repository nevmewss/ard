import { joinURL } from 'ufo'

export default defineEventHandler(event => {
  const target = new URL(joinURL(useRuntimeConfig(event).apiBase, event.path))
  if (event.method !== 'GET' || !target.pathname.startsWith('/images/')) {
    throw createError({ statusCode: 404 })
  }
  return sendProxy(event, target.href)
})
