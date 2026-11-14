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
const TILES = PRIZES.map(item => item.label.replace('БЕЗКОШТОВНА', 'БЕЗКОШ­ТОВНА'))
const BOMBS = 3
const SLOT = 1 / PRIZES.length
const FROM = SLOT / 2
const TO = 1 - SLOT / 2
const PERIOD_MS = 2600
const SETTLE_MS = 450
const PUFF_MS = 900
const GIFT_DELAY_MS = 1100
const GRAVITY = 900
const STAGE_H = 250
const GROUND = 24
const TILE_H = 64
const HANG_Y = 66
const HIT_Y = STAGE_H - GROUND - TILE_H - 4
const MISS_Y = STAGE_H - GROUND + 6
const PAD = 8
const TILE_MARGIN = 7
const OPEN_S = 0.16
const OPEN_Y = HANG_Y + 0.5 * GRAVITY * OPEN_S * OPEN_S
const DESCENT_S = 1.5
const CARRY = 0.45
const DRAG_S = 0.45
const SWAY_PX = 7
const SWAY_S = 0.8
const SWAY_DEG = 12
const SPARKS = [-60, -30, 0, 30, 60]
const HIT_SPARKS = [0, 45, 90, 135, 180, 225, 270, 315]

type Stage = 'idle' | 'falling' | 'sinking' | 'settling' | 'won'

function planeAt(time: number) {
  return FROM + (TO - FROM) * (0.5 - 0.5 * Math.cos(((time % PERIOD_MS) / PERIOD_MS) * Math.PI * 2))
}

function planeSpeed(time: number) {
  return (TO - FROM) * Math.PI * Math.sin(((time % PERIOD_MS) / PERIOD_MS) * Math.PI * 2) * (1000 / PERIOD_MS)
}

function drift(speed: number, seconds: number) {
  return speed * CARRY * DRAG_S * (1 - Math.exp(-seconds / DRAG_S))
}

function tileEdges(width: number) {
  const slot = (width - 2 * PAD) / PRIZES.length
  return PRIZES.map((_, index) => ({
    left: (PAD + index * slot + TILE_MARGIN) / width,
    right: (PAD + (index + 1) * slot - TILE_MARGIN) / width,
  }))
}

function winCenter(width: number) {
  const tile = tileEdges(width)[win.value]!
  return (tile.left + tile.right) / 2
}

function gapCenters(width: number) {
  const tiles = tileEdges(width)
  return [
    (tiles[0]!.left + PAD / width) / 2,
    ...tiles.slice(1).map((tile, index) => (tiles[index]!.right + tile.left) / 2),
    (tiles.at(-1)!.right + 1 - PAD / width) / 2,
  ]
}

function smooth(share: number) {
  return share * share * (3 - 2 * share)
}

const sky = useTemplateRef('sky')
const stage = ref<Stage>('idle')
const left = ref(BOMBS)
const missed = ref(false)
const planeX = ref(FROM)
const planeDir = ref(1)
const winX = ref(0.5)
const bomb = ref({ x: FROM, y: HANG_Y, tilt: 0, chute: false, behind: false })
const puffs = ref<{ id: number; x: number; born: number }[]>([])
const win = computed(() => PRIZES.findIndex(item => item.kind === prize))
const ready = computed(() => left.value > 1 || win.value !== -1)
let frameId = 0
let timer: ReturnType<typeof setTimeout> | undefined
let flight = { start: 0, x: 0, speed: 0, natural: 0, target: 0, hit: false, swaySign: 1, width: 1 }
let sinkAt = 0
let settleAt = 0
let puffId = 0
let reduceMotion = false

const message = computed(() => {
  if (stage.value === 'won') {
    return `Влучили! Ваш приз - ${PRIZES[win.value]!.label.toUpperCase()}`
  }
  return `${missed.value ? 'Майже! ' : ''}Бомб залишилось: ${left.value}`
})

function finish() {
  stage.value = 'won'
  cancelAnimationFrame(frameId)
  timer = setTimeout(() => emit('done'), GIFT_DELAY_MS)
}

function explode(now: number) {
  missed.value = true
  puffs.value = [...puffs.value, { id: puffId++, x: flight.target, born: now }]
  stage.value = 'settling'
  settleAt = now + SETTLE_MS
}

