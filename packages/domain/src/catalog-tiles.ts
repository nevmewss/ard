import { z } from 'zod'

export const CATALOG_TILE_KEYS = [
  'women',
  'men',
  'unisex',
  'mini',
  'mini10',
  'unusual',
  'sets',
  'spring-summer',
  'autumn-winter',
  'trail',
  'fresh',
  'sweet',
] as const

export const CATALOG_TILE_LABELS: Record<(typeof CATALOG_TILE_KEYS)[number], string> = {
  women: 'Женские',
  men: 'Мужские',
  unisex: 'Унисекс',
  mini: '5 мл',
  mini10: '10 мл',
  unusual: 'Необычные ароматы',
  sets: 'Подарочные боксы',
  'spring-summer': 'Весна - лето',
  'autumn-winter': 'Осень - зима',
  trail: 'Шлейфовые',
  fresh: 'Свежие',
  sweet: 'Сладкие',
}

export const TILE_PRICE_TEXT_MAX = 30

export const TILE_IMAGE_SIZE = 400
export const TILE_IMAGE_PATH = /^\/images\/original\/tiles\/[0-9a-f]{12}\.jpg$/

export type CatalogTileKey = (typeof CATALOG_TILE_KEYS)[number]

export type CatalogTileProblem = 'too_long' | 'invalid'

export const catalogTilesSchema = z.strictObject({
  site: z.string(),
  tiles: z
    .array(
      z.strictObject({
        key: z.enum(CATALOG_TILE_KEYS),
        image: z.string().regex(TILE_IMAGE_PATH).nullable(),
        priceText: z
          .string()
          .trim()
          .refine(value => [...value].length <= TILE_PRICE_TEXT_MAX, 'too_long'),
      })
    )
    .refine(tiles => new Set(tiles.map(tile => tile.key)).size === tiles.length),
})

export type CatalogTilesInput = z.infer<typeof catalogTilesSchema>
