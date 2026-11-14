export function displayTitle(catalogTitle: string): string {
  return catalogTitle
    .replace(/^(Парфуми|Пробник)\s*№\s*\d+/u, '$1')
    .replace(/\(\s*аромат\s+(схожий|нагадує)\s*(на)?\s*(.+?)\s*\)/u, '$3')
    .replace(/^Парфуми(?=\s|$)/u, 'Парфум')
    .replace(/\s+/g, ' ')
    .trim()
}

export function displayTitleWithoutKind(catalogTitle: string): string {
  return displayTitle(catalogTitle).replace(/^Парфум\s+/u, '')
}
