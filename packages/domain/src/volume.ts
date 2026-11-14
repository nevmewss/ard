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
  return null
}

export function bottleSkuOfSample(sku: string): string | null {
  const volume = volumeFromSku(sku)
  return volume === 5 || volume === 10 ? sku.replace(/^0+/, '') : null
}
