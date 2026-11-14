const SECTIONS: Record<string, { label: string }> = {
  women: { label: 'Жіночі' },
  men: { label: 'Чоловічі' },
  unisex: { label: 'Унісекс' },
  mini10: { label: '10 мл' },
  mini: { label: '5 мл' },
}

// the sections of the catalog in the order of the menu, with the short name
export async function useSiteSections() {
  const { catalog } = useSiteConfig()
  const available = await useCatalog('bottom-menu-sections', ({ sections }) => sections.map(section => section.slug))

  return computed(() =>
    Object.entries(SECTIONS)
      .filter(([section]) => available.value?.includes(section))
      .map(([section, tile]) => ({
        section,
        label: tile.label,
        title: catalog.sectionTitles[section] ?? tile.label,
        to: `/catalog/${section}#catalog`,
      }))
  )
}
