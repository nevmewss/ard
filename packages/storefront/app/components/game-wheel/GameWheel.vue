<script setup lang="ts">
const emit = defineEmits<{ spin: []; done: [] }>()

const SPIN_MS = 4600
const CALM_MS = 300
const PRIZE_SECTOR_CENTER = 315
const TURNS = 6
const JITTER = 30

const angle = ref(0)
const spinning = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

function start() {
  if (spinning.value) {
    return
  }
  spinning.value = true
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const jitter = Math.round(Math.random() * JITTER * 2) - JITTER
  angle.value = 360 * TURNS + (360 - PRIZE_SECTOR_CENTER) + jitter
  emit('spin')
  timer = setTimeout(() => emit('done'), calm ? CALM_MS : SPIN_MS)
}

onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="game-wheel">
    <div class="game-wheel__stage">
      <span
        class="game-wheel__pointer"
        aria-hidden="true"
      />
      <svg
        class="game-wheel__disc"
        :style="{ transform: `rotate(${angle}deg)` }"
        viewBox="-100 -100 200 200"
        role="img"
        aria-label="5 мл, 10 мл, 100 мл, безкоштовна доставка"
        focusable="false"
      >
        <path
          d="M0 0L0 -96A96 96 0 0 1 96 0Z"
          fill="#d60000"
        />
        <path
          d="M0 0L96 0A96 96 0 0 1 0 96Z"
          fill="#ffffff"
        />
        <path
          d="M0 0L0 96A96 96 0 0 1 -96 0Z"
          fill="#d60000"
        />
        <path
          d="M0 0L-96 0A96 96 0 0 1 0 -96Z"
          fill="#ffffff"
        />
        <circle
          r="96"
          fill="none"
          stroke="#d60000"
          stroke-width="4"
        />
        <circle
          r="9"
          fill="#101820"
        />
        <g
          font-family="Arial, sans-serif"
          font-weight="700"
          text-anchor="middle"
        >
          <text
            x="42"
            y="-36"
            font-size="16"
            fill="#ffffff"
          >
            10 МЛ
          </text>
          <text
            x="46"
            y="36"
            font-size="9"
            fill="#d60000"
          >
            <tspan x="46">БЕЗКОШТОВНА</tspan>
            <tspan
              x="46"
              dy="12"
            >
              ДОСТАВКА
            </tspan>
          </text>
          <text
            x="-42"
            y="48"
            font-size="16"
            fill="#ffffff"
          >
            100 МЛ
          </text>
          <text
            x="-42"
            y="-36"
            font-size="16"
            fill="#d60000"
          >
            5МЛ
          </text>
        </g>
      </svg>
    </div>
    <button
      type="button"
      class="game-wheel__spin"
      :disabled="spinning"
      @click="start"
    >
      КРУТИТИ
    </button>
  </div>
</template>

<style scoped>
.game-wheel {
  font-family: Arial, sans-serif;
  text-align: center;
}

/* the disc's square, turned by 45 degrees, is wider than a phone screen; without clipping the page scrolls sideways */
.game-wheel__stage {
  position: relative;
  width: min(300px, 78vw);
  margin: 0 auto;
  padding-top: 14px;
  overflow: hidden;
}

.game-wheel__pointer {
  position: absolute;
  top: 0;
  left: 50%;
  z-index: 1;
  width: 0;
  height: 0;
  margin-left: -13px;
  border-top: 26px solid #101820;
  border-right: 13px solid transparent;
  border-left: 13px solid transparent;
}

.game-wheel__disc {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 1;
  transform-origin: 50% 50%;
  transition: transform 4.5s cubic-bezier(0.17, 0.67, 0.12, 0.99);
}

.game-wheel__spin {
  min-width: calc(180px * 0.85);
  min-height: calc(46px * 0.85);
  margin-top: 14px;
  padding: calc(10px * 0.85) calc(24px * 0.85);
  background: #0c0c0c;
  border: 0;
  border-radius: 8px;
  color: #fff;
  font:
    800 calc(15px * 0.85) / 1.2 Arial,
    sans-serif;
  letter-spacing: 0.06em;
  cursor: pointer;
  animation: game-wheel-blink 1.8s ease-in-out infinite;
}

.game-wheel__spin:not(:focus-visible) {
  outline: 1px solid #fff;
  outline-offset: -4px;
}

.game-wheel__spin:disabled {
  background: #8d8d8d;
  cursor: default;
  animation: none;
}

@keyframes game-wheel-blink {
  0%,
  100% {
    background-color: #0c0c0c;
  }

  50% {
    background-color: #4a4a4a;
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-wheel__disc {
    transition: none;
  }

  .game-wheel__spin {
    animation: none;
  }
}
</style>