function launch(now: number, width: number) {
  const x = planeAt(now)
  const speed = planeSpeed(now)
  const natural = x + drift(speed, OPEN_S + DESCENT_S)
  const hit = left.value === 0
  const target = hit
    ? winCenter(width)
    : gapCenters(width).reduce((best, gap) => (Math.abs(gap - natural) < Math.abs(best - natural) ? gap : best))
  flight = { start: now, x, speed, natural, target, hit, swaySign: Math.random() < 0.5 ? -1 : 1, width }
  stage.value = 'falling'
}

function fly(now: number) {
  const seconds = (now - flight.start) / 1000
  const total = OPEN_S + DESCENT_S
  const share = Math.min(seconds / total, 1)
  const base = flight.x + drift(flight.speed, Math.min(seconds, total))
  const wind = (flight.target - flight.natural) * smooth(share)
  const phase = (seconds / SWAY_S) * Math.PI * 2
  const fade = Math.sin(Math.PI * share)
  const sway = (flight.swaySign * SWAY_PX * Math.sin(phase) * fade) / flight.width
  const open = seconds > OPEN_S
  const y = open
    ? OPEN_Y + (HIT_Y - OPEN_Y) * ((seconds - OPEN_S) / DESCENT_S)
    : HANG_Y + 0.5 * GRAVITY * seconds * seconds
  const tilt = open ? -flight.swaySign * SWAY_DEG * Math.cos(phase) * fade : 0
  bomb.value = { x: base + wind + sway, y: Math.min(y, HIT_Y), tilt, chute: open, behind: false }
  if (share < 1) {
    return
  }
  if (flight.hit) {
    winX.value = flight.target
    finish()
    return
  }
  sinkAt = now
  stage.value = 'sinking'
}

function sink(now: number) {
  const seconds = (now - sinkAt) / 1000
  const y = HIT_Y + 40 * seconds + 0.5 * GRAVITY * seconds * seconds
  bomb.value = { x: flight.target, y: Math.min(y, MISS_Y), tilt: 0, chute: false, behind: true }
  if (y >= MISS_Y) {
    explode(now)
  }
}

function tick(now: number) {
  planeX.value = planeAt(now)
  planeDir.value = now % PERIOD_MS < PERIOD_MS / 2 ? 1 : -1
  if (stage.value === 'falling') {
    fly(now)
  } else if (stage.value === 'sinking') {
    sink(now)
  } else if (stage.value === 'settling' && now >= settleAt) {
    stage.value = 'idle'
  }
  if (puffs.value.some(puff => now - puff.born > PUFF_MS)) {
    puffs.value = puffs.value.filter(puff => now - puff.born <= PUFF_MS)
  }
  if (stage.value !== 'won') {
    frameId = requestAnimationFrame(tick)
  }
}

function calmFinish() {
  if (win.value === -1 || !sky.value) {
    return
  }
  winX.value = winCenter(sky.value.clientWidth)
  finish()
}

function drop() {
  if (stage.value !== 'idle' || left.value === 0 || !ready.value || !sky.value) {
    return
  }
  const first = left.value === BOMBS
  left.value -= 1
  if (first) {
    emit('spin')
  }
  if (reduceMotion) {
    left.value = 0
    stage.value = 'settling'
    calmFinish()
    return
  }
  launch(performance.now(), sky.value.clientWidth)
}

watch(win, () => {
  if (reduceMotion && stage.value === 'settling') {
    calmFinish()
  }
})

onMounted(() => {
  reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduceMotion) {
    planeX.value = 0.5
    return
  }
  frameId = requestAnimationFrame(tick)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frameId)
  clearTimeout(timer)
})

const symbolId = `bomb-${useId()}`
</script>

