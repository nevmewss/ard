import { numberFromSku } from '@limans/domain/old-price'

const RANGE_BY_VOLUME: Record<number, [number, number]> = {
  5: [51, 54],
  10: [71, 76],
  100: [297, 309],
}

export default defineNuxtPlugin(nuxtApp => {
  nuxtApp.vueApp.provide(oldPriceKey, product => {
    const range = product.volumeMl === null ? undefined : RANGE_BY_VOLUME[product.volumeMl]
    return range ? numberFromSku(product.sku, ...range) : null
  })
})
