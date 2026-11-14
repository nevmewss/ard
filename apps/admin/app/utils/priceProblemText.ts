import type { PriceProblem } from '@limans/domain/admin-price'

const texts: Record<PriceProblem, string> = {
  nonPositive: 'Цена должна быть больше 0',
}

export function priceProblemText(problem: PriceProblem, scope?: string) {
  const text = texts[problem]
  return scope === undefined ? text : `${scope} - ${text.charAt(0).toLowerCase()}${text.slice(1)}`
}
