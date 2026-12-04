import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export type E2eSite = Readonly<{
  slug: string
  gatewayProject: string
  priceOffset: number
  buyLabel: string
  warehouseLabel: string
  paymentStep: boolean
  port: number
}>

export const SITES: readonly E2eSite[] = Object.freeze(
  [
    {
      slug: 'beauty',
      gatewayProject: 'BEAUTY-PARFUM',
      priceOffset: 0,
      buyLabel: 'Додати в кошик',
      warehouseLabel: 'Нова пошта',
      paymentStep: false,
      port: 3100,
    },
    {
      slug: 'best-parfum',
      gatewayProject: 'BEST-PARFUM',
      priceOffset: 7,
      buyLabel: 'Додати в кошик',
      warehouseLabel: 'Нова пошта',
      paymentStep: false,
      port: 3110,
    },
    {
      slug: 'parfumer',
      gatewayProject: 'PARFUMER-1',
      priceOffset: 14,
      buyLabel: 'Додати в кошик',
      warehouseLabel: 'Нова пошта',
      paymentStep: false,
      port: 3111,
    },
    {
      slug: 'top-parfum',
      gatewayProject: 'TOP-PARFUM',
      priceOffset: 21,
      buyLabel: 'Купити',
      warehouseLabel: 'Нова пошта',
      paymentStep: false,
      port: 3112,
    },
    {
      slug: 'lux-parfum',
      gatewayProject: 'LUX-PARFUM',
      priceOffset: 28,
      buyLabel: 'Купити',
      warehouseLabel: 'Нова пошта',
      paymentStep: false,
      port: 3113,
    },
    {
      slug: 'one-parfum',
      gatewayProject: 'ONE-PARFUM',
      priceOffset: 35,
      buyLabel: 'Додати в кошик',
      warehouseLabel: 'Нова пошта',
      paymentStep: false,
      port: 3114,
    },
    {
      slug: 'aroma-parfum',
      gatewayProject: 'AROMA-PARFUM',
      priceOffset: 42,
      buyLabel: 'Додати в кошик',
      warehouseLabel: 'Нова пошта',
      paymentStep: false,
      port: 3115,
    },
    {
      slug: 'aromateka',
      gatewayProject: 'AROMATEKA',
      priceOffset: 49,
      buyLabel: 'Купити',
      warehouseLabel: 'Нова пошта',
      paymentStep: false,
      port: 3116,
    },
    {
      slug: 'frensis',
      gatewayProject: 'FRENSIS',
      priceOffset: 56,
      buyLabel: 'Купити',
      warehouseLabel: 'Нова пошта',
      paymentStep: false,
      port: 3117,
    },
    {
      slug: 'stella',
      gatewayProject: 'STELLA',
      priceOffset: 63,
      buyLabel: 'Купити',
      warehouseLabel: 'Нова пошта',
      paymentStep: false,
      port: 3118,
    },
    {
      slug: 'limans',
      gatewayProject: 'LIMANS',
      priceOffset: 70,
      buyLabel: 'Купити',
      warehouseLabel: 'Відділення',
      paymentStep: true,
      port: 3119,
    },
    {
      slug: 'parfumer-gel',
      gatewayProject: 'PARFUMER-GEL',
      priceOffset: 77,
      buyLabel: 'Додати в кошик',
      warehouseLabel: 'Нова пошта',
      paymentStep: false,
      port: 3120,
    },
    {
      slug: 'stella-gel',
      gatewayProject: 'STELLA-GEL',
      priceOffset: 84,
      buyLabel: 'Купити',
      warehouseLabel: 'Нова пошта',
      paymentStep: false,
      port: 3121,
    },
  ].map(site => Object.freeze(site))
)

const sitesDir = fileURLToPath(new URL('../sites/', import.meta.url))

export function siteBySlug(slug: string): E2eSite {
  const site = SITES.find(row => row.slug === slug)
  if (!site) {
    throw new Error(`no e2e site table row for "${slug}"`)
  }
  return site
}

export function assertSiteTable(): void {
  const folders = readdirSync(sitesDir, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
  for (const folder of folders) {
    if (!SITES.some(site => site.slug === folder)) {
      throw new Error(`sites/${folder} has no row in the e2e site table (e2e/sites.ts)`)
    }
  }
  const slugByOffset = new Map<number, string>()
  for (const site of SITES) {
    const other = slugByOffset.get(site.priceOffset)
    if (other !== undefined) {
      throw new Error(`e2e sites "${other}" and "${site.slug}" share the price offset ${site.priceOffset}`)
    }
    slugByOffset.set(site.priceOffset, site.slug)
  }
}
