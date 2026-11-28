export default defineEventHandler(async event => {
  const catalog = await latestCatalog(event)
  return {
    ...catalog,
    products: catalog.products.toSorted((a, b) => a.sku.localeCompare(b.sku, 'en', { numeric: true })),
  }
})
