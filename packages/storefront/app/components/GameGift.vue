<script setup lang="ts">
// text, note and button replace the bottle wording for a push discount or free delivery
const {
  prize,
  stored,
  text = '',
  note = 'Аромат підбирає склад',
  button = 'До кошика',
} = defineProps<{ prize: string; stored: boolean; text?: string; note?: string; button?: string }>()
const emit = defineEmits<{ close: []; toCart: [] }>()
const card = useTemplateRef('card')
const canvas = useTemplateRef('canvas')
let stopConfetti: () => void = () => undefined

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    emit('close')
  }
}

onMounted(() => {
  document.addEventListener('keydown', closeOnEscape)
  card.value?.focus({ preventScroll: true })
  if (stored && canvas.value && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    stopConfetti = confetti(canvas.value)
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', closeOnEscape)
  stopConfetti()
})
</script>

<template>
  <div class="game-gift">
    <div
      class="game-gift__backdrop"
      @click="emit('close')"
    />
    <div
      ref="card"
      class="game-gift-card"
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-gift-text"
      tabindex="-1"
    >
      <button
        type="button"
        class="game-gift-card__close"
        aria-label="Закрити"
        @click="emit('close')"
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
      <svg
        class="game-gift-card__icon"
        viewBox="0 0 64 64"
        aria-hidden="true"
        focusable="false"
      >
        <circle
          class="game-gift-card__icon-back"
          cx="32"
          cy="32"
          r="32"
        />
        <rect
          class="game-gift-card__icon-box"
          x="15"
          y="29"
          width="34"
          height="22"
          rx="3"
        />
        <rect
          class="game-gift-card__icon-lid"
          x="12"
          y="21"
          width="40"
          height="10"
          rx="3"
        />
        <rect
          x="29"
          y="21"
          width="6"
          height="30"
          fill="#fff"
        />
        <path
          class="game-gift-card__icon-bow"
          d="M32 21c-3-8-12-9-12-3 0 3 6 4 12 3zm0 0c3-8 12-9 12-3 0 3-6 4-12 3z"
        />
      </svg>
      <p
        id="game-gift-text"
        class="game-gift-card__text"
      >
        <template v-if="stored">
          <span class="game-gift-card__title">Вітаємо!</span>
          {{ text || `Флакон ${prize} мл за 1 грн - ваш подарунок до замовлення` }}
        </template>
        <template v-else>Не вдалося додати подарунок у кошик. Спробуйте оновити сторінку</template>
      </p>
      <template v-if="stored">
        <p
          v-if="note"
          class="game-gift-card__note"
        >
          {{ note }}
        </p>
        <button
          type="button"
          class="game-gift-card__to-cart"
          @click="emit('toCart')"
        >
          {{ button }}
        </button>
      </template>
    </div>
    <canvas
      ref="canvas"
      class="game-gift__confetti"
    />
  </div>
</template>

<style scoped>
.game-gift {
  position: fixed;
  inset: 0;
  z-index: 350;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.game-gift__backdrop {
  position: absolute;
  inset: 0;
  background: var(--color-backdrop);
  animation: game-gift-fade 0.25s ease-out;
}

.game-gift-card {
  position: relative;
  width: 100%;
  max-width: 340px;
  padding: 30px 22px 22px;
  background: var(--color-gift-bg);
  border: 2px solid var(--color-gift-line);
  border-radius: 20px;
  outline: none;
  box-shadow: var(--shadow-floating);
  text-align: center;
  animation: game-gift-pop 0.6s ease-out both;
}

.game-gift-card__close {
  position: absolute;
  top: 10px;
  right: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  background: var(--color-gift-close);
  border: 0;
  border-radius: 50%;
  color: var(--color-gift-text);
  cursor: pointer;
}

.game-gift-card__icon {
  display: block;
  width: 72px;
  height: 72px;
  margin: 0 auto 12px;
}

.game-gift-card__icon-back {
  fill: color-mix(in srgb, var(--color-gift-accent) 8%, var(--color-gift-bg));
}

.game-gift-card__icon-box {
  fill: var(--color-gift-accent);
}

.game-gift-card__icon-lid {
  fill: color-mix(in srgb, var(--color-gift-accent) 75%, var(--color-gift-bg));
}

.game-gift-card__icon-bow {
  fill: none;
  stroke: var(--color-gift-accent);
  stroke-width: 3;
  stroke-linejoin: round;
}

.game-gift-card__text {
  margin: 0;
  color: var(--color-gift-text);
  font-size: 18px;
  font-weight: 800;
  line-height: 1.35;
}

.game-gift-card__title {
  display: block;
  margin-bottom: 6px;
  color: var(--color-gift-accent);
  font-size: 30px;
  font-weight: 900;
  line-height: 1.1;
}

.game-gift-card__note {
  margin: 8px 0 0;
  color: var(--color-gift-muted);
  font-size: 13px;
}

.game-gift-card__to-cart {
  display: block;
  width: 100%;
  min-height: 48px;
  margin-top: 18px;
  padding: 12px 20px;
  background: var(--color-action);
  border: 0;
  border-radius: 10px;
  outline: 1px solid var(--color-action-line);
  outline-offset: -4px;
  color: var(--color-action-text);
  font: 800 16px/1.2 var(--font-body);
  letter-spacing: 0.04em;
  cursor: pointer;
}

.game-gift__confetti {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

@keyframes game-gift-fade {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}

@keyframes game-gift-pop {
  0% {
    opacity: 0;
    transform: scale(0.5);
  }

  55% {
    opacity: 1;
    transform: scale(1.08);
  }

  78% {
    transform: scale(0.97);
  }

  100% {
    opacity: 1;
    transform: scale(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-gift__backdrop,
  .game-gift-card {
    animation: none;
  }
}
</style>
