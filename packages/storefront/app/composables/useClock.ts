const TICK_MS = 1000
const now = ref(0)
let started = false

export function useClock() {
  onMounted(() => {
    if (started) {
      return
    }
    started = true
    now.value = Date.now()
    setInterval(() => {
      now.value = Date.now()
    }, TICK_MS)
  })
  return readonly(now)
}
