<script setup lang="ts">
import jumper from './jumper.webp'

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
const TILE_PX = 96
const STEP_PX = 104
const PERIOD_PX = TILES.length * STEP_PX
const SPEED = 0.27
const BRAKE_PX = 190
const JUMP_MS = (2 * BRAKE_PX) / SPEED
const MAX_FRAME_MS = 64
const DROP_PX = 66
const LIFT_PX = 26
const APEX_SHARE = 0.33
const GIFT_DELAY_MS = 800
const CALM_DELAY_MS = 300

const track = Array.from({ length: COPIES * TILES.length }, (_, index) => TILES[index % TILES.length]!)
const stage = ref<'running' | 'ready' | 'jumping' | 'landed'>('running')
const pose = ref<'stand' | 'duck' | 'jump' | 'fall' | 'cheer'>('stand')
const offset = ref(PERIOD_PX + STEP_PX + TILE_PX / 2)
const drop = ref(0)
const won = ref(-1)
let frameId = 0
let timer: ReturnType<typeof setTimeout> | undefined
let last = 0
let brakeFrom = 0
let jumpStart = 0
let reduceMotion = false

function prizeTile(from: number): number {
  const first = Math.ceil((from - TILE_PX / 2) / STEP_PX)
  const ahead = TILES.map((_, index) => first + index)
  return ahead.find(index => TILES[index % TILES.length]!.kind === prize) ?? first
}

function aim() {
  won.value = prizeTile(offset.value + BRAKE_PX)
  const target = won.value * STEP_PX + TILE_PX / 2
  if (reduceMotion) {
    offset.value = target
    drop.value = DROP_PX
    land()
    return
  }
  brakeFrom = target - BRAKE_PX
}

function land() {
  stage.value = 'landed'
  pose.value = 'cheer'
  timer = setTimeout(() => emit('done'), reduceMotion ? CALM_DELAY_MS : GIFT_DELAY_MS)
}

function run(now: number) {
  const elapsed = Math.min(now - last, MAX_FRAME_MS)
  last = now
  if (stage.value === 'jumping') {
    const share = Math.min(1, (now - jumpStart) / JUMP_MS)
    offset.value = brakeFrom + BRAKE_PX * (1 - (1 - share) ** 2)
    drop.value = DROP_PX * share * share - LIFT_PX * Math.sin(Math.PI * share)
    pose.value = share < APEX_SHARE ? 'jump' : 'fall'
    if (share === 1) {
      land()
      return
    }
  } else {
    offset.value += SPEED * elapsed
    if (won.value === -1 && offset.value >= 2 * PERIOD_PX) {
      offset.value -= PERIOD_PX
    }
    if (stage.value === 'ready' && won.value === -1 && prize) {
      aim()
    }
    if (stage.value === 'ready' && won.value !== -1 && offset.value >= brakeFrom) {
      stage.value = 'jumping'
      jumpStart = now - (offset.value - brakeFrom) / SPEED
    }
  }
  frameId = requestAnimationFrame(run)
}

function jump() {
  if (stage.value !== 'running') {
    return
  }
  emit('spin')
  stage.value = 'ready'
  pose.value = 'duck'
  if (prize) {
    aim()
  }
}

watch(
  () => prize,
  () => {
    if (reduceMotion && stage.value === 'ready' && won.value === -1) {
      aim()
    }
  }
)

