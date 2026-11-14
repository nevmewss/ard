<script setup lang="ts">
type Prize = { kind: string; label: string }

const { prize, prizes = null } = defineProps<{ prize: string; prizes?: Prize[] | null }>()
const emit = defineEmits<{ spin: []; done: [] }>()

const DEFAULT_CARDS: Prize[] = [
  { kind: '10', label: '10 МЛ' },
  { kind: 'sale', label: '-10%' },
  { kind: '5', label: '5 МЛ' },
  { kind: 'ship', label: 'БЕЗКОШ­ТОВНА ДОСТАВКА' },
  { kind: 'sale', label: '-5%' },
]
const CARDS: Prize[] = prizes ?? DEFAULT_CARDS
const LAST_SLOT = CARDS.length - 1
const SWEEP_MS = 400
const SHOW_MS = 3600
const FLIP_MS = 600
const SWAPS = 8
const SWAP_MS = 350
const GIFT_DELAY_MS = 700

const stage = ref<'running' | 'showing' | 'shuffling' | 'waiting' | 'picking' | 'won'>('running')
const share = ref(0)
const order = ref(CARDS.map((_, index) => index))
const picked = ref(-1)
const slots = computed(() => CARDS.map((_, index) => order.value.indexOf(index)))
const lit = computed(() => (stage.value === 'running' ? Math.round(share.value * LAST_SLOT) : -1))
const open = computed(() => stage.value === 'running' || stage.value === 'showing')
let frameId = 0
let timer: ReturnType<typeof setTimeout> | undefined
let reduceMotion = false

function run(now: number) {
  const phase = (now / SWEEP_MS) % 2
  share.value = phase < 1 ? phase : 2 - phase
  frameId = requestAnimationFrame(run)
}

function swap() {
  const a = randomInt(0, LAST_SLOT)
  const b = (a + randomInt(1, LAST_SLOT)) % CARDS.length
  const next = [...order.value]
  ;[next[a], next[b]] = [next[b]!, next[a]!]
  order.value = next
}

function shuffle(left: number) {
  if (left === 0) {
    stage.value = prize ? 'picking' : 'waiting'
    return
  }
  swap()
  timer = setTimeout(() => shuffle(left - 1), SWAP_MS)
}

function start() {
  if (stage.value !== 'running') {
    return
  }
  cancelAnimationFrame(frameId)
  stage.value = 'showing'
  emit('spin')
  timer = setTimeout(() => {
    stage.value = 'shuffling'
    timer = setTimeout(() => shuffle(reduceMotion ? 0 : SWAPS), FLIP_MS)
  }, SHOW_MS)
}

function pick(card: number) {
  if (stage.value !== 'picking') {
    return
  }
  picked.value = card
  stage.value = 'won'
  timer = setTimeout(() => emit('done'), GIFT_DELAY_MS)
}

watch(
  () => prize,
  () => {
    if (stage.value === 'waiting') {
      stage.value = 'picking'
    }
  }
)

onMounted(() => {
  reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!reduceMotion) {
    frameId = requestAnimationFrame(run)
  }
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frameId)
  clearTimeout(timer)
})
</script>

<template>
  <p class="game-find__title">Знайди флакон</p>
  <p class="game-find__hint">Натисніть ОТРИМАТИ ПРИЗ і після перемішування натисніть на картку</p>
  <div class="game-find-run">
    <span
      v-if="stage === 'running'"
      class="game-find-run__marker"
      :style="{ '--share': share }"
      aria-hidden="true"
    />
    <div class="game-find-run__cards">
      <button
        v-for="(card, index) in CARDS"
        :key="card.label"
        type="button"
        :class="[
          'game-find-card',
          {
            open: open || index === picked,
            lit: index === lit,
            lift: stage === 'picking',
            won: index === picked,
            ship: card.kind === 'ship',
          },
        ]"
        :style="{ '--slot': slots[index] }"
        :disabled="stage !== 'picking'"
        :aria-label="`Картка ${slots[index]! + 1}`"
        @click="pick(index)"
      >
        <span
          class="game-find-card__back"
          aria-hidden="true"
        >
          ?
        </span>
        <span class="game-find-card__front">
          <PrizeBottle
            v-if="index === picked"
            class="game-find-card__bottle"
            :volume="prize"
          />
          <template v-else>{{ card.label }}</template>
        </span>
      </button>
    </div>
  </div>
  <button
    type="button"
    :class="['game-find__start', { pick: stage === 'picking' }]"
    :disabled="stage !== 'running'"
    @click="start"
  >
    {{ stage === 'picking' ? 'НАТИСНИ НА КАРТКУ' : 'ОТРИМАТИ ПРИЗ' }}
  </button>
