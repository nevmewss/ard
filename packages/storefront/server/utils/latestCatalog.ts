import type { CatalogResponse } from '@limans/contracts/catalog'
import type { H3Event } from 'h3'
import { joinURL } from 'ufo'

const BACKEND_TIMEOUT_MS = 3000

let latest: CatalogResponse | null = null
let freshUntil = 0
let pending: Promise<CatalogResponse> | null = null

async function refresh(event: H3Event): Promise<CatalogResponse> {
  const { apiBase, site, siteSections, catalogTtlSeconds } = useRuntimeConfig(event)
  try {
    latest = await $fetch<CatalogResponse>(joinURL(apiBase, 'catalog'), {
      headers: { 'X-Site': site, 'X-Site-Sections': siteSections },
      timeout: BACKEND_TIMEOUT_MS,
      retry: 0,
    })
  } catch {
    if (!latest) {
      throw createError({ statusCode: 503, statusMessage: 'Catalog is unavailable' })
    }
  }
  // Date.now() steps back when the system clock is adjusted, and the stale catalog then outlives its ttl
  freshUntil = performance.now() + Number(catalogTtlSeconds) * 1000
  return latest
}

export function latestCatalog(event: H3Event): Promise<CatalogResponse> {
  if (latest && performance.now() < freshUntil) {
    return Promise.resolve(latest)
  }
  pending ??= refresh(event).finally(() => {
    pending = null
  })
  return pending
}
