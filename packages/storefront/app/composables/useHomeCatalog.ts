export function useHomeCatalog() {
  const { home } = useSiteConfig()

  return useCatalog('home-catalog', ({ products, hits }) => {
    const bySku = new Map(products.map(product => [product.sku, product]))
    const ordered = hits.flatMap(sku => bySku.get(sku) ?? [])
    return home.blocks
      .map(block => ({
        title: block.title,
        more: block.more ? { ...block.more, to: `/catalog/${block.sections[0]}#catalog` } : null,
        products: ordered.filter(product => block.sections.includes(product.section)),
      }))
      .filter(block => block.products.length > 0)
  })
}
