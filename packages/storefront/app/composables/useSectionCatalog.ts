export function useSectionCatalog(slug: string) {
  const { catalog } = useSiteConfig()

  return useCatalog(`section-catalog-${slug}`, ({ sections, products }) => {
    const section = sections.find(section => section.slug === slug)

    if (!section) {
      return null
    }

    return {
      title: catalog.sectionTitles[slug] ?? section.title,
      products: products.filter(product => product.section === slug),
    }
  })
}
