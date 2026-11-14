import type { CatalogProduct } from '@limans/contracts/catalog'

type OrderedEntry = [value: number, nextStepAt: number]

const STORAGE_KEY = 'ordered'
const FLUSH_EVERY_MS = 5000
const MAX_CATCH_UP_STEPS = 300

let entries: Record<string, OrderedEntry> | null = null
const used = new Set<number>()
let dirty = false
let lastFlushAt = -Infinity
let flushTimer: ReturnType<typeof setTimeout> | undefined

function isEntry(value: unknown): value is OrderedEntry {
  return Array.isArray(value) && value.length === 2 && value.every(Number.isFinite)
}

function readEntries(): Record<string, OrderedEntry> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (typeof saved !== 'object' || saved === null || Array.isArray(saved)) {
      return {}
    }
    return Object.fromEntries(
      Object.entries(saved).filter((entry): entry is [string, OrderedEntry] => isEntry(entry[1]))
    )
  } catch {
    return {}
  }
}

function flush() {
  clearTimeout(flushTimer)
  flushTimer = undefined
  if (!dirty) {
    return
  }
  dirty = false
  lastFlushAt = Date.now()
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
  } catch {
    return
  }
}

function touch() {
  dirty = true
  if (flushTimer) {
    return
  }
  const wait = lastFlushAt + FLUSH_EVERY_MS - Date.now()
  if (wait <= 0) {
    flush()
  } else {
    flushTimer = setTimeout(flush, wait)
  }
}

function loadedEntries(): Record<string, OrderedEntry> {
  if (!entries) {
    entries = readEntries()
    for (const [value] of Object.values(entries)) {
      used.add(value)
    }
    window.addEventListener('pagehide', flush)
  }
  return entries
}

function stepDelay(): number {
  return randomInt(10_000, 15_000)
}

function uniqueStart([low, high]: [number, number]): number {
  let value = randomInt(low, high)
  for (let tries = 0; tries <= high - low && used.has(value); tries++) {
    value = value === high ? low : value + 1
  }
  used.add(value)
  return value
}

function advance(entry: OrderedEntry, now: number): boolean {
  let steps = 0
  while (now >= entry[1] && steps < MAX_CATCH_UP_STEPS) {
    entry[0] += randomInt(1, 3)
    entry[1] += stepDelay()
    steps++
  }
  if (steps === MAX_CATCH_UP_STEPS) {
    entry[1] = now + stepDelay()
  }
  return steps > 0
}

export function useOrderedCount(product: () => CatalogProduct) {
  const { range } = useSettings()
  const clock = useClock()
  const count = ref<number | null>(null)

  function update() {
    const all = loadedEntries()
    const { sku, isTop } = product()
    const now = Date.now()
    const bounds = range(isTop ? 'card.orderedTop' : 'card.orderedRegular')
    let entry = all[sku]
    if (entry && bounds && (entry[0] < bounds[0] || entry[0] > bounds[1] + (bounds[1] - bounds[0]))) {
      entry = undefined
    }
    if (!entry) {
      if (!bounds) {
        return
      }
      entry = [uniqueStart(bounds), now + stepDelay()]
      all[sku] = entry
      touch()
    } else if (advance(entry, now)) {
      touch()
    }
    count.value = entry[0]
  }

  onMounted(update)
  watch(() => product().sku, update)
  watch(clock, update)

  return count
}
