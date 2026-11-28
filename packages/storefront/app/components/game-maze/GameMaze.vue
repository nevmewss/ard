<script setup lang="ts">
type Prize = { kind: string; label: string }

const { prize, prizes = null } = defineProps<{ prize: string; prizes?: Prize[] | null }>()
const emit = defineEmits<{ spin: []; done: [] }>()

const DEFAULT_TILES: Prize[] = [
  { kind: '5', label: '5 мл' },
  { kind: '10', label: '10 мл' },
  { kind: '100', label: '100 мл (Безкоштовно)' },
  { kind: '5', label: '5 мл' },
  { kind: 'ship', label: 'Безкоштовна доставка' },
  { kind: 'sale', label: 'Знижка 25% на замовлення' },
]
const TILES: Prize[] = prizes ?? DEFAULT_TILES
const WORDY_FROM = 7
const COPIES = 4
const TILE_PX = 104
const STEP_PX = 112
const PERIOD_PX = TILES.length * STEP_PX
const BELT_SPEED = 0.11
const MAX_FRAME_MS = 64
const COLS = 9
const ROWS = 7
const CELL = 28
const WIDTH = COLS * CELL
const HEIGHT = ROWS * CELL
const ENTRY = Math.floor(COLS / 2)
const EXIT = COLS * (ROWS - 1) + ENTRY
const DOOR = ENTRY * CELL
const FRAME = `M${DOOR} 0H0V${HEIGHT}H${DOOR}M${DOOR + CELL} ${HEIGHT}H${WIDTH}V0H${DOOR + CELL}`
const MIN_ROUTE = 22
const MAX_ROUTE = 34
const STEP_MS = 180
const BRAKE_MIN_MS = 1200
const GIFT_DELAY_MS = 800
const CALM_DELAY_MS = 300

const track = Array.from({ length: COPIES * TILES.length }, (_, index) => TILES[index % TILES.length]!)
const stage = ref<'idle' | 'rolling' | 'won'>('idle')
const walls = ref('')
const offset = ref(PERIOD_PX + TILE_PX / 2)
const won = ref(-1)
const ball = ref(spot(ENTRY, -1))
let points = [ball.value]
let frameId = 0
let timer: ReturnType<typeof setTimeout> | undefined
let last = 0
let startedAt = 0
let beltAt = 0
let beltMs = 0
let beltFrom = 0
let beltRun = 0
let reduceMotion = false

function spot(column: number, row: number) {
  return { x: (column + 0.5) * CELL, y: (row + 0.5) * CELL }
}

function carve(): number[] {
  const from = new Array<number>(COLS * ROWS).fill(-1)
  from[ENTRY] = ENTRY
  const trail = [ENTRY]
  while (trail.length) {
    const cell = trail.at(-1)!
    const column = cell % COLS
    const fresh = [cell - COLS, cell + COLS, column > 0 ? cell - 1 : -1, column < COLS - 1 ? cell + 1 : -1].filter(
      next => from[next] === -1
    )
    const next = fresh[Math.floor(Math.random() * fresh.length)]
    if (next === undefined) {
      trail.pop()
    } else {
      from[next] = cell
      trail.push(next)
    }
  }
  return from
}

function trace(from: number[]): number[] {
  const route = [EXIT]
  while (route[0] !== ENTRY) {
    route.unshift(from[route[0]!]!)
  }
  return route
}

function draw(from: number[]): string {
  const linked = (one: number, other: number) => from[one] === other || from[other] === one
  let path = ''
  for (let cell = 0; cell < COLS * ROWS; cell++) {
    const x = (cell % COLS) * CELL
    const y = Math.floor(cell / COLS) * CELL
    if (cell % COLS < COLS - 1 && !linked(cell, cell + 1)) {
      path += `M${x + CELL} ${y}v${CELL}`
    }
    if (cell + COLS < COLS * ROWS && !linked(cell, cell + COLS)) {
      path += `M${x} ${y + CELL}h${CELL}`
    }
  }
  return path
}

function prizeTile(from: number, aim: number): number {
  const center = (index: number) => index * STEP_PX + TILE_PX / 2
  return track
    .flatMap((tile, index) => (tile.kind === prize && center(index) > from ? [index] : []))
    .reduce((best, index) => (Math.abs(center(index) - aim) < Math.abs(center(best) - aim) ? index : best))
}

function land() {
  stage.value = 'won'
  timer = setTimeout(() => emit('done'), reduceMotion ? CALM_DELAY_MS : GIFT_DELAY_MS)
}

function drift(now: number) {
  offset.value += BELT_SPEED * Math.min(now - last, MAX_FRAME_MS)
  if (offset.value >= 2 * PERIOD_PX) {
    offset.value -= PERIOD_PX
  }
}

function aim(now: number) {
  beltFrom = offset.value
  beltAt = now
  beltMs = Math.max(BRAKE_MIN_MS, (points.length - 1) * STEP_MS - (now - startedAt))
  won.value = prizeTile(beltFrom, beltFrom + (BELT_SPEED * beltMs) / 2)
  beltRun = won.value * STEP_PX + TILE_PX / 2 - beltFrom
}

function settle() {
  won.value = prizeTile(offset.value, offset.value)
  offset.value = won.value * STEP_PX + TILE_PX / 2
  ball.value = points.at(-1)!
  land()
}

