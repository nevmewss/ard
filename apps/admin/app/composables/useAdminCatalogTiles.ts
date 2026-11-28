import type {
  AdminCatalogTile,
  AdminCatalogTileImageResponse,
  AdminCatalogTilesResponse,
  AdminCatalogTilesSite,
} from '@limans/contracts/admin-catalog-tiles'
import type { CatalogTileKey } from '@limans/domain/catalog-tiles'

export function useAdminCatalogTiles() {
  const api = useAdminApi()

  async function load(): Promise<AdminCatalogTilesSite[]> {
    const response = await api<AdminCatalogTilesResponse>('/catalog-tiles')
    return 'sites' in response ? response.sites : []
  }

  async function save(
    site: string,
    tiles: AdminCatalogTile[]
  ): Promise<AdminCatalogTilesSite | { missingImage: CatalogTileKey } | null> {
    try {
      const response = await api<AdminCatalogTilesResponse>('/catalog-tiles', { method: 'PUT', body: { site, tiles } })
      return 'sites' in response ? (response.sites.find(entry => entry.site === site) ?? null) : null
    } catch (error) {
      const body = apiErrorBody<{ error?: string; tile?: CatalogTileKey }>(error)
      return body?.error === 'invalid_tiles' && body.tile ? { missingImage: body.tile } : null
    }
  }

  async function uploadImage(file: File): Promise<AdminCatalogTileImageResponse> {
    const body = new FormData()
    body.set('file', file)
    return api<AdminCatalogTileImageResponse>('/catalog-tiles/image', { method: 'POST', body })
  }

  return { load, save, uploadImage }
}
