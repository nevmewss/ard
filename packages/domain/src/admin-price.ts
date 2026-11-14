export type PriceProblem = 'nonPositive'

export type PricedCard = { sites: { site: string; price: number }[] }

export type CardPriceProblem = { site: string; problem: PriceProblem; price: number }

const OUTLIER_SHARE = 0.3

export function priceProblem(price: number): PriceProblem | null {
  return price <= 0 ? 'nonPositive' : null
}

export function cardPriceProblems(card: PricedCard): CardPriceProblem[] {
  return card.sites.flatMap(({ site, price }) => {
    const problem = priceProblem(price)
    return problem ? [{ site, problem, price }] : []
  })
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

export function siteSectionMedians(
  products: { section: string; sites: { site: string; price: number }[] }[]
): Record<string, Record<string, number>> {
  const prices = new Map<string, Map<string, number[]>>()
  for (const product of products) {
    for (const { site, price } of product.sites) {
      const bySection = prices.get(site) ?? new Map<string, number[]>()
      bySection.set(product.section, [...(bySection.get(product.section) ?? []), price])
      prices.set(site, bySection)
    }
  }
  return Object.fromEntries(
    [...prices].map(([site, bySection]) => [
      site,
      Object.fromEntries([...bySection].map(([section, values]) => [section, median(values)])),
    ])
  )
}

export function priceBand(median: number): { low: number; high: number } {
  return { low: median * (1 - OUTLIER_SHARE), high: median * (1 + OUTLIER_SHARE) }
}

export function isPriceOutlier(price: number, median: number | undefined): boolean {
  return Boolean(median) && Math.abs(price - median!) / median! > OUTLIER_SHARE
}

export function priceWarning(price: number, savedPrice: number | null, median: number | undefined): boolean {
  return price !== savedPrice && isPriceOutlier(price, median)
}
