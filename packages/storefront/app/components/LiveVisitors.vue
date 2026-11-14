<script setup lang="ts">
const CHANGES = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7, 8, 10]
const EVERY_MS = 10_000
const SWAP_MS = 220
const MIN_JUMP = 100

const { range } = useSettings()
const { liveVisitors } = useSiteConfig()
const live = useLiveActivityStore()
const isChanging = ref(false)
let timer: ReturnType<typeof setInterval> | undefined

function jump(current: number, min: number, max: number): number {
  const gap = Math.min(MIN_JUMP, Math.floor((max - min) / 2))
  const below = Math.max(0, current - gap - min + 1)
  const above = Math.max(0, max - (current + gap) + 1)
  if (below + above === 0) {
    return current
  }
  const pick = randomInt(0, below + above - 1)
  return pick < below ? min + pick : current + gap + (pick - below)
}

function next(current: number): number {
  const [min, max] = range('home.visitors')!
  if (liveVisitors.jumps) {
    return jump(current, min, max)
  }
  let change = CHANGES[randomInt(0, CHANGES.length - 1)] ?? 1
  if (current + change > max) {
    change = -randomInt(1, 7)
  }
  if (current + change < min) {
    change = randomInt(1, 7)
  }
  return Math.min(max, Math.max(min, current + change))
}

live.visitors ??= randomInt(...range('home.visitors')!)

function step() {
  const value = next(live.visitors ?? range('home.visitors')![0])
  isChanging.value = true
  setTimeout(() => {
    live.visitors = value
    isChanging.value = false
  }, SWAP_MS)
}

onMounted(() => {
  timer = setInterval(step, EVERY_MS)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="live-visitors">
    <span
      class="live-visitors__dot"
      aria-hidden="true"
    />
    <span class="live-visitors-text">
      {{ liveVisitors.label }}
      <strong :class="['live-visitors-text__count', { changing: isChanging }]">{{ live.visitors }}</strong>
      {{ liveVisitors.unit }}
    </span>
  </div>
</template>

<style scoped>
.live-visitors {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 14px;
  background: color-mix(in srgb, var(--color-success) 3%, var(--color-bg));
  border: 1px solid color-mix(in srgb, var(--color-success) 35%, transparent);
  border-radius: 10px;
  box-shadow:
    0 4px 15px rgba(0, 0, 0, 0.05),
    inset 0 0 0 1px rgba(255, 255, 255, 0.7);
  font-size: 14px;
  line-height: 1.3;
}

.live-visitors__dot {
  flex: 0 0 10px;
  width: 10px;
  height: 10px;
  background: var(--color-success);
  border-radius: 50%;
  animation: live-visitors-pulse 1.8s infinite;
}

.live-visitors-text {
  color: var(--color-text);
  font-weight: 500;
}

.live-visitors-text__count {
  display: inline-block;
  min-width: 4ch;
  color: var(--color-success);
  font-size: 16px;
  font-weight: 700;
  text-align: center;
  transition:
    transform 0.25s ease,
    opacity 0.25s ease;
}

.live-visitors-text__count.changing {
  opacity: 0.45;
  transform: translateY(-3px);
}

@keyframes live-visitors-pulse {
  0% {
    box-shadow: 0 0 0 0 color-mix(in srgb, var(--color-success) 50%, transparent);
    opacity: 1;
  }

  50% {
    box-shadow: 0 0 0 7px transparent;
    opacity: 0.75;
  }

  100% {
    box-shadow: 0 0 0 0 transparent;
    opacity: 1;
  }
}

@media (max-width: 480px) {
  .live-visitors {
    padding: 8px 11px;
    font-size: 13px;
  }

  .live-visitors-text__count {
    font-size: 15px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .live-visitors__dot {
    animation: none;
  }
}
</style>
