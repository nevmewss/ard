<script setup lang="ts">
type Prize = { kind: string; label: string }

const { prize, prizes = null } = defineProps<{ prize: string; prizes?: Prize[] | null }>()
const emit = defineEmits<{ spin: []; done: [] }>()

const DEFAULT_PRIZES: Prize[] = [
  { kind: 'ship', label: 'БЕЗКОШТОВНА ДОСТАВКА' },
  { kind: 'sale', label: '50% ЗНИЖКА' },
  { kind: '5', label: '5 МЛ' },
  { kind: '100', label: '100 МЛ' },
  { kind: '10', label: '10 МЛ' },
]
const PRIZES: Prize[] = prizes ?? DEFAULT_PRIZES
const TILES = [...PRIZES, ...PRIZES, ...PRIZES]
const TILE = 48
const GAP = 8
const STEP = TILE + GAP
const LOOP = PRIZES.length * STEP
const WINDOW = 260
const LOOP_MS = 1400
const SPEED = LOOP / LOOP_MS
const MIN_FLIGHT_MS = 2400
const REST_MS = 700
const HOLD = 0.8
const GIFT_DELAY_MS = 1100

function mod(value: number, by: number) {
  return ((value % by) + by) % by
}

function phaseOf(index: number) {
  return mod(WINDOW / 2 - (index * STEP + TILE / 2), LOOP)
}

const stage = ref<'idle' | 'flying' | 'won'>('idle')
const won = ref(-1)
const holding = ref(false)
const offset = ref(phaseOf(0))
const flight = ref(0)
const reelShift = computed(() => mod(offset.value, LOOP) - LOOP)
let frameId = 0
let timer: ReturnType<typeof setTimeout> | undefined
let reduceMotion = false
let startedAt = 0
let plannedAt = 0
let plannedShare = 0
let landAt = 0

function roll(now: number) {
  offset.value = now * SPEED
  frameId = requestAnimationFrame(roll)
}

function share(now: number) {
  if (won.value === -1) {
    return Math.min(HOLD, (now - startedAt) / MIN_FLIGHT_MS)
  }
  return Math.min(1, plannedShare + ((1 - plannedShare) * (now - plannedAt)) / (landAt - plannedAt))
}

function plan(now: number) {
  plannedShare = share(now)
  plannedAt = now
  won.value = PRIZES.findIndex(item => item.kind === prize)
  const earliest = Math.max(startedAt + MIN_FLIGHT_MS, now + REST_MS)
  landAt = earliest + mod(phaseOf(won.value) - mod(earliest * SPEED, LOOP), LOOP) / SPEED
}

function fly(now: number) {
  if (won.value === -1 && prize) {
    plan(now)
  }
  const done = share(now)
  holding.value = won.value === -1 && done === HOLD
  flight.value = done ** 1.4
  offset.value = now * SPEED
  if (done < 1) {
    frameId = requestAnimationFrame(fly)
    return
  }
  hit()
}

function hit() {
  stage.value = 'won'
  flight.value = 1
  offset.value = phaseOf(won.value)
  timer = setTimeout(() => emit('done'), GIFT_DELAY_MS)
}

function start() {
  if (stage.value !== 'idle') {
    return
  }
  cancelAnimationFrame(frameId)
  stage.value = 'flying'
  emit('spin')
  if (reduceMotion) {
    if (prize) {
      won.value = PRIZES.findIndex(item => item.kind === prize)
      hit()
    }
    return
  }
  startedAt = performance.now()
  frameId = requestAnimationFrame(fly)
}

watch(
  () => prize,
  () => {
    if (reduceMotion && stage.value === 'flying' && prize) {
      won.value = PRIZES.findIndex(item => item.kind === prize)
      hit()
    }
  }
)

onMounted(() => {
  reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!reduceMotion) {
    frameId = requestAnimationFrame(roll)
  }
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frameId)
  clearTimeout(timer)
})
</script>

<template>
  <p class="game-flight__title">Безкоштовні призи та подарунки</p>
  <p class="game-flight__hint">Натисніть ПОЧАТИ ГРУ - у який приз вріжеться літак, той і ваш</p>
  <div
    :class="['game-flight-sky', stage, { holding }]"
    :style="{ '--flight': flight, '--tile': `${TILE}px`, '--gap': `${GAP}px`, height: `${WINDOW}px` }"
  >
    <span
      class="game-flight-sky__route"
      aria-hidden="true"
    />
    <svg
      class="game-flight-sky__plane"
      viewBox="0 0 64 32"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 13 L1 3 h5 l9 10 z" />
      <path d="M26 13 l-7 -9 h5 l12 9 z" />
      <path
        d="M4 14 h42 c7 0 12 1.2 15 2.5 c-3 1.3 -8 2.5 -15 2.5 h-42 c-1.6 0 -2.4 -1 -2.4 -2.5 s0.8 -2.5 2.4 -2.5 z"
      />
      <path d="M24 19 l-8 11 h5 l14 -11 z" />
      <path d="M7 18 l-4 6 h4 l7 -6 z" />
      <g class="game-flight-sky__windows">
        <circle
          cx="52"
          cy="15.6"
          r="1.3"
        />
        <circle
          cx="46"
          cy="15.8"
          r="1"
        />
        <circle
          cx="41"
          cy="15.8"
          r="1"
        />
        <circle
          cx="36"
          cy="15.8"
          r="1"
        />
        <circle
          cx="31"
          cy="15.8"
          r="1"
        />
        <circle
          cx="18"
          cy="15.8"
          r="1"
        />
        <circle
          cx="13"
          cy="15.8"
          r="1"
        />
      </g>
    </svg>
    <span
      v-if="stage === 'won'"
      class="game-flight-sky__burst"
      aria-hidden="true"
    />
    <div class="game-flight-reel">
      <div
        class="game-flight-reel__track"
        :style="{ transform: `translateY(${reelShift}px)` }"
      >
        <span
          v-for="(tile, index) in TILES"
          :key="index"
          :class="[
            'game-flight-reel__prize',
            { long: tile.label.length > 10, won: stage === 'won' && tile.kind === prize },
          ]"
        >
          <PrizeBottle
            v-if="stage === 'won' && tile.kind === prize"
            class="game-flight-reel__bottle"
            :volume="prize"
          />
          {{ tile.label }}
        </span>
      </div>
    </div>
  </div>
  <button
    type="button"
    class="game-flight__start"
    :disabled="stage !== 'idle'"
    @click="start"
  >
    ПОЧАТИ ГРУ
  </button>
