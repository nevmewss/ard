<script setup lang="ts">
type Prize = { kind: string; label: string }
type Look = { fill: string; ink: string; lines: { text: string; size: number; y: number }[] }

const { prize = '5', prizes = null } = defineProps<{ prize?: string; prizes?: Prize[] | null }>()
const emit = defineEmits<{ spin: []; done: [] }>()

const SECTOR_DEG = 72
const TURNS = 5
const JITTER = 24
const SPIN_MS = 4800
const FAST_MS = 2000
const SLOW_MS = 3600
const CHEER_MS = 1100
const CALM_MS = 300
const DRIFT_TURN_MS = 60000
// about the starting speed of the ease-out below, so the wind-up hands over to it without a jolt
const WIND_DEG_PER_MS = 1.5

const LOOKS: Record<string, Look> = {
  ship: {
    fill: '#fac80e',
    ink: '#0d0d0d',
    lines: [
      { text: 'БЕЗКОШТОВНА', size: 9.5, y: -62 },
      { text: 'ДОСТАВКА', size: 9.5, y: -51 },
    ],
  },
  sale: {
    fill: '#0d0d0d',
    ink: '#fac80e',
    lines: [
      { text: '50%', size: 19, y: -58 },
      { text: 'ЗНИЖКА', size: 10, y: -46 },
    ],
  },
  5: { fill: '#fac80e', ink: '#0d0d0d', lines: [{ text: '5 МЛ', size: 19, y: -54 }] },
  100: { fill: '#0d0d0d', ink: '#fac80e', lines: [{ text: '100 МЛ', size: 16, y: -54 }] },
  10: { fill: '#fff4bf', ink: '#0d0d0d', lines: [{ text: '10 МЛ', size: 18, y: -54 }] },
}
const DEFAULT_PRIZES: Prize[] = [
  { kind: 'ship', label: 'Безкоштовна доставка' },
  { kind: 'sale', label: '50% знижка' },
  { kind: '5', label: '5 мл' },
  { kind: '100', label: '100 мл' },
  { kind: '10', label: '10 мл' },
]
const PRIZES: Prize[] = prizes ?? DEFAULT_PRIZES
const SECTORS = PRIZES.map((item, index) => ({ ...LOOKS[item.kind]!, turn: index * SECTOR_DEG }))
const LABEL = PRIZES.map(item => item.label).join(', ')

const WEDGE = 'M0 0L-51.72 -71.19A88 88 0 0 1 51.72 -71.19Z'
const PEG_ANGLES = [36, 108, 180, 252, 324]
const SPARKS = [
  { x: 18, y: 34, r: 11, delay: 0 },
  { x: 132, y: 30, r: 13, delay: 0.12 },
  { x: 76, y: 13, r: 9, delay: 0.24 },
]

const angle = ref(0)
const phase = ref<'idle' | 'push' | 'ease' | 'coast' | 'done'>('idle')
const waiting = ref(false)
const timers: ReturnType<typeof setTimeout>[] = []
let driftFrame = 0
let driftFrom = 0
let windFrom = 0
let windAngle = 0
let calm = false

function drift(at: number) {
  driftFrom ||= at
  angle.value = (((at - driftFrom) / DRIFT_TURN_MS) * 360) % 360
  driftFrame = requestAnimationFrame(drift)
}

function wind(at: number) {
  windFrom ||= at
  angle.value = windAngle + (at - windFrom) * WIND_DEG_PER_MS
  driftFrame = requestAnimationFrame(wind)
}

onMounted(() => {
  calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!calm) {
    driftFrame = requestAnimationFrame(drift)
  }
})

function after(ms: number, run: () => void) {
  timers.push(setTimeout(run, ms))
}

function land() {
  cancelAnimationFrame(driftFrame)
  waiting.value = false
  const jitter = Math.round(Math.random() * JITTER * 2) - JITTER
  const turned = angle.value - (angle.value % 360)
  const sector = PRIZES.findIndex(item => item.kind === prize)
  angle.value = turned + 360 * TURNS + (360 - sector * SECTOR_DEG) + jitter
  if (calm) {
    phase.value = 'done'
    after(CALM_MS, () => emit('done'))
    return
  }
  phase.value = 'push'
  after(FAST_MS, () => (phase.value = 'ease'))
  after(SLOW_MS, () => (phase.value = 'coast'))
  after(SPIN_MS, () => (phase.value = 'done'))
  after(SPIN_MS + CHEER_MS, () => emit('done'))
}

