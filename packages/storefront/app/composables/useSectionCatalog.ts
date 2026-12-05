export function useSectionCatalog(slug: string) {
  const { catalog } = useSiteConfig()

  return useCatalog(`section-catalog-${slug}`, ({ sections, products, menu }) => {
    const section = sections.find(section => section.slug === slug)

    if (!section) {
      return null
    }

    return {
      title: menu?.find(item => item.section === slug)?.pageTitle ?? catalog.sectionTitles[slug] ?? section.title,
      // a combined section ("Парфуми 100 мл") shows the products of its parts
      products: products.filter(product => (section.parts ?? [slug]).includes(product.section)),
      parts: section.parts ?? [],
    }
  })
}
