export default defineEventHandler(event => {
  const { origin } = getRequestURL(event, { xForwardedProto: true })
  setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
  return ['User-agent: *', 'Disallow: /api/', '', `Sitemap: ${origin}/sitemap.xml`, ''].join('\n')
})
