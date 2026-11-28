export function volumeFromSku(sku: string): number | null {
  if (/^[1-9]\d*$/.test(sku)) {
    return 100
  }
  if (/^0[1-9]\d*$/.test(sku)) {
    return 5
  }
  if (/^00[1-9]\d*$/.test(sku)) {
    return 10
  }
  if (/^000[1-9]\d*$/.test(sku)) {
    return 35
  }
  // shower gel: G + number of the 100 ml bottle is 250 ml, G + number of the 5 ml sample is 30 ml (DV-8, DV-9)
  if (/^G[1-9]\d*$/.test(sku)) {
    return 250
  }
  if (/^G0[1-9]\d*$/.test(sku)) {
    return 30
  }
  return null
}

export function bottleSkuOfSample(sku: string): string | null {
  const volume = volumeFromSku(sku)
  return volume === 5 || volume === 10 ? sku.replace(/^0+/, '') : null
}

export const GEL_SKU_PREFIX = 'G'

// G144 for the 100 ml bottle 144, G0144 for the 5 ml sample 0144 (DV-10)
export function gelSkuOf(perfumeSku: string): string | null {
  const volume = volumeFromSku(perfumeSku)
  return volume === 100 || volume === 5 ? `${GEL_SKU_PREFIX}${perfumeSku}` : null
}
