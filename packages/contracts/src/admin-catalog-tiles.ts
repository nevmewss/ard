import type { CatalogTileKey } from '@limans/domain/catalog-tiles'

export type AdminCatalogTile = {
  key: CatalogTileKey
  image: string | null
  priceText: string
}

export type AdminCatalogTilesSite = {
  site: string
  tiles: AdminCatalogTile[]
}

export type AdminCatalogTilesResponse =
  | { sites: AdminCatalogTilesSite[] }
  | { error: 'invalid_request' }
  | { error: 'invalid_tiles'; tile: CatalogTileKey }
  | { error: 'no_tiles' }
  | { error: 'unauthorized' }
  | { error: 'not_found' }

export type AdminCatalogTileImageResponse =
  | { path: string }
  | { error: 'invalid_image' }
  | { error: 'too_large' }
  | { error: 'invalid_request' }
  | { error: 'unauthorized' }
