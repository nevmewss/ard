import { sendInChunks } from '@limans/domain/send-in-chunks'
import type {
  AdminPhotoLinkRequest,
  AdminPhotoLinkResponse,
  AdminPhotoUploadResponse,
} from '@limans/contracts/admin-photos'

export type PhotoUploadFailure = 'invalid_image' | 'too_large' | 'not_found' | 'failed'
export type PhotoUploaded = { path: string } | { failure: PhotoUploadFailure }
export type PhotoLinked = Extract<AdminPhotoLinkResponse, { products: unknown }>
export type PhotoLinkItem = AdminPhotoLinkRequest['links'][number]

const LINK_CHUNK = 500

export function useProductPhotos() {
  const api = useAdminApi()

  async function upload(sku: string, site: string | null, file: File): Promise<PhotoUploaded> {
    const form = new FormData()
    form.set('file', file)
    form.set('sku', sku)
    if (site !== null) {
      form.set('site', site)
    }
    try {
      const response = await api<AdminPhotoUploadResponse>('/photos', { method: 'POST', body: form })
      return 'path' in response ? { path: response.path } : { failure: 'failed' }
    } catch (error) {
      const code = apiErrorBody<{ error?: string }>(error)?.error
      return { failure: code === 'invalid_image' || code === 'too_large' || code === 'not_found' ? code : 'failed' }
    }
  }

  async function link(request: AdminPhotoLinkRequest): Promise<PhotoLinked | null> {
    try {
      const response = await api<AdminPhotoLinkResponse>('/photos', { method: 'PATCH', body: request })
      return 'products' in response ? response : null
    } catch {
      return null
    }
  }

  async function linkChunked(site: string | null, links: PhotoLinkItem[], undo: boolean) {
    const { done, failed } = await sendInChunks(links, LINK_CHUNK, chunk => link({ site, links: chunk, undo }))
    const linked: PhotoLinked = {
      products: done.flatMap(({ result }) => result.products),
      previous: done.flatMap(({ result }) => result.previous),
    }
    return { linked, failed }
  }

  return { upload, link, linkChunked }
}

export function photoFailureText(failure: PhotoUploadFailure): string {
  const texts: Record<PhotoUploadFailure, string> = {
    invalid_image: 'это не картинка',
    too_large: 'файл больше 20 МБ',
    not_found: 'товар не найден, обновите страницу',
    failed: 'не загрузилось, попробуйте ещё раз',
  }
  return texts[failure]
}