<template>
  <p class="game-bombs__title">Бомби з літака</p>
  <p class="game-bombs__hint">Натисніть СКИНУТИ БОМБУ - у який приз влучить бомба, той і ваш</p>
  <div
    ref="sky"
    :class="['game-bombs-sky', stage]"
    :style="{ height: `${STAGE_H}px`, '--ground': `${GROUND}px`, '--tile-h': `${TILE_H}px` }"
  >
    <svg
      class="game-bombs-defs"
      aria-hidden="true"
      focusable="false"
    >
      <symbol
        :id="symbolId"
        viewBox="0 0 20 24"
      >
        <circle
          class="game-bombs-gift__body"
          cx="10"
          cy="14"
          r="8"
        />
        <path
          class="game-bombs-gift__ribbon"
          d="M10 6v16M2.4 12.8c5 1.6 10.2 1.6 15.2 0"
        />
        <path
          class="game-bombs-gift__bow"
          d="M10 6c-1-3.5-5-4-5-1.6c0 2 3.4 1.8 5 1.6zM10 6c1-3.5 5-4 5-1.6c0 2-3.4 1.8-5 1.6z"
        />
      </symbol>
    </svg>
    <span
      class="game-bombs-sky__cloud game-bombs-sky__cloud--a"
      aria-hidden="true"
    />
    <span
      class="game-bombs-sky__cloud game-bombs-sky__cloud--b"
      aria-hidden="true"
    />
    <span
      class="game-bombs-plane"
      :style="{ left: `${planeX * 100}%` }"
      aria-hidden="true"
    >
      <svg
        class="game-bombs-plane__body"
        :style="{ scale: `${planeDir} 1` }"
        viewBox="0 0 64 32"
        focusable="false"
      >
        <path d="M5 13 L1 3 h5 l9 10 z" />
        <path d="M26 13 l-7 -9 h5 l12 9 z" />
        <path
          d="M4 14 h42 c7 0 12 1.2 15 2.5 c-3 1.3 -8 2.5 -15 2.5 h-42 c-1.6 0 -2.4 -1 -2.4 -2.5 s0.8 -2.5 2.4 -2.5 z"
        />
        <path d="M24 19 l-8 11 h5 l14 -11 z" />
        <path d="M7 18 l-4 6 h4 l7 -6 z" />
        <g class="game-bombs-plane__windows">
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
    </span>
    <span
      v-if="stage === 'falling' || stage === 'sinking'"
      :key="left"
      :class="['game-bombs-bomb', { behind: bomb.behind }]"
      :style="{ left: `${bomb.x * 100}%`, top: `${bomb.y}px`, rotate: `${bomb.tilt}deg` }"
      aria-hidden="true"
    >
      <svg
        v-if="bomb.chute"
        class="game-bombs-chute"
        viewBox="0 0 40 30"
        focusable="false"
      >
        <path
          class="game-bombs-chute__lines"
          d="M3 11 L20 29 M14 7 L20 29 M26 7 L20 29 M37 11 L20 29"
        />
        <path
          class="game-bombs-chute__canopy"
          d="M2 12 C2 2 38 2 38 12 C33 9 29 9 26 12 C23 9 17 9 14 12 C11 9 7 9 2 12 Z"
        />
        <path
          class="game-bombs-chute__stripe"
          d="M14 12 C15 5 25 5 26 12 C23 9 17 9 14 12 Z"
        />
      </svg>
      <svg
        class="game-bombs-bomb__gift"
        viewBox="0 0 20 24"
        focusable="false"
      >
        <use :href="`#${symbolId}`" />
      </svg>
    </span>
    <span
      v-for="puff in puffs"
      :key="puff.id"
      class="game-bombs-pop"
      :style="{ left: `${puff.x * 100}%`, top: `${MISS_Y}px` }"
      aria-hidden="true"
    >
      <i
        v-for="spark in SPARKS"
        :key="spark"
        :style="{ '--a': `${spark}deg` }"
      />
    </span>
    <span
      v-if="stage === 'won'"
      class="game-bombs-pop hit"
      :style="{ left: `${winX * 100}%`, top: `${HIT_Y}px` }"
      aria-hidden="true"
    >
      <i
        v-for="spark in HIT_SPARKS"
        :key="spark"
        :style="{ '--a': `${spark}deg` }"
      />
    </span>
    <div class="game-bombs-prizes">
      <span
        v-for="(label, index) in TILES"
        :key="index"
        :class="[
          'game-bombs-prizes__item',
          {
            wordy: label.length > 10,
            mid: label.length > 8 && label.length <= 10,
            won: stage === 'won' && index === win,
          },
        ]"
      >
        <PrizeBottle
          v-if="stage === 'won' && index === win"
          class="game-bombs-prizes__bottle"
          :volume="prize"
        />
        {{ label }}
      </span>
    </div>
  </div>
  <p
    class="game-bombs__status"
    aria-live="polite"
  >
    <span
      class="game-bombs__icons"
      aria-hidden="true"
    >
      <svg
        v-for="index in BOMBS"
        :key="index"
        :class="['game-bombs__icon', { spent: index > left }]"
        viewBox="0 0 20 24"
        focusable="false"
      >
        <use :href="`#${symbolId}`" />
      </svg>
    </span>
    <span class="game-bombs__text">{{ message }}</span>
  </p>
  <button
    type="button"
    class="game-bombs__start"
    :disabled="stage !== 'idle' || left === 0 || !ready"
    @click="drop"
  >
    СКИНУТИ БОМБУ
  </button>
