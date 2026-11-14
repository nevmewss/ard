import type { AdminProductRow } from './admin-products.ts'

export type AdminPhotoUploadResponse =
  | { path: string }
  | { error: 'invalid_request' }
  | { error: 'invalid_image' }
  | { error: 'too_large' }
  | { error: 'unauthorized' }
  | { error: 'not_found' }

export type AdminPhotoLinkRequest = {
  site: string | null
  links: { sku: string; path: string | null }[]
  undo: boolean
}

export type AdminPhotoLinkResponse =
  | { products: AdminProductRow[]; previous: { sku: string; path: string | null }[] }
  | { error: 'invalid_request' }
  | { error: 'invalid_photos'; sku: string }
  | { error: 'unauthorized' }
