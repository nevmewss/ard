export function useSectionCatalog(slug: string) {
  const { catalog } = useSiteConfig()

  return useCatalog(`section-catalog-${slug}`, ({ sections, products, menu }) => {
    const section = sections.find(section => section.slug === slug)

    if (!section) {
      return null
    }

    return {
      title: menu?.find(item => item.section === slug)?.pageTitle ?? catalog.sectionTitles[slug] ?? section.title,
      products: products.filter(product => product.section === slug),
    }
  })
}
