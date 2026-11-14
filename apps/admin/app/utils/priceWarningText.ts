import { priceBand } from '@limans/domain/admin-price'

export function priceWarningText(section: string, price: number, median: number) {
  const band = priceBand(median)
  const low = Math.ceil(Math.round(band.low * 100) / 100)
  const high = Math.floor(Math.round(band.high * 100) / 100)
  return `Необычная цена, но сохранить можно. В разделе "${section}" обычно от ${low} до ${high} грн, а здесь ${price}. Проверьте, всё ли правильно`
}
