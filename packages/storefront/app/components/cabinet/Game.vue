<script setup lang="ts">
import { kyivMonth } from '@limans/domain/cabinet'

const GAMES = ['flight', 'bombs', 'wheel'] as const
const ROTATION_START = { year: 2026, month: 11 }
const PRIZES = [
  { kind: 'ship', label: 'Безкош­товна доставка' },
  { kind: 'sale', label: '50% знижка' },
  { kind: '5', label: '5 мл' },
  { kind: '100', label: '100 мл' },
  { kind: '10', label: '10 мл' },
]

const { state, play } = useCabinet()
const { win } = useCabinetData()
const route = useRoute()
const { cabinet } = useAppConfig()

const playing = ref(false)
const finished = ref(false)
const attempt = ref(0)
const dayMonth = new Intl.DateTimeFormat('uk', { day: 'numeric', month: 'long' })

const prize = computed(() => String(win.value?.volumeMl ?? ''))
const game = computed(() => {
  const asked = GAMES.find(name => name === route.query.game)
  if (asked) {
    return asked
  }
  const [year, month] = kyivMonth(new Date()).split('-').map(Number)
  return GAMES.at(
    ((year! - ROTATION_START.year) * 12 + month! - ROTATION_START.month + cabinet.gameGroup - 1) % GAMES.length
  )
})
// win.month is "YYYY-MM": day 0 of the next month is the last day of this one
const monthEnd = computed(() => (win.value ? dayMonth.format(monthDate(win.value.month, 0)) : ''))
const nextGame = computed(() => (win.value ? dayMonth.format(monthDate(win.value.month, 1)) : ''))

function monthDate(month: string, day: number): Date {
  const [year, number] = month.split('-').map(Number)
  return new Date(year!, number!, day)
}

// the plate counts the win only once the game has shown it, not while the plane is still flying
let newWin = false

async function spin() {
  playing.value = true
  const had = Boolean(win.value)
  newWin = !had && (await play()) !== null
}

function done() {
  finished.value = true
  if (newWin && state.me) {
    state.me.plates.gifts += 1
    newWin = false
  }
}

function retry() {
  playing.value = false
  state.playFailed = false
  attempt.value += 1
}
</script>

<template>
  <div class="cabinet-game">
    <div
      v-if="state.playFailed"
      class="cabinet-game-won"
    >
      <p class="cabinet-game-won__text">Спробуйте пізніше</p>
      <button
        type="button"
        class="cabinet-game__retry"
        @click="retry"
      >
        Ще раз
      </button>
    </div>
    <template v-else>
      <div
        v-if="!win || playing"
        :key="attempt"
        class="game-shell"
      >
        <GameFlight
          v-if="game === 'flight'"
          :prize="prize"
          :prizes="PRIZES"
          @spin="spin"
          @done="done"
        />
        <GameBombs
          v-else-if="game === 'bombs'"
          :prize="prize"
          :prizes="PRIZES"
          @spin="spin"
          @done="done"
        />
        <GameWheelAnimal
          v-else
          :prize="prize"
          :prizes="PRIZES"
          @spin="spin"
          @done="done"
        />
      </div>
      <div
        v-if="win && (finished || !playing)"
        class="cabinet-game-won"
      >
        <p class="cabinet-game-won__title">Вітаємо! Ваш подарунок - флакон {{ win.volumeMl }} мл</p>
        <p class="cabinet-game-won__text">
          {{
            win.used
              ? 'Подарунок додано до вашого замовлення.'
              : `Діє до ${monthEnd}, додамо до замовлення на ваш номер телефону.`
          }}
        </p>
        <p
          v-if="!finished"
          class="cabinet-game-won__text"
        >
          Наступна гра - з {{ nextGame }}.
        </p>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* the sites set the game colours on .game-shell and also style it as the on-page game block, here only the colours stay */
.cabinet-game .game-shell {
  max-width: none;
  margin: 0;
  padding: 0;
  background: none;
  border: 0;
  border-radius: 0 !important;
  box-shadow: none;
  text-align: center;
}

.cabinet-game-won {
  margin-top: 16px;
  padding: 22px 18px;
  background: color-mix(in srgb, var(--cabinet-frame) 12%, var(--color-bg));
  border: 1px solid color-mix(in srgb, var(--cabinet-frame) 35%, transparent);
  border-radius: var(--cabinet-plate-radius) !important;
  color: var(--color-text);
  text-align: center;
}

.cabinet-game-won__title {
  margin: 0 0 8px;
  font-size: 20px;
  font-weight: 800;
}

.cabinet-game-won__text {
  max-width: 420px;
  margin: 0 auto;
  line-height: 1.5;
}

.cabinet-game__retry {
  margin-top: 12px;
  padding: 0;
  background: none;
  border: 0;
  color: var(--cabinet-mark);
  font: 700 14px/1.3 var(--font-body);
  cursor: pointer;
}
</style>
