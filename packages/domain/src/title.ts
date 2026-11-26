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

export function displayTitleWithNumber(catalogTitle: string): string {
  const number = /^(?:Парфуми|Пробник)\s*№\s*(\d+)/u.exec(catalogTitle)?.[1]
  const title = displayTitle(catalogTitle)
  return number ? title.replace(/^(Парфум|Пробник)/u, `$1 №${number}`) : title
}
