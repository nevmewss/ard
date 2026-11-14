<script setup lang="ts">
const { prize } = defineProps<{ prize: string }>()
const emit = defineEmits<{ spin: []; done: [] }>()

const STEP_MS = 85
const SLOW_MS = [95, 110, 125, 145, 170, 200, 240, 290, 350, 420]
const FLIP_MS = 250
const GIFT_AFTER_MS = 900
const CALM_MS = 300
const RING: [row: number, column: number][] = [
  [1, 1],
  [1, 2],
  [1, 3],
  [1, 4],
  [2, 4],
  [3, 4],
  [4, 4],
  [4, 3],
  [4, 2],
  [4, 1],
  [3, 1],
  [2, 1],
]
const PRIZES = [
  { kind: '5', small: '', label: '5 МЛ' },
  { kind: '10', small: '', label: '10 МЛ' },
  { kind: 'sale', small: '', label: '-10%' },
  { kind: 'ship', small: 'БЕЗКОШТОВНА', label: 'ДОСТАВКА' },
]
const tiles = RING.map(([row, column], index) => ({ row, column, ...PRIZES[index % PRIZES.length]! }))

const lit = ref(-1)
const won = ref(-1)
const isBottleShown = ref(false)
const stopped = ref(false)
let position = 0
let timer: ReturnType<typeof setTimeout> | undefined
let flipTimer: ReturnType<typeof setTimeout> | undefined

function run() {
  if (document.hidden) {
    timer = setTimeout(run, 500)
    return
  }
  position = (position + 1) % tiles.length
  lit.value = position
  timer = setTimeout(run, STEP_MS)
}

function open(calm: boolean) {
  lit.value = -1
  won.value = position
  flipTimer = setTimeout(
    () => {
      isBottleShown.value = true
    },
    calm ? 0 : FLIP_MS
  )
  timer = setTimeout(() => emit('done'), calm ? CALM_MS : GIFT_AFTER_MS)
}

function stop() {
  if (stopped.value) {
    return
  }
  stopped.value = true
  clearTimeout(timer)
  emit('spin')
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    open(true)
    return
  }
  let steps = 0
  const slow = () => {
    position = (position + 1) % tiles.length
    lit.value = position
    if (steps < SLOW_MS.length || tiles[position]!.kind !== prize) {
      timer = setTimeout(slow, SLOW_MS[Math.min(steps, SLOW_MS.length - 1)])
      steps++
      return
    }
    open(false)
  }
  slow()
}

onMounted(run)
onBeforeUnmount(() => {
  clearTimeout(timer)
  clearTimeout(flipTimer)
})
</script>

<template>
  <div class="game-stop">
    <h2 class="game-stop__title">Зупини вогник</h2>
    <p class="game-stop__hint">Натисніть СТОП, і вогник відкриє подарунок</p>
    <div class="game-stop-tiles">
      <div class="game-stop-tiles-center">
        <svg
          class="game-stop-tiles-center__icon"
          viewBox="0 0 64 64"
          aria-hidden="true"
          focusable="false"
        >
          <circle
            cx="32"
            cy="32"
            r="32"
            fill="#fff0f0"
          />
          <rect
            x="15"
            y="29"
            width="34"
            height="22"
            rx="3"
            fill="#d60000"
          />
          <rect
            x="12"
            y="21"
            width="40"
            height="10"
            rx="3"
            fill="#ff3b3b"
          />
          <rect
            x="29"
            y="21"
            width="6"
            height="30"
            fill="#fff"
          />
          <path
            d="M32 21c-3-8-12-9-12-3 0 3 6 4 12 3zm0 0c3-8 12-9 12-3 0 3-6 4-12 3z"
            fill="none"
            stroke="#d60000"
            stroke-width="3"
            stroke-linejoin="round"
          />
        </svg>
        <button
          type="button"
          class="game-stop-tiles-center__stop"
          :disabled="stopped"
          @click="stop"
        >
          СТОП
        </button>
      </div>
      <div
        v-for="(tile, index) in tiles"
        :key="index"
        :class="['game-stop-tiles-tile', { prize: tile.kind === prize, lit: index === lit, won: index === won }]"
        :style="{ gridRow: tile.row, gridColumn: tile.column }"
        aria-hidden="true"
      >
        <span
          v-if="index === won && isBottleShown"
          class="game-stop-tiles-tile__won"
        >
          <PrizeBottle
            class="game-stop-tiles-tile__bottle"
            :volume="prize"
          />
          {{ prize }} мл
        </span>
        <span
          v-else
          class="game-stop-tiles-tile__prize"
        >
          <small
            v-if="tile.small"
            class="game-stop-tiles-tile__small"
          >
            {{ tile.small }}
          </small>
          {{ tile.label }}
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.game-stop {
  font-family: Arial, sans-serif;
  text-align: center;
}

