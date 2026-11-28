import type { CustomAppConfig } from 'nuxt/schema'

// useAppConfig() is typed by Nuxt so that arrays lose their methods (`hitsSkus.map` is "not callable"), this is the same object with our own type
export function useSiteConfig() {
  return useAppConfig() as unknown as CustomAppConfig
}