onMounted(() => {
  reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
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
  <p class="game-jump__title">Стрибок за призом</p>
  <p class="game-jump__hint">Натисніть СТРИБНУТИ, і чоловічок приземлиться на ваш приз</p>
  <div :class="['game-jump-stage', stage]">
    <span
      class="game-jump-stage__ledge"
      aria-hidden="true"
    />
    <span
      :class="['game-jump-stage__figure', pose]"
      :style="{ '--drop': `${drop}px`, backgroundImage: `url(${jumper})` }"
      aria-hidden="true"
    />
    <div
      class="game-jump-belt"
      aria-hidden="true"
    >
      <div
        class="game-jump-belt__track"
        :style="{ transform: `translateX(${-offset}px)` }"
      >
        <span
          v-for="(tile, index) in track"
          :key="index"
          :class="[
            'game-jump-belt__tile',
            { wordy: tile.label.length >= WORDY_FROM, won: stage === 'landed' && index === won },
          ]"
        >
          {{ tile.label }}
        </span>
      </div>
    </div>
  </div>
  <button
    type="button"
    class="game-jump__start"
    :disabled="stage !== 'running'"
    @click="jump"
  >
    СТРИБНУТИ
  </button>
</template>

<style scoped>
.game-jump__title {
  margin: 0;
  color: var(--color-text);
  font-size: 20px;
  font-weight: 800;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.game-jump__hint {
  margin: 4px 0 12px;
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 600;
}

.game-jump-stage {
  position: relative;
  max-width: 340px;
  height: 194px;
  margin: 0 auto 16px;
}

.game-jump-stage__ledge {
  position: absolute;
  top: 80px;
  left: 50%;
  width: 64px;
  height: 5px;
  transform: translateX(-50%);
}

.game-jump-stage__ledge::before,
.game-jump-stage__ledge::after {
  position: absolute;
  top: 0;
  width: 50%;
  height: 100%;
  background: var(--color-text);
  transition:
    transform 0.25s ease,
    opacity 0.25s ease;
  content: '';
}

.game-jump-stage__ledge::before {
  left: 0;
  border-radius: 3px 0 0 3px;
}

.game-jump-stage__ledge::after {
  right: 0;
  border-radius: 0 3px 3px 0;
}

.game-jump-stage.jumping .game-jump-stage__ledge::before,
.game-jump-stage.landed .game-jump-stage__ledge::before {
  opacity: 0;
  transform: translateX(-14px);
}

.game-jump-stage.jumping .game-jump-stage__ledge::after,
.game-jump-stage.landed .game-jump-stage__ledge::after {
  opacity: 0;
  transform: translateX(14px);
}

.game-jump-stage__figure {
  position: absolute;
  top: 0;
  left: 50%;
  z-index: 1;
  width: 60px;
  height: 80px;
  background-repeat: no-repeat;
  background-size: 500% 100%;
  transform: translate(-50%, var(--drop));
}

.game-jump-stage__figure.duck {
  background-position-x: 25%;
}

.game-jump-stage__figure.jump {
  background-position-x: 50%;
}

.game-jump-stage__figure.fall {
  background-position-x: 75%;
}

.game-jump-stage__figure.cheer {
  background-position-x: 100%;
}

.game-jump-belt {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 58px;
  overflow: hidden;
  mask-image: linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent);
}

.game-jump-belt__track {
  position: absolute;
  top: 0;
  left: 50%;
  display: flex;
  gap: 8px;
  will-change: transform;
}

.game-jump-belt__tile {
  display: grid;
  flex: 0 0 96px;
  place-items: center;
  height: 58px;
  padding: 0 4px;
  background: var(--color-bg-soft);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-sm);
  color: var(--color-text);
  font-size: 17px;
  font-weight: 800;
  line-height: 1.15;
}

.game-jump-belt__tile.wordy {
  font-size: 10px;
}

.game-jump-belt__tile.won {
  background: var(--color-action);
  border-color: transparent;
  color: var(--color-action-text);
}

.game-jump__start {
  min-width: 170px;
  min-height: 48px;
  padding: 10px 26px;
  background: var(--color-action);
  border: 0;
  border-radius: 999px;
  color: var(--color-action-text);
  font: 600 15px/1.2 var(--font-body);
  letter-spacing: 0.04em;
  cursor: pointer;
}

.game-jump__start:disabled {
  cursor: default;
  opacity: 0.6;
}

.game-jump__start:focus-visible {
  outline: 2px solid var(--color-action);
  outline-offset: 2px;
}
</style>