</template>

<style scoped>
/* overrides.css zeroes every border-radius with !important */
.game-bombs__title {
  margin: 0;
  color: var(--color-text);
  font-family: var(--p-serif, inherit);
  font-size: 28px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.game-bombs__hint {
  margin: 6px 0 14px;
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 700;
}

.game-bombs-defs {
  position: absolute;
  width: 0;
  height: 0;
}

.game-bombs-sky {
  position: relative;
  width: min(calc(100% + 16px), 420px);
  margin: 0 0 0 calc((100% - min(calc(100% + 16px), 420px)) / 2);
  overflow: hidden;
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--color-accent) 24%, #fff) 0%,
    color-mix(in srgb, var(--color-action) 16%, #fff) 100%
  );
  border-radius: 18px !important;
}

.game-bombs-sky::after {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: var(--ground);
  background: color-mix(in srgb, var(--color-action) 32%, #fff);
  content: '';
}

.game-bombs-sky__cloud {
  position: absolute;
  width: 64px;
  height: 32px;
  background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 30'%3E%3Cg fill='%23fff'%3E%3Ccircle cx='18' cy='18' r='10'/%3E%3Ccircle cx='32' cy='13' r='13'/%3E%3Ccircle cx='46' cy='19' r='9'/%3E%3Crect x='10' y='18' width='44' height='10' rx='5'/%3E%3C/g%3E%3C/svg%3E")
    center / contain no-repeat;
  opacity: 0.85;
  animation: game-bombs-drift 18s linear infinite;
}

.game-bombs-sky__cloud--a {
  top: 78px;
  left: -70px;
}

.game-bombs-sky__cloud--b {
  top: 112px;
  left: -70px;
  scale: 0.7;
  animation-duration: 26s;
  animation-delay: -12s;
}

.game-bombs-plane {
  position: absolute;
  top: 14px;
  width: 80px;
  height: 40px;
  transform: translateX(-50%);
}

.game-bombs-plane__body {
  display: block;
  width: 100%;
  height: 100%;
  fill: var(--color-action);
  animation: game-bombs-bob 1.4s ease-in-out infinite;
}

.game-bombs-plane__windows {
  fill: #fff;
}

.game-bombs-bomb {
  position: absolute;
  z-index: 2;
  width: 16px;
  height: 19px;
  transform: translate(-50%, -50%);
  transform-origin: 50% -14px;
}

.game-bombs-bomb.behind {
  z-index: 0;
}

.game-bombs-bomb__gift {
  display: block;
  width: 100%;
  height: 100%;
}

.game-bombs-chute {
  position: absolute;
  bottom: 12px;
  left: 50%;
  width: 38px;
  height: 29px;
  translate: -50% 0;
  transform-origin: 50% 100%;
  animation: game-bombs-chute-open 0.25s ease-out;
}

.game-bombs-chute__canopy {
  fill: #fff;
  stroke: var(--color-accent);
  stroke-width: 1.4;
  stroke-linejoin: round;
}

.game-bombs-chute__stripe {
  fill: var(--color-accent);
  opacity: 0.85;
}

.game-bombs-chute__lines {
  fill: none;
  stroke: color-mix(in srgb, var(--color-text) 45%, transparent);
  stroke-width: 0.8;
}

.game-bombs-gift__body {
  fill: var(--color-accent);
}

.game-bombs-gift__ribbon {
  fill: none;
  stroke: #fff;
  stroke-linecap: round;
  stroke-width: 2.2;
}

.game-bombs-gift__bow {
  fill: var(--color-action);
}

.game-bombs-prizes {
  position: absolute;
  right: 8px;
  bottom: var(--ground);
  left: 8px;
  z-index: 1;
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
}

.game-bombs-prizes__item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  height: var(--tile-h);
  margin: 0 7px;
  padding: 0 2px;
  background: #fff;
  border-radius: 14px !important;
  box-shadow: 0 6px 14px -8px rgb(122 98 92 / 45%);
  color: var(--color-text);
  font-size: 13px;
  font-weight: 800;
  line-height: 1.1;
  text-align: center;
  text-transform: uppercase;
  overflow-wrap: normal;
}

