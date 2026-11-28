import type { CartLine } from '../utils/cartLine'

export const useCartStore = defineStore('cart', () => {
  const items = ref<CartLine[]>([])
  const short = ref<Record<string, number>>({})
  const gone = ref<string[]>([])
  const isOpen = ref(false)

  return { items, short, gone, isOpen }
})
