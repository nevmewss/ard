export type CardSite = {
  site: string
  price: number
  photo?: string | null
}

export type CardValues = {
  sku: string
  title: string
  sectionTitle: string
  brand: string
  aromaGroups: string[]
  collections?: string[]
  descriptionHtml: string
  isTop: boolean
  photo?: string | null
  sites: CardSite[]
}

export type CardChange = { scope?: string; field: string; before?: string; after?: string }

const COMMON_SCOPE = 'common'

function yesNo(value: boolean): string {
  return value ? 'да' : 'нет'
}

function sameGroups(before: string[], after: string[]): boolean {
  const was = new Set(before)
  const now = new Set(after)
  return was.size === now.size && [...was].every(group => now.has(group))
}

function groupsText(groups: string[]): string {
  return groups.join(', ') || '-'
}

function pathText(path: string | null | undefined): string {
  return path ?? '-'
}

function sitePathText(own: string | null | undefined, common: string | null | undefined): string {
  return own ? own : `как в общем (${pathText(common)})`
}

function siteChanges(before: CardValues, after: CardValues, was: CardSite, now: CardSite): CardChange[] {
  const scope = now.site
  const changes: CardChange[] = []
  if (was.price !== now.price) {
    changes.push({ scope, field: 'цена', before: String(was.price), after: String(now.price) })
  }
  if ((was.photo ?? null) !== (now.photo ?? null)) {
    changes.push({
      scope,
      field: 'фото',
      before: sitePathText(was.photo, before.photo),
      after: sitePathText(now.photo, after.photo),
    })
  }
  return changes
}

export function cardChanges(before: CardValues, after: CardValues): CardChange[] {
  const changes: CardChange[] = []
  if (before.sku !== after.sku) {
    changes.push({ field: 'артикул', before: before.sku, after: after.sku })
  }
  if (before.sectionTitle !== after.sectionTitle) {
    changes.push({ field: 'раздел', before: before.sectionTitle, after: after.sectionTitle })
  }
  if (before.brand !== after.brand) {
    changes.push({ field: 'бренд', before: before.brand, after: after.brand })
  }
  if (!sameGroups(before.aromaGroups, after.aromaGroups)) {
    changes.push({ field: 'группы', before: groupsText(before.aromaGroups), after: groupsText(after.aromaGroups) })
  }
  if (!sameGroups(before.collections ?? [], after.collections ?? [])) {
    changes.push({
      field: 'подборки',
      before: groupsText(before.collections ?? []),
      after: groupsText(after.collections ?? []),
    })
  }
  if (before.title !== after.title) {
    changes.push({ scope: COMMON_SCOPE, field: 'название', before: before.title, after: after.title })
  }
  if (before.descriptionHtml !== after.descriptionHtml) {
    changes.push({ scope: COMMON_SCOPE, field: 'описание изменено' })
  }
  if (before.isTop !== after.isTop) {
    changes.push({ scope: COMMON_SCOPE, field: 'топ', before: yesNo(before.isTop), after: yesNo(after.isTop) })
  }
  if ((before.photo ?? null) !== (after.photo ?? null)) {
    changes.push({ scope: COMMON_SCOPE, field: 'фото', before: pathText(before.photo), after: pathText(after.photo) })
  }
  for (const now of after.sites) {
    const was = before.sites.find(site => site.site === now.site)
    if (was) {
      changes.push(...siteChanges(before, after, was, now))
    }
  }
  return changes
}
