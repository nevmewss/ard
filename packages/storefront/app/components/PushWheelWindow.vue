<script setup lang="ts">
const WHEEL_PRIZES = [
  { kind: '5', label: '5 мл' },
  { kind: '10', label: '10 мл' },
  { kind: '5', label: '5 мл' },
  { kind: '10', label: '10 мл' },
  { kind: '5', label: '5 мл' },
]

const store = usePushOfferStore()
const { spinWheel } = usePushOffer()
const card = useTemplateRef('card')
const prize = ref('')
const spinning = ref(false)
const stars = Array.from({ length: 16 }, (_, index) => ({
  left: `${(index * 37 + 8) % 100}%`,
  size: `${14 + ((index * 7) % 14)}px`,
  delay: `${-((index * 13) % 9) * 0.6}s`,
  duration: `${4 + ((index * 5) % 5)}s`,
}))
let focusedBefore: HTMLElement | null = null

function close() {
  if (!spinning.value) {
    store.popup = null
  }
}

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    close()
  }
}

async function onSpin() {
  spinning.value = true
  const wheelMl = await spinWheel()
  if (wheelMl === null) {
    spinning.value = false
    close()
    return
  }
  prize.value = String(wheelMl)
}

function onDone() {
  store.popup = 'gift'
}

onMounted(() => {
  focusedBefore = document.activeElement as HTMLElement | null
  document.addEventListener('keydown', closeOnEscape)
  card.value?.focus({ preventScroll: true })
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', closeOnEscape)
  focusedBefore?.focus({ preventScroll: true })
})
</script>

<template>
  <div class="push-wheel-window">
    <div
      class="push-wheel-window__backdrop"
      @click="close"
    />
    <div
      class="push-wheel-window-stars"
      aria-hidden="true"
    >
      <span
        v-for="(star, index) in stars"
        :key="index"
        class="push-wheel-window-stars__star"
        :style="{
          left: star.left,
          fontSize: star.size,
          animationDelay: star.delay,
          animationDuration: star.duration,
        }"
      >
        ★
      </span>
    </div>
    <div
      ref="card"
      class="push-wheel-window-card"
      role="dialog"
      aria-modal="true"
      aria-label="Барабан призів"
      tabindex="-1"
    >
      <button
        v-if="!spinning"
        type="button"
        class="push-wheel-window-card__close"
        aria-label="Закрити"
        @click="close"
      >
        <svg
          viewBox="0 0 16 16"
          width="16"
          height="16"
          aria-hidden="true"
        >
          <path
            d="M3 3l10 10M13 3L3 13"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          />
        </svg>
      </button>
      <div class="game-shell">
        <GameWheelAnimal
          :prize="prize"
          :prizes="WHEEL_PRIZES"
          @spin="onSpin"
          @done="onDone"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.push-wheel-window {
  position: fixed;
  inset: 0;
  z-index: 340;
  display: flex;
  padding: 12px;
  overflow-y: auto;
}

.push-wheel-window__backdrop {
  position: absolute;
  inset: 0;
  background: var(--color-backdrop);
}

.push-wheel-window-stars {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.push-wheel-window-stars__star {
  position: absolute;
  top: -40px;
  color: var(--color-gift-accent);
  line-height: 1;
  animation: push-wheel-window-fall linear infinite;
}

.push-wheel-window-card {
  position: relative;
  width: 100%;
  max-width: 400px;
  margin: auto;
  padding: 44px 16px 18px;
  background: var(--color-bg);
  border: 2px solid var(--color-gift-line);
  border-radius: 20px;
  outline: none;
  box-shadow: var(--shadow-floating);
  text-align: center;
}

/* the sites style .game-shell as the on-page game block, here the card is the block; the wheel keeps the colours the site sets on it */
.push-wheel-window-card :deep(.game-shell) {
  max-width: none;
  margin: 0;
  padding: 0;
  background: none;
  border: 0;
  border-radius: 0 !important;
  box-shadow: none;
}

.push-wheel-window-card__close {
  position: absolute;
  top: 10px;
  right: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  background: var(--color-bg-soft);
  border: 0;
  border-radius: 50%;
  color: var(--color-text);
  cursor: pointer;
}

@keyframes push-wheel-window-fall {
  from {
    transform: translateY(0) rotate(0deg);
  }

  to {
    transform: translateY(calc(100dvh + 80px)) rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .push-wheel-window-stars {
    display: none;
  }
}
</style>
