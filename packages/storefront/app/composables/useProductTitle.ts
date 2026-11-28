import { displayTitle, displayTitleWithNumber, displayTitleWithoutKind } from '@limans/domain/title'

export function useProductTitle() {
  const { catalog } = useSiteConfig()

  return (title: string) => {
    if (catalog.cleanTitles === 'withoutKind') {
      return displayTitleWithoutKind(title)
    }
    if (catalog.cleanTitles === 'withNumber') {
      return displayTitleWithNumber(title)
    }
    return catalog.cleanTitles ? displayTitle(title) : title
  }
}