</template>

<style scoped>
.game-flight__title {
  margin: 0;
  color: var(--color-text);
  font-size: 19px;
  font-weight: 900;
  line-height: 1.2;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.game-flight__hint {
  margin: 6px 0 14px;
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 700;
}

.game-flight-sky {
  --reel: clamp(104px, 34%, 140px);
  --plane: 84px;

  position: relative;
  margin: 0 auto 16px;
  overflow: hidden;
}

.game-flight-sky__route {
  position: absolute;
  top: 50%;
  right: var(--reel);
  left: 0;
  border-top: 2px dashed var(--color-line-strong);
}

.game-flight-sky__plane {
  position: absolute;
  top: 50%;
  left: calc((100% - var(--reel) - var(--plane)) * var(--flight));
  z-index: 1;
  width: var(--plane);
  height: calc(var(--plane) / 2);
  color: var(--color-inverse-bg);
  fill: currentColor;
  transform: translateY(-50%);
}

.game-flight-sky.idle .game-flight-sky__plane,
.game-flight-sky.holding .game-flight-sky__plane {
  animation: game-flight-hover 1.6s ease-in-out infinite;
}

.game-flight-sky.won .game-flight-sky__plane {
  animation: game-flight-crash 0.4s ease-out;
}

.game-flight-sky__windows {
  fill: var(--color-cta);
}

.game-flight-sky__burst {
  position: absolute;
  top: 50%;
  right: calc(var(--reel) - 20px);
  z-index: 2;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    var(--color-cta) 0%,
    color-mix(in srgb, var(--color-cta) 40%, transparent) 45%,
    transparent 70%
  );
  transform: translateY(-50%);
  animation: game-flight-burst 0.7s ease-out forwards;
  pointer-events: none;
}

.game-flight-reel {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: var(--reel);
  overflow: hidden;
  mask-image: linear-gradient(180deg, transparent 0, #000 18%, #000 82%, transparent 100%);
}

.game-flight-reel__track {
  display: grid;
  gap: var(--gap);
  will-change: transform;
}

.game-flight-reel__prize {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: var(--tile);
  padding: 0 6px;
  background: var(--color-inverse-bg);
  border: 1px solid var(--color-section-tile-line);
  border-radius: var(--radius-sm);
  color: var(--color-cta);
  font-size: 14px;
  font-weight: 900;
  line-height: 1.1;
  text-align: center;
  text-transform: uppercase;
}

.game-flight-reel__prize.long {
  font-size: 10px;
}

.game-flight-reel__prize.won {
  background: var(--color-cta);
  border-color: var(--color-cta);
  box-shadow: 0 0 18px color-mix(in srgb, var(--color-cta) 70%, transparent);
  color: var(--color-inverse-bg);
  transform: scale(1.06);
  transition: transform 0.2s ease-out;
}

.game-flight-reel__bottle {
  flex: 0 0 auto;
  width: 22px;
  height: 28px;
}

.game-flight__start {
  min-width: 170px;
  min-height: 44px;
  padding: 10px 22px;
  background: var(--color-action);
  border: 0;
  border-radius: 8px;
  outline: 1px solid var(--color-action-line);
  outline-offset: -4px;
  color: var(--color-action-text);
  font: 800 15px/1.2 var(--font-body);
  letter-spacing: 0.06em;
  cursor: pointer;
  animation: game-flight-blink 1.8s ease-in-out infinite;
}

.game-flight__start:disabled {
  background: var(--color-text-muted);
  animation: none;
  cursor: default;
}

.game-flight__start:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

@keyframes game-flight-hover {
  0%,
  100% {
    transform: translateY(-50%);
  }

  50% {
    transform: translateY(calc(-50% - 4px));
  }
}

@keyframes game-flight-crash {
  0%,
  100% {
    transform: translateY(-50%);
  }

  25% {
    transform: translate(-4px, calc(-50% - 2px)) rotate(-4deg);
  }

  60% {
    transform: translate(2px, calc(-50% + 2px)) rotate(3deg);
  }
}

@keyframes game-flight-burst {
  from {
    opacity: 1;
    transform: translateY(-50%) scale(0.3);
  }

  to {
    opacity: 0;
    transform: translateY(-50%) scale(3);
  }
}

@keyframes game-flight-blink {
  0%,
  100% {
    background-color: var(--color-action);
  }

  50% {
    background-color: color-mix(in srgb, var(--color-action) 70%, var(--color-bg));
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-flight-sky.idle .game-flight-sky__plane,
  .game-flight-sky.won .game-flight-sky__plane,
  .game-flight-sky__burst,
  .game-flight__start {
    animation: none;
  }
}
</style>
