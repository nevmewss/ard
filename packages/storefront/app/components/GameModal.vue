<script setup lang="ts">
const { locked } = defineProps<{ locked: boolean }>()
const emit = defineEmits<{ close: [] }>()
const CONFETTI_REPEAT_MS = 3400
const card = useTemplateRef('card')
const canvas = useTemplateRef('canvas')
const stars = Array.from({ length: 16 }, (_, index) => ({
  left: `${(index * 37 + 8) % 100}%`,
  size: `${14 + ((index * 7) % 14)}px`,
  delay: `${-((index * 13) % 9) * 0.6}s`,
  duration: `${4 + ((index * 5) % 5)}s`,
}))
let stopConfetti: () => void = () => undefined
let repeat: ReturnType<typeof setInterval> | undefined
let focusedBefore: HTMLElement | null = null

function close() {
  if (!locked) {
    emit('close')
  }
}

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    close()
  }
}

function rain() {
  stopConfetti()
  if (canvas.value) {
    stopConfetti = confetti(canvas.value)
  }
}

onMounted(() => {
  focusedBefore = document.activeElement as HTMLElement | null
  document.addEventListener('keydown', closeOnEscape)
  card.value?.focus({ preventScroll: true })
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    rain()
    repeat = setInterval(rain, CONFETTI_REPEAT_MS)
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', closeOnEscape)
  clearInterval(repeat)
  stopConfetti()
  focusedBefore?.focus({ preventScroll: true })
})
</script>

<template>
  <div class="game-modal">
    <div
      class="game-modal__backdrop"
      @click="close"
    />
    <div
      class="game-modal-stars"
      aria-hidden="true"
    >
      <span
        v-for="(star, index) in stars"
        :key="index"
        class="game-modal-stars__star"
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
      class="game-modal-card"
      role="dialog"
      aria-modal="true"
      aria-label="Гра з подарунком"
      tabindex="-1"
    >
      <button
        v-if="!locked"
        type="button"
        class="game-modal-card__close"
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
      <p class="game-modal-card__offer">Індивідуальна пропозиція</p>
      <slot />
    </div>
    <canvas
      ref="canvas"
      class="game-modal__confetti"
    />
  </div>
</template>

<style scoped>
.game-modal {
  position: fixed;
  inset: 0;
  z-index: 340;
  display: flex;
  padding: 12px;
  overflow-y: auto;
}

.game-modal__backdrop {
  position: absolute;
  inset: 0;
  background: var(--color-backdrop);
  animation: game-modal-fade 0.25s ease-out;
}

.game-modal-stars {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.game-modal-stars__star {
  position: absolute;
  top: -40px;
  color: var(--color-gift-accent);
  line-height: 1;
  animation: game-modal-fall linear infinite;
}

.game-modal-card {
  position: relative;
  width: 100%;
  max-width: 420px;
  margin: auto;
  padding: 18px 14px 16px;
  background: var(--color-bg);
  border: 2px solid var(--color-gift-line);
  border-radius: 20px;
  outline: none;
  box-shadow: var(--shadow-floating);
  text-align: center;
  animation: game-modal-pop 0.5s ease-out;
}

/* the sites style .game-shell as the on-page game block, here the card is the block */
.game-modal-card__offer {
  min-height: 32px;
  margin: 0;
  padding: 0 40px;
  color: var(--color-accent);
  font-size: 16px;
  font-weight: 900;
  line-height: 1.25;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.game-modal-card :deep(.game-shell) {
  max-width: none;
  margin: 0;
  padding: 0;
  background: none;
  border: 0;
  border-radius: 0 !important;
  box-shadow: none;
}

.game-modal-card__close {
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

.game-modal__confetti {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

@keyframes game-modal-fade {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}

@keyframes game-modal-pop {
  from {
    opacity: 0;
    transform: scale(0.85);
  }

  to {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes game-modal-fall {
  from {
    transform: translateY(0) rotate(0deg);
  }

  to {
    transform: translateY(calc(100dvh + 80px)) rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-modal__backdrop,
  .game-modal-card {
    animation: none;
  }

  .game-modal-stars {
    display: none;
  }
}
</style>