.game-bombs-prizes__item.wordy {
  font-size: 9px;
  letter-spacing: 0;
}

.game-bombs-prizes__item.mid {
  font-size: 11px;
}

.game-bombs-prizes__item.won {
  background: var(--color-accent);
  box-shadow: 0 0 22px color-mix(in srgb, var(--color-accent) 70%, transparent);
  color: #fff;
  animation: game-bombs-win 0.5s ease-out forwards;
}

.game-bombs-prizes__bottle {
  flex: 0 0 auto;
  width: 20px;
  height: 25px;
}

.game-bombs-pop {
  position: absolute;
  z-index: 3;
  width: 0;
  height: 0;
}

.game-bombs-pop::before {
  position: absolute;
  top: -9px;
  left: -22px;
  width: 44px;
  height: 18px;
  border: 3px solid color-mix(in srgb, var(--color-action) 75%, #fff);
  border-radius: 50% !important;
  content: '';
  animation: game-bombs-ring 0.7s ease-out forwards;
}

.game-bombs-pop i {
  position: absolute;
  top: -3px;
  left: -3px;
  width: 8px;
  height: 8px;
  background: var(--color-action);
  border-radius: 50% !important;
  animation: game-bombs-spark 0.7s ease-out forwards;
}

.game-bombs-pop i:nth-child(even) {
  background: var(--color-accent);
}

.game-bombs-pop.hit::before {
  top: -14px;
  left: -14px;
  width: 28px;
  height: 28px;
  border-color: var(--color-accent);
  animation: game-bombs-ring-hit 0.9s ease-out forwards;
}

.game-bombs-pop.hit i {
  width: 10px;
  height: 10px;
  animation-duration: 0.9s;
}

.game-bombs__status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px 10px;
  min-height: 26px;
  margin: 12px 0;
  color: var(--color-text);
  font-size: 14px;
  font-weight: 700;
}

.game-bombs__icons {
  display: inline-flex;
  gap: 4px;
}

.game-bombs__icon {
  width: 17px;
  height: 20px;
  transition:
    opacity 0.3s,
    scale 0.3s;
}

.game-bombs__icon.spent {
  opacity: 0.25;
  scale: 0.8;
}

.game-bombs__start {
  min-width: 170px;
  min-height: 48px;
  padding: 10px 26px;
  background: var(--v-cta-bg, var(--color-action));
  border: 0;
  border-radius: 18px !important;
  box-shadow: var(--v-cta-shadow, none);
  color: var(--color-action-text);
  font: 800 15px/1.2 var(--font-body);
  letter-spacing: 0.06em;
  cursor: pointer;
}

.game-bombs__start:disabled {
  opacity: 0.55;
  box-shadow: none;
  cursor: default;
}

.game-bombs__start:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

@keyframes game-bombs-win {
  0% {
    transform: scale(1);
  }

  45% {
    transform: scale(1.18);
  }

  100% {
    transform: scale(1.08);
  }
}

@keyframes game-bombs-bob {
  0%,
  100% {
    transform: translateY(0);
  }

  50% {
    transform: translateY(-4px);
  }
}

@keyframes game-bombs-drift {
  from {
    transform: translateX(0);
  }

  to {
    transform: translateX(520px);
  }
}

@keyframes game-bombs-chute-open {
  from {
    opacity: 0.4;
    scale: 0.2 0.1;
  }

  to {
    opacity: 1;
    scale: 1 1;
  }
}

@keyframes game-bombs-ring {
  from {
    opacity: 0.9;
    transform: scale(0.3);
  }

  to {
    opacity: 0;
    transform: scale(1.5, 1.2);
  }
}

@keyframes game-bombs-ring-hit {
  from {
    opacity: 0.9;
    transform: scale(0.3);
  }

  to {
    opacity: 0;
    transform: scale(2.8);
  }
}

@keyframes game-bombs-spark {
  from {
    opacity: 1;
    transform: rotate(var(--a)) translateY(0);
  }

  to {
    opacity: 0;
    transform: rotate(var(--a)) translateY(-34px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-bombs-sky__cloud,
  .game-bombs-plane__body,
  .game-bombs-chute,
  .game-bombs-prizes__item.won,
  .game-bombs-pop::before,
  .game-bombs-pop i {
    animation: none;
  }

  .game-bombs-pop {
    display: none;
  }

  .game-bombs-prizes__item.won {
    transform: scale(1.08);
  }
}
</style>