function start() {
  if (phase.value !== 'idle') {
    return
  }
  cancelAnimationFrame(driftFrame)
  emit('spin')
  if (prize) {
    land()
    return
  }
  phase.value = 'push'
  waiting.value = true
  if (!calm) {
    windFrom = 0
    windAngle = angle.value
    driftFrame = requestAnimationFrame(wind)
  }
}

watch(
  () => prize,
  () => {
    if (waiting.value && prize) {
      land()
    }
  }
)

onBeforeUnmount(() => {
  cancelAnimationFrame(driftFrame)
  timers.forEach(clearTimeout)
})
</script>

<template>
  <div :class="['game-wheel-animal', phase, { waiting }]">
    <p class="game-wheel-animal__title">Барабан призів</p>
    <p class="game-wheel-animal__hint">Натисніть КРУТИТИ - кіт розкрутить барабан, приз під стрілкою ваш</p>
    <div class="game-wheel-animal__stage">
      <div class="game-wheel-animal__wheel">
        <svg
          class="game-wheel-animal__pointer"
          viewBox="0 0 30 34"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M3 3H27L15 31Z"
            fill="#0d0d0d"
            stroke="#fac80e"
            stroke-width="3"
            stroke-linejoin="round"
          />
        </svg>
        <svg
          viewBox="-100 -100 200 200"
          role="img"
          :aria-label="LABEL"
          focusable="false"
        >
          <g
            class="game-wheel-animal__disc"
            :style="{ transform: `rotate(${angle}deg)` }"
          >
            <circle
              r="97"
              fill="#0d0d0d"
            />
            <g
              v-for="(sector, i) in SECTORS"
              :key="i"
              :transform="`rotate(${sector.turn})`"
            >
              <path
                :d="WEDGE"
                :fill="sector.fill"
                stroke="#0d0d0d"
                stroke-width="1.5"
              />
              <text
                v-for="line in sector.lines"
                :key="line.text"
                class="game-wheel-animal__label"
                x="0"
                :y="line.y"
                :font-size="line.size"
                :fill="sector.ink"
                text-anchor="middle"
              >
                {{ line.text }}
              </text>
            </g>
            <circle
              v-for="peg in PEG_ANGLES"
              :key="peg"
              r="3.2"
              cx="0"
              cy="-92.5"
              fill="#fac80e"
              :transform="`rotate(${peg})`"
            />
            <circle
              r="13"
              fill="#0d0d0d"
              stroke="#fac80e"
              stroke-width="3"
            />
            <circle
              r="4"
              fill="#fac80e"
            />
          </g>
        </svg>
      </div>
      <svg
        class="game-wheel-animal__cat"
        viewBox="0 0 150 215"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M44 190V212M106 190V212"
          stroke="#0d0d0d"
          stroke-width="10"
          stroke-linecap="round"
        />
        <rect
          x="28"
          y="177"
          width="94"
          height="14"
          rx="5"
          fill="#fac80e"
          stroke="#0d0d0d"
          stroke-width="3"
        />
        <g class="cat-tail">
          <path
            d="M104 160C132 166 148 142 137 116"
            fill="none"
            stroke="#0d0d0d"
            stroke-width="11"
            stroke-linecap="round"
          />
          <circle
            cx="137"
            cy="115"
            r="5.5"
            fill="#fac80e"
          />
        </g>
        <g class="cat-body">
          <ellipse
            cx="62"
            cy="174"
            rx="16"
            ry="7"
            fill="#0d0d0d"
          />
          <ellipse
            cx="100"
            cy="174"
            rx="16"
            ry="7"
            fill="#0d0d0d"
          />
          <ellipse
            cx="80"
            cy="132"
            rx="38"
            ry="44"
            fill="#0d0d0d"
          />
          <ellipse
            cx="81"
            cy="139"
            rx="21"
            ry="29"
            fill="#fac80e"
          />
          <g class="cat-arm-right">
            <path
              d="M110 118L126 146"
              stroke="#0d0d0d"
              stroke-width="14"
              stroke-linecap="round"
            />
            <circle
              cx="127"
              cy="148"
              r="9.5"
              fill="#fac80e"
              stroke="#0d0d0d"
              stroke-width="2"
            />
            <circle
              cx="124"
              cy="148"
              r="1.8"
              fill="#0d0d0d"
            />
            <circle
              cx="130"
              cy="148"
              r="1.8"
              fill="#0d0d0d"
            />
            <circle
              cx="127"
              cy="152"
              r="2.2"
              fill="#0d0d0d"
            />
          </g>
          <g class="cat-head">
            <path
              d="M48 54L46 17L73 38Z"
              fill="#0d0d0d"
            />
            <path
              d="M116 54L118 17L91 38Z"
              fill="#0d0d0d"
            />
            <path
              d="M52 44L51 27L65 38Z"
              fill="#fac80e"
            />
            <path
              d="M112 44L113 27L99 38Z"
              fill="#fac80e"
            />
            <ellipse
              cx="82"
              cy="70"
              rx="42"
              ry="36"
              fill="#0d0d0d"
            />
            <path
              d="M44 78L22 72M44 84L22 89M120 78L142 72M120 84L142 89"
              stroke="#e0ad00"
              stroke-width="2"
              stroke-linecap="round"
            />
            <g class="cat-eyes">
              <g class="cat-eye">
                <ellipse
                  cx="66"
                  cy="68"
                  rx="10.5"
                  ry="11.5"
                  fill="#fac80e"
                />
                <ellipse
                  class="cat-pupil"
                  cx="66"
                  cy="68"
                  rx="4.2"
                  ry="8.5"
                  fill="#0d0d0d"
                />
                <circle
                  cx="69"
                  cy="63"
                  r="2.6"
                  fill="#fff"
                />
              </g>
              <g class="cat-eye">
                <ellipse
                  cx="98"
                  cy="68"
                  rx="10.5"
                  ry="11.5"
                  fill="#fac80e"
                />
                <ellipse
                  class="cat-pupil"
                  cx="98"
                  cy="68"
                  rx="4.2"
                  ry="8.5"
                  fill="#0d0d0d"
                />
                <circle
                  cx="101"
                  cy="63"
                  r="2.6"
                  fill="#fff"
                />
              </g>
            </g>
            <path
              class="cat-brows"
              d="M55 53L75 60M109 53L89 60"
              stroke="#fac80e"
              stroke-width="3.5"
              stroke-linecap="round"
            />
            <path
              class="cat-joy"
              d="M56 74Q66 60 76 74M88 74Q98 60 108 74"
              fill="none"
              stroke="#fac80e"
              stroke-width="4.5"
              stroke-linecap="round"
            />
            <path
              d="M77 79H87L82 85Z"
              fill="#fac80e"
              stroke="#fac80e"
              stroke-width="2"
              stroke-linejoin="round"
            />
            <path
              class="cat-smile"
              d="M73 89Q77.5 94 82 88Q86.5 94 91 89"
              fill="none"
              stroke="#fac80e"
              stroke-width="2.6"
              stroke-linecap="round"
            />
            <path
              class="cat-cheer"
              d="M71 88Q82 108 93 88Z"
              fill="#fff4bf"
            />
          </g>
          <path
            d="M50 101Q82 118 114 101L112 110Q82 128 52 110Z"
            fill="#fac80e"
          />
          <circle
            cx="82"
            cy="120"
            r="6"
            fill="#fff4bf"
            stroke="#0d0d0d"
            stroke-width="2"
          />
          <g class="cat-arm-left">
            <path
              d="M54 118L16 128"
              stroke="#0d0d0d"
              stroke-width="14"
              stroke-linecap="round"
            />
            <circle
              cx="13"
              cy="129"
              r="9.5"
              fill="#fac80e"
              stroke="#0d0d0d"
              stroke-width="2"
            />
            <circle
              cx="10"
              cy="127"
              r="1.8"
              fill="#0d0d0d"
            />
            <circle
              cx="10"
              cy="132"
              r="1.8"
              fill="#0d0d0d"
            />
            <circle
              cx="15"
              cy="129.5"
              r="2.2"
              fill="#0d0d0d"
            />
          </g>
        </g>
        <path
          class="cat-sweat"
          d="M130 46Q124 56 130 60Q136 56 130 46Z"
          fill="#fff"
          stroke="#0d0d0d"
          stroke-width="1.5"
        />
        <path
          v-for="(spark, i) in SPARKS"
          :key="i"
          class="cat-spark"
          :style="{ transformOrigin: `${spark.x}px ${spark.y}px`, animationDelay: `${spark.delay}s` }"
          :d="`M${spark.x} ${spark.y - spark.r}Q${spark.x} ${spark.y} ${spark.x + spark.r} ${spark.y}Q${spark.x} ${spark.y} ${spark.x} ${spark.y + spark.r}Q${spark.x} ${spark.y} ${spark.x - spark.r} ${spark.y}Q${spark.x} ${spark.y} ${spark.x} ${spark.y - spark.r}Z`"
          fill="#fac80e"
          stroke="#0d0d0d"
          stroke-width="1.6"
          stroke-linejoin="round"
        />
      </svg>
    </div>
    <button
      type="button"
      class="game-wheel-animal__start"
      :disabled="phase !== 'idle'"
      @click="start"
    >
      КРУТИТИ
    </button>
  </div>
