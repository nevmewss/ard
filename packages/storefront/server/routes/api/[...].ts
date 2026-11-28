import { joinURL } from 'ufo'

export default defineEventHandler(event => {
  const { apiBase, site, siteSections, gatewayProject, gatewayEnv } = useRuntimeConfig(event)
  return proxyRequest(event, joinURL(apiBase, event.path.replace(/^\/api/, '')), {
    headers: {
      'X-Site': site,
      'X-Site-Sections': siteSections,
      'X-Gateway-Project': gatewayProject,
      'X-Gateway-Env': gatewayMode(gatewayEnv),
      'X-Site-Origin': getRequestURL(event, { xForwardedProto: true }).origin,
      'X-Client-IP': getRequestIP(event, { xForwardedFor: true }) ?? '',
    },
  })
})
