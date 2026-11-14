<script setup lang="ts">
const emit = defineEmits<{ spin: []; done: [] }>()

const CELL_PX = 96
const ROUNDS = 6
const PRIZE_AT = 2
const REST_AT = [2, 0, 3]
const SYMBOLS = ['bottle10', 'sale10', 'bottle5', 'ship', 'star', 'bottle5', 'sale5', 'heart'] as const
const TEXTS: Partial<Record<(typeof SYMBOLS)[number], string>> = {
  sale10: '-10%',
  star: '★',
  sale5: '-5%',
  heart: '♥',
}
const cells = Array.from({ length: ROUNDS + 1 }, () => SYMBOLS).flat()
const endY = -(ROUNDS * SYMBOLS.length + PRIZE_AT) * CELL_PX

const spinning = ref(false)
const won = ref(false)
const reels = ref(REST_AT.map(at => ({ y: -at * CELL_PX, ms: 0 })))
let timer: ReturnType<typeof setTimeout> | undefined

function start() {
  if (spinning.value) {
    return
  }
  spinning.value = true
  emit('spin')
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  reels.value = reels.value.map((_, index) => ({ y: endY, ms: calm ? 10 : 1400 + index * 650 }))
  const total = calm ? 100 : 1400 + (reels.value.length - 1) * 650 + 150
  timer = setTimeout(() => {
    won.value = true
    timer = setTimeout(() => emit('done'), calm ? 200 : 500)
  }, total)
}

onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div :class="['game-slot', { won }]">
    <h2 class="game-slot__title">Слот</h2>
    <p class="game-slot__hint">Натисніть КРУТИТИ. Три флакони поспіль - подарунок ваш</p>
    <div
      class="game-slot-reels"
      aria-hidden="true"
    >
      <div
        v-for="(reel, reelIndex) in reels"
        :key="reelIndex"
        class="game-slot-reels-reel"
      >
        <div
          class="game-slot-reels-reel__strip"
          :style="{
            transform: `translateY(${reel.y}px)`,
            transition: reel.ms ? `transform ${reel.ms}ms cubic-bezier(.15,.75,.25,1)` : undefined,
          }"
        >
          <div
            v-for="(symbol, index) in cells"
            :key="index"
            class="game-slot-reels-reel__cell"
          >
            <svg
              v-if="symbol === 'bottle5' || symbol === 'bottle10'"
              class="game-slot-reels-reel__bottle"
              viewBox="0 0 90 110"
              focusable="false"
            >
              <rect
                x="33"
                y="2"
                width="24"
                height="20"
                rx="4"
                fill="#0c0c0c"
              />
              <rect
                x="38"
                y="22"
                width="14"
                height="10"
                fill="#b8b0a4"
              />
              <rect
                x="12"
                y="32"
                width="66"
                height="74"
                rx="16"
                fill="#f3e3c4"
                stroke="#0c0c0c"
                stroke-width="3"
              />
              <rect
                x="22"
                y="44"
                width="8"
                height="46"
                rx="4"
                fill="#fff"
                opacity=".7"
              />
              <rect
                x="30"
                y="60"
                width="40"
                height="22"
                rx="4"
                fill="#0c0c0c"
              />
              <text
                x="50"
                y="76"
                text-anchor="middle"
                font-family="Arial"
                font-size="13"
                font-weight="900"
                fill="#fff"
              >
                {{ symbol === 'bottle5' ? '5 ml' : '10 ml' }}
              </text>
            </svg>
            <b
              v-else-if="symbol === 'ship'"
              class="game-slot-reels-reel__ship"
            >
              БЕЗКОШТОВНА
              <br />
              ДОСТАВКА
            </b>
            <b
              v-else
              class="game-slot-reels-reel__text"
            >
              {{ TEXTS[symbol] }}
            </b>
          </div>
        </div>
      </div>
    </div>
    <button
      type="button"
      class="game-slot__spin"
      :disabled="spinning"
      @click="start"
    >
      КРУТИТИ
    </button>
  </div>
</template>

<style scoped>
.game-slot {
  font-family: Arial, sans-serif;
  text-align: center;
}

.game-slot__title {
  margin: 0;
  color: #0c0c0c;
  font-family: var(--font-body);
  font-size: 20px;
  font-weight: 800;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.game-slot__hint {
  margin: 4px 0 14px;
  color: #6b6b6b;
  font-size: 14px;
  font-weight: 700;
}

.game-slot-reels {
  display: flex;
  justify-content: center;
  gap: 10px;
  max-width: 340px;
  margin: 0 auto 14px;
  padding: 12px;
  background: #0c0c0c;
  border-radius: 14px;
}

.game-slot-reels-reel {
  position: relative;
  width: 84px;
  height: 96px;
  overflow: hidden;
  background: #fff;
  border-radius: 10px;
  box-shadow:
    inset 0 10px 14px rgba(0, 0, 0, 0.18),
    inset 0 -10px 14px rgba(0, 0, 0, 0.18);
}

.game-slot.won .game-slot-reels-reel {
  box-shadow:
    inset 0 0 0 3px #e5242a,
    inset 0 10px 14px rgba(0, 0, 0, 0.12),
    inset 0 -10px 14px rgba(0, 0, 0, 0.12);
}

.game-slot-reels-reel__strip {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  will-change: transform;
}

.game-slot-reels-reel__cell {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 96px;
  color: #0c0c0c;
  font-size: 20px;
  font-weight: 900;
  line-height: 1;
}

.game-slot-reels-reel__bottle {
  width: 44px;
  height: 52px;
}

.game-slot-reels-reel__text {
  font-weight: 700;
}

.game-slot-reels-reel__ship {
  display: block;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0;
  line-height: 1.15;
  text-align: center;
}

.game-slot__spin {
  min-width: 170px;
  min-height: 44px;
  padding: 10px 12px;
  background: #0c0c0c;
  border: 0;
  border-radius: 8px;
  color: #fff;
  font:
    800 15px/1.2 Arial,
    sans-serif;
  letter-spacing: 0.06em;
  cursor: pointer;
  animation: game-slot-blink 1.8s ease-in-out infinite;
}

.game-slot__spin:disabled {
  background: #8d8d8d;
  cursor: default;
  animation: none;
}

@keyframes game-slot-blink {
  0%,
  100% {
    background-color: #0c0c0c;
  }

  50% {
    background-color: #4a4a4a;
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-slot__spin {
    animation: none;
  }
}
</style>