.game-stop__title {
  margin: 0;
  color: #0c0c0c;
  font-family: var(--font-body);
  font-size: 20px;
  font-weight: 800;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.game-stop__hint {
  margin: 4px 0 14px;
  color: #6b6b6b;
  font-size: 14px;
  font-weight: 700;
}

.game-stop-tiles {
  display: grid;
  grid-template-rows: repeat(4, minmax(0, 1fr));
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  width: 100%;
  max-width: 340px;
  aspect-ratio: 1 / 1;
  margin: 0 auto;
}

.game-stop-tiles-center {
  display: flex;
  flex-direction: column;
  grid-row: 2 / 4;
  grid-column: 2 / 4;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.game-stop-tiles-center__icon {
  display: block;
  width: 64px;
  height: 64px;
}

.game-stop-tiles-center__stop {
  width: 100%;
  min-height: 44px;
  padding: 10px 12px;
  background: #0c0c0c;
  border: 0;
  border-radius: 8px;
  outline: 1px solid #fff;
  outline-offset: -4px;
  color: #fff;
  font:
    800 15px/1.2 Arial,
    sans-serif;
  letter-spacing: 0.06em;
  cursor: pointer;
  animation: game-stop-blink 1.8s ease-in-out infinite;
}

.game-stop-tiles-center__stop:disabled {
  background: #8d8d8d;
  cursor: default;
  animation: none;
}

.game-stop-tiles-center__stop:focus-visible {
  outline: 2px solid #d60000;
  outline-offset: 2px;
}

.game-stop-tiles-tile {
  display: flex;
  align-items: center;
  justify-content: center;
  background: #fafafa;
  border: 2px solid #ececec;
  border-radius: 12px;
  color: #9a9a9a;
  font-size: 15px;
  font-weight: 900;
  line-height: 1.05;
  text-align: center;
  transition:
    background-color 0.08s,
    border-color 0.08s,
    color 0.08s,
    transform 0.08s;
}

.game-stop-tiles-tile.prize {
  background: #fff6f6;
  border-color: #ffd6d9;
  color: #d60000;
}

.game-stop-tiles-tile.lit {
  background: #e5242a;
  border-color: #e5242a;
  box-shadow: 0 0 18px rgba(229, 36, 42, 0.55);
  color: #fff;
  transform: scale(1.06);
}

.game-stop-tiles-tile.won {
  background: #fff0f0;
  border-color: #e5242a;
  box-shadow: 0 0 22px rgba(229, 36, 42, 0.6);
  color: #e5242a;
  transform: scale(1.1);
  animation: game-stop-flip 0.5s ease-in-out;
}

.game-stop-tiles-tile__prize {
  display: flex;
  flex-direction: column;
  align-items: center;
  letter-spacing: 0.02em;
  white-space: nowrap;
}

.game-stop-tiles-tile__small {
  font-size: 8px;
  font-weight: 800;
  letter-spacing: 0;
}

.game-stop-tiles-tile__won {
  display: flex;
  flex-direction: column;
  align-items: center;
  font-size: 13px;
  line-height: 1;
}

.game-stop-tiles-tile__bottle {
  width: 34px;
  height: 34px;
  margin-bottom: 2px;
}

@keyframes game-stop-flip {
  0% {
    transform: rotateY(0) scale(1.06);
  }

  50% {
    transform: rotateY(90deg) scale(1.1);
  }

  100% {
    transform: rotateY(0) scale(1.1);
  }
}

@keyframes game-stop-blink {
  0%,
  100% {
    background-color: #0c0c0c;
  }

  50% {
    background-color: #4a4a4a;
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-stop-tiles-center__stop,
  .game-stop-tiles-tile.won {
    animation: none;
  }
}
</style>
