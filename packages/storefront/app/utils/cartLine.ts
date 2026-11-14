import type { CatalogProduct } from '@limans/contracts/catalog'
import type { CartItem } from '@limans/domain/stock'

export type CartLine = CartItem & { price?: number; sale?: true }

export type LinePromo = { price: number; sale: true }

export const promoPriceKey: InjectionKey<(product: CatalogProduct) => LinePromo | null> = Symbol('promoPrice')
