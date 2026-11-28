<script setup lang="ts">
const SLOWDOWN_BELOW_MAX = 10

const { range } = useSettings()
const live = useLiveActivityStore()
let timer: ReturnType<typeof setTimeout> | undefined

function change(current: number, max: number): number {
  const r = Math.random()
  const [one, two, five] =
    current < max - SLOWDOWN_BELOW_MAX ? ([0.45, 0.8, 0.9] as const) : ([0.3, 0.45, 0.5] as const)
  if (r < one) {
    return 1
  }
  if (r < two) {
    return 2
  }
  return r < five ? 5 : -2
}

function next(current: number): number {
  const [min, max] = range('home.checkouts')!
  const value = current + change(current, max)
  const stepped = value > max ? current - 2 : value < min ? current + 1 : value
  return Math.min(max, Math.max(min, stepped))
}

function schedule() {
  timer = setTimeout(
    () => {
      live.checkouts = next(live.checkouts ?? range('home.checkouts')![0])
      schedule()
    },
    randomInt(7000, 10_000)
  )
}

const [checkoutsMin, checkoutsMax] = range('home.checkouts')!
live.checkouts ??= randomInt(checkoutsMin, Math.min(checkoutsMax, checkoutsMin + 5))

onMounted(schedule)
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="live-checkouts">
    <span class="live-checkouts-text">
      Зараз оформлюють замовлення
      <strong class="live-checkouts-text__count">{{ live.checkouts }}</strong>
      чол.
    </span>
    <span
      class="live-checkouts__dot"
      aria-hidden="true"
    />
  </div>
</template>

<style scoped>
.live-checkouts {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 6px 9px;
  background: var(--color-bg);
  border: 1px solid color-mix(in srgb, var(--color-success) 55%, transparent);
  border-radius: 8px;
  color: var(--color-text);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.25;
}

.live-checkouts-text__count {
  display: inline-block;
  min-width: 3ch;
  text-align: center;
}

.live-checkouts__dot {
  flex: 0 0 8px;
  width: 8px;
  height: 8px;
  background: var(--color-success);
  border-radius: 50%;
  animation: live-checkouts-blink 1.6s ease-in-out infinite;
}

@keyframes live-checkouts-blink {
  0%,
  100% {
    opacity: 1;
  }

  50% {
    opacity: 0.35;
  }
}

@media (prefers-reduced-motion: reduce) {
  .live-checkouts__dot {
    animation: none;
  }
}
</style>
