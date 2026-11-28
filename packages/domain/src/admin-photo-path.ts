export function safeSkuPart(sku: string): string {
  return sku.replace(/[^A-Za-z0-9]/g, '')
}

export function photoPath(input: { sku: string; productId: number; site: string | null; hash: string }): string {
  const sku = safeSkuPart(input.sku)
  return `${input.site === null ? '' : `${input.site}/`}${sku ? `${sku}-` : ''}${input.productId}-${input.hash}.webp`
}

export function photoPathBelongs(
  path: string,
  input: { sku: string; productId: number; site: string | null }
): boolean {
  const folder = input.site === null ? '' : `${input.site}/`
  if (!path.startsWith(folder)) {
    return false
  }
  const name = path.slice(folder.length)
  if (new RegExp(`^(?:[A-Za-z0-9]+-)?${input.productId}(?:-[0-9a-f]{12})?\\.(?:webp|jpe?g|png)$`).test(name)) {
    return true
  }
  return (
    /^[A-Za-z0-9]+$/.test(input.sku) &&
    name.startsWith(`${input.sku}.`) &&
    /^(?:webp|jpe?g|png)$/.test(name.slice(input.sku.length + 1))
  )
}
