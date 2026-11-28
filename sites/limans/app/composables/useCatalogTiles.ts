import women from '~/assets/images/tile-women.webp'
import men from '~/assets/images/tile-men.webp'
import unisex from '~/assets/images/tile-unisex.webp'
import mini from '~/assets/images/tile-mini.webp'
import mini10 from '~/assets/images/tile-mini10.webp'
import unusual from '~/assets/images/tile-unusual.webp'
import sets from '~/assets/images/tile-sets.webp'
import springSummer from '~/assets/images/tile-spring-summer.webp'
import autumnWinter from '~/assets/images/tile-autumn-winter.webp'
import trail from '~/assets/images/tile-trail.webp'
import fresh from '~/assets/images/tile-fresh.webp'
import sweet from '~/assets/images/tile-sweet.webp'

type TileKind = { key: string; label?: string; image: string; kind: 'section' | 'collection' }

const GENDERS: TileKind[] = [
  { key: 'women', label: 'Жіночі', image: women, kind: 'section' },
  { key: 'men', label: 'Чоловічі', image: men, kind: 'section' },
  { key: 'unisex', label: 'Унісекс', image: unisex, kind: 'section' },
]
const MORE: TileKind[] = [
  { key: 'mini', label: '5 мл', image: mini, kind: 'section' },
  { key: 'mini10', label: '10 мл', image: mini10, kind: 'section' },
  { key: 'unusual', image: unusual, kind: 'collection' },
  { key: 'sets', label: 'Подарункові бокси', image: sets, kind: 'section' },
]
const SEASONS: TileKind[] = [
  { key: 'spring-summer', image: springSummer, kind: 'collection' },
  { key: 'autumn-winter', image: autumnWinter, kind: 'collection' },
]
const TASTES: TileKind[] = [
  { key: 'trail', image: trail, kind: 'collection' },
  { key: 'fresh', image: fresh, kind: 'collection' },
  { key: 'sweet', image: sweet, kind: 'collection' },
]

export async function useCatalogTiles() {
  const listed = await useCatalog('catalog-tiles', ({ sections, collections, tiles }) => ({
    sections: sections.map(section => section.slug),
    collections: collections ?? [],
    tiles: tiles ?? [],
  }))

  function pick(kinds: TileKind[]) {
    return kinds.flatMap(({ key, label, image, kind }) => {
      const data = listed.value
      const collection = data?.collections.find(item => item.slug === key)
      if (kind === 'section' ? !data?.sections.includes(key) : !collection) {
        return []
      }
      const own = data?.tiles.find(tile => tile.key === key)
      return [
        {
          key,
          label: label ?? collection!.title,
          image: own?.image ?? image,
          priceText: own?.priceText ?? '',
          to: kind === 'section' ? `/catalog/${key}#catalog` : `/collection/${key}`,
        },
      ]
    })
  }

  return computed(() => ({ rows: [pick(GENDERS), pick(MORE)], seasons: pick(SEASONS), tastes: pick(TASTES) }))
}
