export function discountPercent(price: number, oldPrice: number): number | null {
  if (oldPrice <= price) {
    return null
  }
  const percent = Math.round(((oldPrice - price) / oldPrice) * 100)
  return percent > 0 ? percent : null
}

export function numberFromSku(sku: string, min: number, max: number): number {
  let hash = 2166136261
  for (let index = 0; index < sku.length; index++) {
    hash = Math.imul(hash ^ sku.charCodeAt(index), 16777619)
  }
  return min + ((hash >>> 0) % (max - min + 1))
}
