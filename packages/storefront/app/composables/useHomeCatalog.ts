export function useHomeCatalog() {
  const { home } = useSiteConfig()

  return useCatalog('home-catalog', ({ products, hits, menu }) => {
    const bySku = new Map(products.map(product => [product.sku, product]))
    const ordered = hits.flatMap(sku => bySku.get(sku) ?? [])
    // a section switched on in the admin that no block of the site config names gets a block of its own
    const named = new Set(home.blocks.flatMap(block => block.sections))
    const extra = (menu ?? [])
      .filter(item => !named.has(item.section))
      .map(item => ({ title: item.pageTitle, sections: [item.section] }))
    return [...home.blocks, ...extra]
      .map(block => ({
        title: block.title,
        more: 'more' in block && block.more ? { ...block.more, to: `/catalog/${block.sections[0]}#catalog` } : null,
        products: ordered.filter(product => block.sections.includes(product.section)),
      }))
      .filter(block => block.products.length > 0)
  })
}