</template>

<style scoped>
.game-wheel-animal {
  --wa-y: var(--y, var(--color-accent));
  --wa-k: var(--k, var(--color-text));
  --wa-soft: var(--y-soft, color-mix(in srgb, var(--wa-y) 22%, #fff));
  --wa-deep: var(--y-deep, var(--wa-y));
}

/* the drawing keeps its first site's colours as SVG attributes, these rules repaint them in the site's colours */
.game-wheel-animal [fill='#fac80e'] {
  fill: var(--wa-y);
}

.game-wheel-animal [fill='#0d0d0d'] {
  fill: var(--wa-k);
}

.game-wheel-animal [fill='#fff4bf'] {
  fill: var(--wa-soft);
}

.game-wheel-animal [stroke='#fac80e'] {
  stroke: var(--wa-y);
}

.game-wheel-animal [stroke='#0d0d0d'] {
  stroke: var(--wa-k);
}

.game-wheel-animal [stroke='#e0ad00'] {
  stroke: var(--wa-deep);
}

.game-wheel-animal__title {
  margin: 0;
  color: var(--wa-k);
  font-size: 19px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.game-wheel-animal__hint {
  margin: 6px 0 0;
  color: #333;
  font-size: 14px;
  font-weight: 700;
}

.game-wheel-animal__stage {
  display: grid;
  grid-template-columns: minmax(0, 64fr) minmax(0, 36fr);
  align-items: end;
  margin: 8px auto 18px;
  padding-top: 12px;
}

.game-wheel-animal__wheel {
  position: relative;
}

.game-wheel-animal__wheel > svg:not(.game-wheel-animal__pointer) {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 1;
}

.game-wheel-animal__pointer {
  position: absolute;
  top: -12px;
  left: 50%;
  z-index: 1;
  width: 11%;
  height: auto;
  transform: translateX(-50%);
}

.game-wheel-animal__disc {
  transition: transform 4.8s cubic-bezier(0.17, 0.67, 0.12, 0.99);
}

.game-wheel-animal.idle .game-wheel-animal__disc,
.game-wheel-animal.waiting .game-wheel-animal__disc {
  transition: none;
}

.game-wheel-animal__label {
  font-family: var(--font-body, Arial, sans-serif);
  font-weight: 800;
}

.game-wheel-animal__cat {
  position: relative;
  left: -17%;
  display: block;
  width: 100%;
  height: auto;
}

.game-wheel-animal__start {
  min-width: 170px;
  min-height: 48px;
  padding: 10px 26px;
  background: var(--wa-k);
  border: 3px solid var(--wa-y);
  border-radius: 14px;
  box-shadow: 0 0 0 2px var(--wa-k);
  color: var(--wa-y);
  font: 800 15px/1.2 var(--font-body, Arial, sans-serif);
  letter-spacing: 0.06em;
  cursor: pointer;
}

.game-wheel-animal__start:disabled {
  cursor: default;
  opacity: 0.6;
}

.game-wheel-animal__start:focus-visible {
  outline: 2px solid var(--wa-k);
  outline-offset: 4px;
}

.cat-tail,
.cat-body,
.cat-head,
.cat-arm-left,
.cat-arm-right,
.cat-eye,
.cat-pupil,
.cat-sweat {
  transform-box: fill-box;
}

.cat-tail {
  transform-box: view-box;
  transform-origin: 104px 160px;
  animation: cat-sway 2.6s ease-in-out infinite;
}

.cat-head {
  transform-box: view-box;
  transform-origin: 82px 104px;
}

.cat-arm-left {
  transform-box: view-box;
  transform-origin: 54px 118px;
  transition: transform 0.35s ease-out;
}

.cat-arm-right {
  transform-box: view-box;
  transform-origin: 110px 118px;
  transition: transform 0.35s ease-out;
}

.cat-eye {
  transform-origin: center;
  animation: cat-blink 4.4s infinite;
}

.cat-pupil {
  transition: transform 0.3s;
}

.cat-brows,
.cat-joy,
.cat-cheer,
.cat-sweat,
.cat-spark {
  opacity: 0;
}

.push .cat-body,
.ease .cat-body {
  animation: cat-bob 0.42s ease-in-out infinite;
}

.ease .cat-body {
  animation-duration: 0.7s;
}

.push .cat-arm-left {
  animation: cat-push 0.42s linear infinite;
}

.ease .cat-arm-left {
  animation: cat-push 0.7s linear infinite;
}

.push .cat-head,
.ease .cat-head {
  animation: cat-lean 0.42s ease-in-out infinite;
}

.push .cat-pupil,
.ease .cat-pupil,
.coast .cat-pupil {
  transform: translateX(-3.5px);
}

.push .cat-brows,
.ease .cat-brows {
  opacity: 1;
}

.push .cat-sweat,
.ease .cat-sweat {
  animation: cat-drip 0.9s ease-in infinite;
}

.coast .cat-arm-left {
  transform: rotate(34deg);
}

.coast .cat-head {
  transform: rotate(-4deg);
}

.done .game-wheel-animal__cat {
  animation: cat-jump 0.55s ease-out infinite;
}

.done .cat-tail {
  animation-duration: 0.5s;
}

.done .cat-arm-left {
  transform: rotate(100deg);
}

.done .cat-arm-right {
  transform: rotate(-135deg);
}

.done .cat-eye,
.done .cat-smile {
  opacity: 0;
  animation: none;
}

.done .cat-joy,
.done .cat-cheer {
  opacity: 1;
}

.done .cat-spark {
  animation: cat-pop 0.9s ease-out infinite;
}

@keyframes cat-push {
  0% {
    transform: rotate(20deg);
  }

  55% {
    transform: rotate(-18deg);
  }

  100% {
    transform: rotate(20deg);
  }
}

@keyframes cat-bob {
  50% {
    transform: translateY(2.5px);
  }
}

@keyframes cat-lean {
  50% {
    transform: rotate(-3deg);
  }
}

@keyframes cat-sway {
  50% {
    transform: rotate(9deg);
  }
}

@keyframes cat-blink {
  0%,
  94%,
  100% {
    transform: scaleY(1);
  }

  97% {
    transform: scaleY(0.1);
  }
}

@keyframes cat-drip {
  0% {
    opacity: 0;
    transform: translateY(-4px);
  }

  25% {
    opacity: 1;
  }

  100% {
    opacity: 0;
    transform: translateY(14px);
  }
}

@keyframes cat-jump {
  50% {
    transform: translateY(-12px);
  }
}

@keyframes cat-pop {
  0% {
    opacity: 0;
    transform: scale(0.2) rotate(0deg);
  }

  35% {
    opacity: 1;
    transform: scale(1.15) rotate(25deg);
  }

  100% {
    opacity: 0;
    transform: scale(0.7) rotate(60deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-wheel-animal__disc {
    transition: none;
  }

  .game-wheel-animal__cat,
  .game-wheel-animal__cat * {
    animation: none !important;
    transition: none !important;
  }

  .done .cat-spark {
    opacity: 1;
  }
}
</style>