</template>

<style scoped>
.game-find__title {
  margin: 0;
  color: var(--color-text);
  font-size: 20px;
  font-weight: 900;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.game-find__hint {
  margin: 4px 0 16px;
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 700;
}

.game-find-run {
  --gap: 6px;
  --card: calc((100% - 4 * var(--gap)) / 5);

  position: relative;
  max-width: 340px;
  margin: 6px auto 16px;
  padding: 12px 0 4px;
}

.game-find-run__marker {
  position: absolute;
  top: 0;
  left: calc(var(--card) / 2 + (100% - var(--card)) * var(--share));
  width: 0;
  height: 0;
  border: 8px solid transparent;
  border-top: 10px solid var(--color-accent);
  border-bottom: 0;
  transform: translateX(-50%);
  pointer-events: none;
}

.game-find-run__cards {
  position: relative;
  height: 84px;
}

.game-find-card {
  position: absolute;
  top: 0;
  left: calc(var(--slot) * (var(--card) + var(--gap)));
  width: var(--card);
  height: 100%;
  padding: 0;
  background: none;
  border: 0;
  perspective: 400px;
  cursor: pointer;
  transition:
    left 0.3s cubic-bezier(0.4, 0, 0.2, 1),
    transform 0.2s;
}

.game-find-card:disabled {
  cursor: default;
}

.game-find-card__back,
.game-find-card__front {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 4px 2px;
  border: 2px solid var(--color-line);
  border-radius: 12px;
  backface-visibility: hidden;
  transition:
    transform 0.45s,
    background-color 0.1s,
    border-color 0.1s,
    color 0.1s;
}

.game-find-card__back {
  background: var(--color-inverse-bg);
  border-color: var(--color-inverse-bg);
  color: var(--color-cta);
  font-size: 30px;
  font-weight: 900;
}

.game-find-card__front {
  background: var(--color-bg-soft);
  color: var(--color-text-muted);
  font-size: 11px;
  font-weight: 900;
  line-height: 1.05;
  text-align: center;
  text-transform: uppercase;
  transform: rotateY(180deg);
}

.game-find-card.open .game-find-card__back {
  transform: rotateY(180deg);
}

.game-find-card.open .game-find-card__front {
  transform: rotateY(360deg);
}

.game-find-card.ship .game-find-card__front {
  font-size: 9px;
  line-height: 1.15;
}

.game-find-card.lit {
  transform: scale(1.06);
}

.game-find-card.lit .game-find-card__front {
  background: var(--color-accent);
  border-color: var(--color-accent);
  box-shadow: 0 0 18px color-mix(in srgb, var(--color-accent) 55%, transparent);
  color: var(--color-inverse-text);
}

.game-find-card.lift {
  transform: translateY(-6px);
}

.game-find-card.won {
  transform: scale(1.1);
}

.game-find-card.won .game-find-card__front {
  background: color-mix(in srgb, var(--color-accent) 6%, var(--color-bg));
  border-color: var(--color-accent);
  box-shadow: 0 0 22px color-mix(in srgb, var(--color-accent) 60%, transparent);
  color: var(--color-accent);
}

.game-find-card__bottle {
  width: 34px;
  height: 40px;
}

.game-find__start {
  min-width: 150px;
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
  animation: game-find-blink 1.8s ease-in-out infinite;
}

.game-find__start:disabled {
  background: var(--color-text-muted);
  animation: none;
  cursor: default;
}

.game-find__start.pick {
  background: var(--color-accent);
  outline-color: transparent;
  color: var(--color-inverse-text);
  animation: game-find-pick-blink 1s ease-in-out infinite;
}

@keyframes game-find-blink {
  0%,
  100% {
    background-color: var(--color-action);
  }

  50% {
    background-color: color-mix(in srgb, var(--color-action) 70%, var(--color-bg));
  }
}

@keyframes game-find-pick-blink {
  0%,
  100% {
    background-color: var(--color-accent);
  }

  50% {
    background-color: color-mix(in srgb, var(--color-accent) 60%, var(--color-bg));
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-find-card,
  .game-find-card__back,
  .game-find-card__front {
    transition: none;
  }

  .game-find__start,
  .game-find__start.pick {
    animation: none;
  }
}
</style>
