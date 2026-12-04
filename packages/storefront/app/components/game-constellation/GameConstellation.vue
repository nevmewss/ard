<script setup lang="ts">
const { prize } = defineProps<{ prize: string }>()
const emit = defineEmits<{ spin: []; done: [] }>()

const PRIZES = ['БЕЗКОШТОВНА ДОСТАВКА', '50% ЗНИЖКА', '5 МЛ', '100 МЛ', '10 МЛ']
const VIEW_W = 300
const VIEW_H = 270
const BODY = { x: 64, y: 18, width: 172, height: 230 }
const STARS = [
  { x: 122, y: 18 },
  { x: 178, y: 18 },
  { x: 178, y: 62 },
  { x: 236, y: 90 },
  { x: 236, y: 248 },
  { x: 64, y: 248 },
  { x: 64, y: 90 },
  { x: 122, y: 62 },
]
const OUTLINE = STARS.map(star => `${star.x},${star.y}`).join(' ')
const DUST = Array.from({ length: 26 }, (_, index) => ({
  x: (index * 53 + 11) % VIEW_W,
  y: (index * 97 + 7) % VIEW_H,
  r: 0.7 + ((index * 5) % 7) / 8,
  delay: -((index * 11) % 7) * 0.6,
  duration: 2.6 + ((index * 3) % 5) * 0.7,
}))
const LINE_MS = 250
const SHAKE_MS = 420
const WIN_DELAY_MS = 2800

const label = computed(() => `${prize} МЛ`)
const uid = useId()
const clipId = `constellation-clip-${uid}`
const fillId = `constellation-fill-${uid}`
const glowId = `constellation-glow-${uid}`

const reached = ref(0)
const closing = ref(false)
const won = ref(false)
const shaking = ref(-1)
const shakeId = ref(0)
const missed = ref(false)
let shakeTimer: ReturnType<typeof setTimeout> | undefined
let winTimer: ReturnType<typeof setTimeout> | undefined
let doneTimer: ReturnType<typeof setTimeout> | undefined

const segments = computed(() => {
  const list = STARS.slice(1, reached.value).map((to, index) => ({ from: STARS[index]!, to, closing: false }))
  if (closing.value) {
    list.push({ from: STARS.at(-1)!, to: STARS[0]!, closing: true })
  }
  return list
})

const message = computed(() => {
  if (won.value) {
    return `Сузір'я склалося! Ваш приз - ${label.value}`
  }
  if (missed.value) {
    return 'Не ця зірка - торкніться тієї, що пульсує'
  }
  return `Зірок складено: ${reached.value} з ${STARS.length}`
})

function win() {
  won.value = true
  doneTimer = setTimeout(() => emit('done'), WIN_DELAY_MS)
}

function tap(index: number) {
  if (closing.value || index < reached.value) {
    return
  }
  if (index > reached.value) {
    missed.value = true
    shaking.value = index
    shakeId.value += 1
    clearTimeout(shakeTimer)
    shakeTimer = setTimeout(() => (shaking.value = -1), SHAKE_MS)
    return
  }
  missed.value = false
  if (reached.value === 0) {
    emit('spin')
  }
  reached.value += 1
  if (reached.value < STARS.length) {
    return
  }
  closing.value = true
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  winTimer = setTimeout(win, reduced ? 0 : LINE_MS * 2)
}

onBeforeUnmount(() => {
  clearTimeout(shakeTimer)
  clearTimeout(winTimer)
  clearTimeout(doneTimer)
})
</script>

