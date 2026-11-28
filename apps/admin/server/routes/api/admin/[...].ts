import { joinURL } from 'ufo'

const clientSetHeaders = ['x-site', 'x-gateway-project', 'x-gateway-env', 'x-client-ip']

export default defineEventHandler(async event => {
  const { apiBase } = useRuntimeConfig(event)
  const target = new URL(joinURL(apiBase, event.path.replace(/^\/api/, '')))
  if (!target.pathname.startsWith('/admin/')) {
    throw createError({ statusCode: 404 })
  }

  const headers = {
    ...Object.fromEntries(
      Object.entries(getProxyRequestHeaders(event)).filter(([name]) => !clientSetHeaders.includes(name))
    ),
    'x-client-ip': getRequestIP(event, { xForwardedFor: true }) ?? '',
  }
  const raw = event.method === 'GET' || event.method === 'HEAD' ? undefined : await readRawBody(event, false)
  const body = raw ? new Uint8Array(raw) : undefined

  return sendProxy(event, target.href, { fetchOptions: { method: event.method, body, headers } })
})
