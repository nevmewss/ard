export function useHomeCatalog() {
  const { home } = useSiteConfig()

  return useCatalog('home-catalog', ({ sections, products, hits, menu }) => {
    // the home page shows only sections switched on by themselves: the products a combined section ("Парфуми 100 мл")
    // gathers from switched off parts live on its own page and never push the main blocks (EVELIN gels) down
    const own = new Set(sections.filter(section => !section.parts).map(section => section.slug))
    const bySku = new Map(products.filter(product => own.has(product.section)).map(product => [product.sku, product]))
    const ordered = hits.flatMap(sku => bySku.get(sku) ?? [])
    // a section switched on in the admin that no block of the site config names gets a block of its own
    const named = new Set(home.blocks.flatMap(block => block.sections))
    const extra = (menu ?? [])
      .filter(item => own.has(item.section) && !named.has(item.section))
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