<template>
  <p class="game-constellation__title">Сузір'я</p>
  <p class="game-constellation__hint">Торкайтеся зірок по черзі - складіть сузір'я і дізнайтеся свій приз</p>
  <div
    class="game-constellation-sky"
    :style="{ aspectRatio: `${VIEW_W} / ${VIEW_H}` }"
  >
    <svg
      class="game-constellation-sky__art"
      :viewBox="`0 0 ${VIEW_W} ${VIEW_H}`"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient
          :id="fillId"
          x1="0"
          y1="1"
          x2="0"
          y2="0"
        >
          <stop
            offset="0"
            stop-color="#8f6bff"
          />
          <stop
            offset="0.55"
            stop-color="#d3a9ee"
          />
          <stop
            offset="1"
            stop-color="#f6e2a4"
          />
        </linearGradient>
        <filter
          :id="glowId"
          filterUnits="userSpaceOnUse"
          x="0"
          y="0"
          :width="VIEW_W"
          :height="VIEW_H"
        >
          <feGaussianBlur
            in="SourceGraphic"
            stdDeviation="2.4"
            result="blur"
          />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <clipPath :id="clipId">
          <polygon :points="OUTLINE" />
        </clipPath>
      </defs>
      <circle
        v-for="(dot, index) in DUST"
        :key="index"
        class="game-constellation-dust"
        :cx="dot.x"
        :cy="dot.y"
        :r="dot.r"
        :style="{ animationDelay: `${dot.delay}s`, animationDuration: `${dot.duration}s` }"
      />
      <g :clip-path="`url(#${clipId})`">
        <rect
          v-if="won"
          class="game-constellation-fill"
          :x="BODY.x"
          :y="BODY.y"
          :width="BODY.width"
          :height="BODY.height"
          :fill="`url(#${fillId})`"
        />
        <rect
          v-if="won"
          class="game-constellation-shine"
          :x="BODY.x"
          :y="BODY.y"
          width="46"
          :height="BODY.height"
        />
      </g>
      <polygon
        v-if="won"
        class="game-constellation-outline"
        :points="OUTLINE"
        :filter="`url(#${glowId})`"
      />
      <g :filter="`url(#${glowId})`">
        <line
          v-for="(segment, index) in segments"
          :key="index"
          :class="['game-constellation-line', { closing: segment.closing }]"
          :x1="segment.from.x"
          :y1="segment.from.y"
          :x2="segment.to.x"
          :y2="segment.to.y"
          pathLength="1"
        />
      </g>
      <g
        v-for="(star, index) in STARS"
        :key="index"
        :transform="`translate(${star.x} ${star.y})`"
      >
        <g
          :key="index === shaking ? shakeId : 0"
          :class="[
            'game-constellation-star',
            { reached: index < reached, next: index === reached && !closing, shake: index === shaking },
          ]"
        >
          <circle
            class="game-constellation-star__ring"
            r="10"
          />
          <circle
            class="game-constellation-star__badge"
            r="10"
          />
          <text
            class="game-constellation-star__number"
            text-anchor="middle"
            dominant-baseline="central"
          >
            {{ index + 1 }}
          </text>
          <path
            class="game-constellation-star__spark"
            d="M0 -9 C1.2 -3 3 -1.2 9 0 C3 1.2 1.2 3 0 9 C-1.2 3 -3 1.2 -9 0 C-3 -1.2 -1.2 -3 0 -9Z"
          />
        </g>
      </g>
      <text
        v-if="won"
        class="game-constellation-label"
        :x="VIEW_W / 2"
        :y="172"
        text-anchor="middle"
        dominant-baseline="central"
      >
        {{ label }}
      </text>
    </svg>
    <button
      v-for="(star, index) in STARS"
      :key="index"
      type="button"
      class="game-constellation-sky__hit"
      :aria-label="`Зірка ${index + 1}`"
      :disabled="won"
      :style="{ left: `${(star.x / VIEW_W) * 100}%`, top: `${(star.y / VIEW_H) * 100}%` }"
      @click="tap(index)"
    />
  </div>
  <p
    class="game-constellation__status"
    aria-live="polite"
  >
    {{ message }}
  </p>
  <div class="game-constellation-prizes">
    <span
      v-for="item in PRIZES"
      :key="item"
      :class="['game-constellation-prizes__item', { won: won && item === label }]"
    >
      {{ item }}
    </span>
  </div>
</template>