function run(now: number) {
  if (stage.value === 'rolling') {
    startedAt ||= now
    if (won.value === -1 && prize) {
      aim(now)
    }
    const steps = points.length - 1
    const share = Math.min(1, (now - startedAt) / (steps * STEP_MS))
    const index = Math.min(Math.floor(share * steps), steps - 1)
    const from = points[index]!
    const to = points[index + 1]!
    const part = share * steps - index
    ball.value = { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part }
    if (won.value === -1) {
      drift(now)
    } else {
      const braked = Math.min(1, (now - beltAt) / beltMs)
      offset.value = beltFrom + beltRun * (1 - (1 - braked) ** 2)
      if (share === 1 && braked === 1) {
        land()
        return
      }
    }
  } else {
    drift(now)
  }
  last = now
  frameId = requestAnimationFrame(run)
}

function start() {
  if (stage.value !== 'idle') {
    return
  }
  emit('spin')
  stage.value = 'rolling'
  if (reduceMotion && prize) {
    settle()
  }
}

watch(
  () => prize,
  () => {
    if (reduceMotion && stage.value === 'rolling') {
      settle()
    }
  }
)

onMounted(() => {
  reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let from: number[]
  let route: number[]
  do {
    from = carve()
    route = trace(from)
  } while (route.length < MIN_ROUTE || route.length > MAX_ROUTE)
  walls.value = draw(from)
  points = [spot(ENTRY, -1), ...route.map(cell => spot(cell % COLS, Math.floor(cell / COLS))), spot(ENTRY, ROWS)]
  if (!reduceMotion) {
    last = performance.now()
    frameId = requestAnimationFrame(run)
  }
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frameId)
  clearTimeout(timer)
})
</script>

<template>
  <p class="game-maze__title">Лабіринт призів</p>
  <p class="game-maze__hint">Натисніть ЗАПУСТИТИ КУЛЬКУ - на який приз вона викотиться, той і ваш</p>
  <div
    :class="['game-maze-stage', stage]"
    aria-hidden="true"
  >
    <svg
      class="game-maze-field"
      :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
      :width="WIDTH"
      :height="HEIGHT"
      focusable="false"
    >
      <path
        class="game-maze-field__walls"
        :d="FRAME + walls"
      />
      <circle
        class="game-maze-field__ball"
        :cx="ball.x"
        :cy="ball.y"
        r="7"
      />
    </svg>
    <div class="game-maze-belt">
      <div
        class="game-maze-belt__track"
        :style="{ transform: `translateX(${-offset}px)` }"
      >
        <span
          v-for="(tile, index) in track"
          :key="index"
          :class="[
            'game-maze-belt__tile',
            { wordy: tile.label.length >= WORDY_FROM, won: stage === 'won' && index === won },
          ]"
        >
          {{ tile.label }}
        </span>
      </div>
    </div>
  </div>
  <button
    type="button"
    class="game-maze__start"
    :disabled="stage !== 'idle'"
    @click="start"
  >
    ЗАПУСТИТИ КУЛЬКУ
  </button>
</template>

<style scoped>
.game-maze__title {
  margin: 0;
  color: var(--color-text);
  font-size: 19px;
  font-weight: 900;
  line-height: 1.2;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.game-maze__hint {
  margin: 6px 0 0;
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 700;
}

.game-maze-stage {
  max-width: 340px;
  margin: 0 auto 16px;
}

.game-maze-field {
  display: block;
  margin: 32px auto 22px;
  overflow: visible;
}

.game-maze-field__walls {
  fill: none;
  stroke: var(--color-line-strong);
  stroke-linecap: square;
  stroke-width: 2;
}

.game-maze-field__ball {
  fill: var(--color-action);
  stroke: var(--color-action);
  stroke-opacity: 0.25;
  stroke-width: 0;
}

.game-maze-stage.idle .game-maze-field__ball {
  animation: game-maze-pulse 1.4s ease-in-out infinite;
}

.game-maze-belt {
  position: relative;
  height: 50px;
  overflow: hidden;
  mask-image: linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent);
}

.game-maze-belt__track {
  position: absolute;
  top: 0;
  left: 50%;
  display: flex;
  gap: 8px;
  will-change: transform;
}

.game-maze-belt__tile {
  display: grid;
  flex: 0 0 104px;
  place-items: center;
  height: 50px;
  padding: 0 6px;
  background: var(--color-bg-soft);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-sm);
  color: var(--color-text);
  font-size: 17px;
  font-weight: 800;
  line-height: 1.15;
}

.game-maze-belt__tile.wordy {
  font-size: 11px;
}

.game-maze-belt__tile.won {
  background: var(--color-action);
  border-color: transparent;
  color: var(--color-action-text);
}

.game-maze__start {
  min-width: 170px;
  min-height: 48px;
  padding: 10px 26px;
  background: var(--color-action);
  border: 0;
  border-radius: var(--radius-sm);
  color: var(--color-action-text);
  font: 800 15px/1.2 var(--font-body);
  letter-spacing: 0.06em;
  cursor: pointer;
}

.game-maze__start:disabled {
  cursor: default;
  opacity: 0.6;
}

.game-maze__start:focus-visible {
  outline: 2px solid var(--color-action);
  outline-offset: 2px;
}

@keyframes game-maze-pulse {
  50% {
    stroke-width: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-maze-stage.idle .game-maze-field__ball {
    animation: none;
  }
}
</style>
