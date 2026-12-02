// the first word of a catalog title that a number of the aroma may follow (DT-1), "Гель для душу" since 28.11, "Шампунь, Гель для душу 2в1" since 02.12 (DT-10)
const KIND = '(Парфуми|Пробник|Шампунь, Гель для душу 2в1|Гель для душу)'

export function displayTitle(catalogTitle: string): string {
  return catalogTitle
    .replace(new RegExp(`^${KIND}\\s*№\\s*\\d+`, 'u'), '$1')
    .replace(/\(\s*аромат\s+(схожий|нагадує)\s*(на)?\s*(.+?)\s*\)/u, '$3')
    .replace(/^Парфуми(?=\s|$)/u, 'Парфум')
    .replace(/\s+/g, ' ')
    .trim()
}

export function displayTitleWithoutKind(catalogTitle: string): string {
  return displayTitle(catalogTitle).replace(/^Парфум\s+/u, '')
}

export function displayTitleWithNumber(catalogTitle: string): string {
  const number = new RegExp(`^${KIND}\\s*№\\s*(\\d+)`, 'u').exec(catalogTitle)?.[2]
  const title = displayTitle(catalogTitle)
  return number ? title.replace(/^(Парфум|Пробник|Шампунь, Гель для душу 2в1|Гель для душу)/u, `$1 №${number}`) : title
}
