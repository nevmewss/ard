import type { CatalogProduct } from '@limans/contracts/catalog'

export const oldPriceKey: InjectionKey<(product: CatalogProduct) => number | null> = Symbol('oldPrice')
