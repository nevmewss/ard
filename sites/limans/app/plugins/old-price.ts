// the crossed-out prices of the sets as limans.shop (OpenCart) shows them, the platform keeps no old price of its own
const SET_OLD_PRICES: Record<string, number> = {
  '00001': 731,
  '00002': 631,
  '00003': 778,
  '00004': 1080,
  '00007': 1392,
  '00008': 1886,
}

export default defineNuxtPlugin(nuxtApp => {
  nuxtApp.vueApp.provide(oldPriceKey, product => SET_OLD_PRICES[product.sku] ?? null)
})