<style scoped>
/* overrides.css zeroes every border-radius with !important */
.game-constellation__title {
  margin: 0;
  color: var(--color-text);
  font-family: var(--font-display, inherit);
  font-size: 28px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.game-constellation__hint {
  margin: 6px 0 14px;
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 700;
}

.game-constellation-sky {
  position: relative;
  width: min(calc(100% + 16px), 420px);
  margin: 0 0 0 calc((100% - min(calc(100% + 16px), 420px)) / 2);
  overflow: hidden;
  background:
    radial-gradient(70% 50% at 50% 45%, rgb(150 110 255 / 28%), transparent 75%),
    linear-gradient(180deg, #16113f 0%, #2b2070 62%, #43307f 100%);
  border: 1px solid rgb(243 222 166 / 40%);
  border-radius: 18px !important;
  box-shadow: 0 14px 30px -18px rgb(30 20 90 / 80%);
}

.game-constellation-sky__art {
  display: block;
  width: 100%;
  height: 100%;
}

.game-constellation-sky__hit {
  position: absolute;
  width: 46px;
  height: 46px;
  padding: 0;
  background: transparent;
  border: 0;
  border-radius: 50% !important;
  translate: -50% -50%;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}

.game-constellation-sky__hit:disabled {
  cursor: default;
}

.game-constellation-sky__hit:focus-visible {
  outline: 2px solid var(--color-cta, #d4ae64);
  outline-offset: -4px;
}

.game-constellation-dust {
  fill: #fff;
  opacity: 0.35;
  animation: game-constellation-twinkle 3s ease-in-out infinite;
}

.game-constellation-line {
  stroke: #f6e2a4;
  stroke-linecap: round;
  stroke-width: 2.4;
  stroke-dasharray: 1;
  stroke-dashoffset: 0;
  animation: game-constellation-draw 0.25s ease-out;
}

.game-constellation-line.closing {
  animation-delay: 0.25s;
  animation-fill-mode: backwards;
}

.game-constellation-star__ring,
.game-constellation-star__badge,
.game-constellation-star__number {
  display: none;
}

.game-constellation-star__spark {
  fill: #e9e3ff;
  opacity: 0.8;
  transition:
    fill 0.2s,
    scale 0.2s;
}

.game-constellation-star.reached .game-constellation-star__spark {
  fill: #f6e2a4;
  opacity: 1;
  scale: 1.25;
}

.game-constellation-star.next .game-constellation-star__spark {
  display: none;
}

.game-constellation-star.next .game-constellation-star__ring,
.game-constellation-star.next .game-constellation-star__badge,
.game-constellation-star.next .game-constellation-star__number {
  display: inline;
}

.game-constellation-star__ring {
  fill: none;
  stroke: #f6e2a4;
  stroke-width: 1.6;
  transform-box: fill-box;
  transform-origin: center;
  animation: game-constellation-pulse 1.5s ease-out infinite;
}

.game-constellation-star__badge {
  fill: #f1d37c;
  stroke: #fff6d8;
  stroke-width: 1.4;
}

.game-constellation-star__number {
  fill: #1c1445;
  font-family: var(--font-body, sans-serif);
  font-size: 12px;
  font-weight: 800;
}

.game-constellation-star.shake {
  animation: game-constellation-shake 0.42s ease-in-out;
}

.game-constellation-outline {
  fill: none;
  stroke: #fff6d8;
  stroke-linejoin: round;
  stroke-width: 3;
  animation: game-constellation-glow 0.5s ease-out;
}

.game-constellation-fill {
  transform-box: fill-box;
  transform-origin: 50% 100%;
  animation: game-constellation-rise 0.9s ease-out;
}

.game-constellation-shine {
  fill: rgb(255 255 255 / 38%);
  transform-box: fill-box;
  transform: skewX(-18deg);
  animation: game-constellation-sweep 1.3s ease-in-out 0.4s backwards;
}

.game-constellation-label {
  fill: #fff;
  font-family: var(--font-display, inherit);
  font-size: 40px;
  font-weight: 700;
  letter-spacing: 0.04em;
  paint-order: stroke;
  stroke: rgb(43 32 112 / 55%);
  stroke-linejoin: round;
  stroke-width: 4;
  animation: game-constellation-label 0.5s ease-out 0.6s backwards;
}

.game-constellation__status {
  min-height: 22px;
  margin: 12px 0 10px;
  color: var(--color-text);
  font-size: 14px;
  font-weight: 700;
}

.game-constellation-prizes {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
}

.game-constellation-prizes__item {
  padding: 5px 10px;
  border: 1px solid var(--gold-hairline, rgb(186 146 72 / 40%));
  border-radius: 12px !important;
  color: var(--color-text-muted);
  font-size: 11px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.04em;
  transition:
    background 0.3s,
    color 0.3s,
    box-shadow 0.3s;
}

.game-constellation-prizes__item.won {
  background: var(--color-cta, #d4ae64);
  box-shadow: 0 0 16px color-mix(in srgb, var(--color-cta, #d4ae64) 70%, transparent);
  color: var(--color-action-text, #15110d);
}

@keyframes game-constellation-twinkle {
  0%,
  100% {
    opacity: 0.18;
  }

  50% {
    opacity: 0.85;
  }
}

@keyframes game-constellation-draw {
  from {
    stroke-dashoffset: 1;
  }

  to {
    stroke-dashoffset: 0;
  }
}

@keyframes game-constellation-pulse {
  from {
    opacity: 0.9;
    transform: scale(1);
  }

  to {
    opacity: 0;
    transform: scale(2.1);
  }
}

@keyframes game-constellation-shake {
  0%,
  100% {
    transform: translateX(0);
  }

  20% {
    transform: translateX(-5px);
  }

  40% {
    transform: translateX(5px);
  }

  60% {
    transform: translateX(-3px);
  }

  80% {
    transform: translateX(3px);
  }
}

@keyframes game-constellation-glow {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}

@keyframes game-constellation-rise {
  from {
    transform: scaleY(0);
  }

  to {
    transform: scaleY(1);
  }
}

@keyframes game-constellation-sweep {
  from {
    translate: -60px 0;
  }

  to {
    translate: 230px 0;
  }
}

@keyframes game-constellation-label {
  from {
    opacity: 0;
    transform: translateY(6px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-constellation-dust,
  .game-constellation-line,
  .game-constellation-star__ring,
  .game-constellation-star.shake,
  .game-constellation-outline,
  .game-constellation-fill,
  .game-constellation-label {
    animation: none;
  }

  .game-constellation-shine {
    display: none;
  }
}
</style>
