export function useHomeCatalog() {
  const { home } = useSiteConfig()

  return useCatalog('home-catalog', ({ sections, products, hits, menu }) => {
    const bySku = new Map(products.map(product => [product.sku, product]))
    const ordered = hits.flatMap(sku => bySku.get(sku) ?? [])
    // a section switched on in the admin that no block of the site config names gets a block of its own
    const named = new Set(home.blocks.flatMap(block => block.sections))
    // a combined section stands for its parts: the block of the config that names them all shows its products
    const partsOf = new Map(sections.map(section => [section.slug, section.parts ?? [section.slug]]))
    const extra = (menu ?? [])
      .filter(item => !(partsOf.get(item.section) ?? [item.section]).every(part => named.has(part)))
      .map(item => ({ title: item.pageTitle, sections: partsOf.get(item.section) ?? [item.section] }))
    return [...home.blocks, ...extra]
      .map(block => ({
        title: block.title,
        more: 'more' in block && block.more ? { ...block.more, to: `/catalog/${block.sections[0]}#catalog` } : null,
        products: ordered.filter(product => block.sections.includes(product.section)),
      }))
      .filter(block => block.products.length > 0)
  })
}
