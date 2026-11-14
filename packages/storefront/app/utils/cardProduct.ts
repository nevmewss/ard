import type { CatalogProduct } from '@limans/contracts/catalog'

export const cardProductKey: InjectionKey<ComputedRef<CatalogProduct>> = Symbol('cardProduct')
