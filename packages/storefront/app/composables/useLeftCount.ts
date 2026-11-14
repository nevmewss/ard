import type { CatalogProduct } from '@limans/contracts/catalog'
import { leftAdvance, leftResume, leftStart, type LeftState } from '@limans/domain/stock-left'

function isLeftState(value: unknown): value is LeftState {
  const state = value as LeftState | null
  return typeof state?.start === 'number' && typeof state.current === 'number' && typeof state.nextStepAt === 'number'
}

function readState(sku: string): LeftState | null {
  try {
    const state: unknown = JSON.parse(localStorage.getItem(`stock-left:${sku}`) ?? 'null')
    return isLeftState(state) ? state : null
  } catch {
    return null
  }
}

function saveState(sku: string, state: LeftState): boolean {
  try {
    localStorage.setItem(`stock-left:${sku}`, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

let lastVisibleStepAt = 0
let observer: IntersectionObserver | null = null
const visibility = new WeakMap<Element, boolean>()

function observe(el: Element) {
  observer ??= new IntersectionObserver(entries => {
    for (const entry of entries) {
      visibility.set(entry.target, entry.isIntersecting)
    }
  })
  observer.observe(el)
}

export function useLeftCount(product: () => CatalogProduct, card: { readonly value: HTMLElement | null }) {
  const { range } = useSettings()
  const clock = useClock()
  const state = ref<LeftState | null>(null)

  function load() {
    const { sku, isTop } = product()
    const bounds = range(isTop ? 'card.leftTop' : 'card.leftRegular')
    const saved = readState(sku)
    const stored = saved && bounds && saved.start >= bounds[0] && saved.start <= bounds[1] ? saved : null
    const now = Date.now()
    const next = stored ? leftResume(stored, now, Math.random) : bounds ? leftStart(bounds, now, Math.random) : null
    state.value = next
    if (next && next !== stored) {
      saveState(sku, next)
    }
  }

  // A page restored from the back-forward cache keeps its components, so mount does not run again.
  function onPageShow(event: PageTransitionEvent) {
    if (event.persisted) {
      load()
    }
  }

  onMounted(() => {
    load()
    if (card.value) {
      observe(card.value)
    }
    window.addEventListener('pageshow', onPageShow)
  })
  onBeforeUnmount(() => {
    if (card.value) {
      observer?.unobserve(card.value)
    }
    window.removeEventListener('pageshow', onPageShow)
  })
  watch(() => product().sku, load)
  watch(clock, now => {
    if (!state.value) {
      return
    }
    const next = leftAdvance(state.value, now, Math.random)
    if (next === state.value) {
      return
    }
    const el = card.value
    if (!el || (visibility.get(el) ?? true)) {
      if (lastVisibleStepAt === now) {
        return
      }
      lastVisibleStepAt = now
    }
    state.value = next
    saveState(product().sku, next)
  })

  return computed(() => state.value?.current ?? null)
}
