export default defineEventHandler(async event => {
  const { origin } = getRequestURL(event, { xForwardedProto: true })
  const { sections, products } = await latestCatalog(event)
  const filled = new Set(products.map(product => product.section))
  const urls = [
    `${origin}/`,
    ...sections.filter(section => filled.has(section.slug)).map(section => `${origin}/catalog/${section.slug}`),
  ]
  setResponseHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map(url => `  <url><loc>${url}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n')
})
