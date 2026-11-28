import { isSaleRunning, openSaleWindow, saleSecondsLeft } from '@limans/domain/super-sale-timer'

// Same key as on the Tilda site, so a buyer's running timer carries over to the new site
const STORAGE_KEY = 'lux-parfum-sale-end-v3'
const TICK_MS = 1000

const endsAt = ref(0)
const now = ref(0)
let started = false

function readDeadline(): number | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw === null ? null : Number(raw)
  } catch {
    return null
  }
}

function writeDeadline(value: number) {
  try {
    localStorage.setItem(STORAGE_KEY, String(value))
  } catch {
    return
  }
}

export function startSuperSale() {
  const { number } = useSettings()
  const minutes = number('sale.timerMinutes')

  if (started || minutes === null) {
    return
  }
  started = true
  now.value = Date.now()
  const opened = openSaleWindow(readDeadline(), now.value, minutes)
  endsAt.value = opened.endsAt
  if (opened.fresh) {
    writeDeadline(opened.endsAt)
  }
  setInterval(() => {
    now.value = Date.now()
  }, TICK_MS)
}

export function useSuperSale() {
  const running = computed(() => endsAt.value > 0 && isSaleRunning(endsAt.value, now.value))
  const secondsLeft = computed(() => saleSecondsLeft(endsAt.value, now.value))
  const enabled = computed(() => endsAt.value > 0)

  return { running, secondsLeft, enabled }
}
