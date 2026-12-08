<script setup lang="ts">
import type { StatsPeriodDays, StatsResponse } from '@limans/contracts/admin-stats'
import type { StatsLine } from '~/utils/statsFormat'

const periods: StatsPeriodDays[] = [7, 30, 90]
const REFRESH_MS = 30_000

const api = useAdminApi()
const route = useRoute()
const router = useRouter()
const days = ref<StatsPeriodDays>(30)
const chosen = ref<string[]>([])
const day = computed(() => {
  const value = route.query.day
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null
})

// owner 09.12: any dates, ?from=&to= in the address so the back button and a link keep them
const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
const range = computed(() => {
  const { from, to } = route.query
  return !day.value && isDay(from) && isDay(to) ? { from, to } : null
})
const rangeFrom = ref(range.value?.from ?? '')
const rangeTo = ref(range.value?.to ?? '')
watch(range, value => {
  rangeFrom.value = value?.from ?? ''
  rangeTo.value = value?.to ?? ''
})

// the chosen chips go to the server: the median of several sites together is not a sum of their own
const chosenQuery = computed(() => (chosen.value.length ? { sites: chosen.value.join(',') } : {}))
const query = () => ({
  ...(day.value ? { day: day.value } : range.value ? range.value : { days: days.value }),
  ...chosenQuery.value,
})
const { data, error, status } = await useAsyncData(
  'admin-stats',
  () => api<StatsResponse>('/stats', { query: query() }),
  {
    watch: [days, day, range, chosenQuery],
  }
)
const stats = computed(() => (data.value && 'current' in data.value ? data.value : null))
const date = computed(() => (stats.value && 'date' in stats.value ? stats.value.date : null))
const shownRange = computed(() => (stats.value && 'range' in stats.value ? stats.value.range : null))
// a new key remounts the chart, which resets the picked point; paging the days keeps the key
const chartKey = computed(() =>
  stats.value && 'days' in stats.value
    ? stats.value.days
    : shownRange.value
      ? `${shownRange.value.from}:${shownRange.value.to}`
      : 'hours'
)
const periodLength = computed(() => stats.value?.current.days.length ?? 0)

function applyRange() {
  if (isDay(rangeFrom.value) && isDay(rangeTo.value) && rangeFrom.value <= rangeTo.value) {
    void router.push({ query: { from: rangeFrom.value, to: rangeTo.value } })
  }
}

// the numbers above the chart, of the chosen sites together or of all of them
const total = computed(() => {
  const selected = stats.value?.selected
  if (!selected) {
    return null
  }
  const change = (now: number | null, before: number | null) =>
    now === null || !before ? null : Math.sign(now - before) * Math.round(Math.abs(((now - before) / before) * 100))
  const now = statsSeconds(selected.current)
  return {
    label: chosen.value.length
      ? chosen.value.map(slug => stats.value?.sites.find(site => site.slug === slug)?.title ?? slug).join(', ')
      : 'Все сайты',
    visits: selected.current.visits,
    visitsChange: change(selected.current.visits, selected.previous.visits),
    time: now === null ? '-' : formatStatsTime(now),
    timeChange: change(now, statsSeconds(selected.previous)),
  }
})
const signed = (value: number | null) => (value === null ? '' : `${value >= 0 ? '+' : ''}${value}%`)

// VT-19: not useAsyncData's refresh, because a failed one sets `error`, which replaces the whole card
let refreshing = false
async function refresh() {
  if (document.visibilityState !== 'visible' || refreshing || status.value === 'pending' || error.value) {
    return
  }
  refreshing = true
  const asked = JSON.stringify(query())
  try {
    const fresh = await api<StatsResponse>('/stats', { query: query() })
    if (asked === JSON.stringify(query())) {
      data.value = fresh
    }
  } catch {
    // keep what is on screen
  } finally {
    refreshing = false
  }
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(refresh, REFRESH_MS)
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('keydown', pageByKey)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', refresh)
  window.removeEventListener('keydown', pageByKey)
})

const canPrev = computed(() => !!day.value && day.value > shiftStatsDay(statsToday(), -89))
const canNext = computed(() => !!day.value && day.value < statsToday())

function shiftDay(offset: -1 | 1) {
  if (day.value && (offset < 0 ? canPrev.value : canNext.value)) {
    void router.replace({ query: { day: shiftStatsDay(day.value, offset) } })
  }
}

function pageByKey(event: KeyboardEvent) {
  const target = event.target
  const typing =
    target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  if (typing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return
  }
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    shiftDay(event.key === 'ArrowLeft' ? -1 : 1)
  }
}

function selectPeriod(period: StatsPeriodDays) {
  days.value = period
  if (day.value || range.value) {
    void router.push({ query: {} })
  }
}

const lines = computed<StatsLine[]>(() => {
  if (!stats.value) {
    return []
  }
  const { current, previous } = stats.value
  if (!chosen.value.length) {
    return [
      {
        key: 'previous',
        label: date.value
          ? 'вчера'
          : 'days' in stats.value
            ? `прошлые ${stats.value.days} дней`
            : `прошлые ${periodLength.value} дн.`,
        color: 'var(--ui-border-accented)',
        dashed: true,
        seconds: previous.days.map(day => statsSeconds(day.all)),
      },
      {
        key: 'all',
        label: 'Все сайты',
        color: 'var(--ui-text-highlighted)',
        seconds: current.days.map(day => statsSeconds(day.all)),
      },
    ]
  }
  return chosen.value.map((slug, order) => ({
    key: slug,
    label: stats.value?.sites.find(site => site.slug === slug)?.title ?? slug,
    color: statsSiteColor(order),
    seconds: current.days.map(day => statsSeconds(day.sites[slug])),
  }))
})

function toggleSite(slug: string) {
  chosen.value = chosen.value.includes(slug) ? chosen.value.filter(item => item !== slug) : [...chosen.value, slug]
}
</script>

<template>
  <AdminPanel title="Статистика">
    <div class="stats-page">
      <UFieldGroup class="stats-page__periods">
        <UButton
          v-for="period in periods"
          :key="period"
          :label="`${period} дней`"
          :color="!date && !shownRange && days === period ? 'primary' : 'neutral'"
          :variant="!date && !shownRange && days === period ? 'solid' : 'outline'"
          class="stats-page__period"
          @click="selectPeriod(period)"
        />
      </UFieldGroup>
      <form
        class="stats-page__range"
        @submit.prevent="applyRange"
      >
        <span class="stats-page__range-label">Даты</span>
        <UInput
          v-model="rangeFrom"
          type="date"
          :max="rangeTo || statsToday()"
          aria-label="С какого дня"
          class="stats-page__range-input"
        />
        <span>-</span>
        <UInput
          v-model="rangeTo"
          type="date"
          :min="rangeFrom || undefined"
          :max="statsToday()"
          aria-label="По какой день"
          class="stats-page__range-input"
        />
        <UButton
          type="submit"
          label="Показать"
          :color="shownRange ? 'primary' : 'neutral'"
          :variant="shownRange ? 'solid' : 'outline'"
          :disabled="!rangeFrom || !rangeTo || rangeFrom > rangeTo"
        />
      </form>
      <div
        v-if="date"
        class="stats-page__day-head"
      >
        <UButton
          :label="`← ${days} дней`"
          color="neutral"
          variant="outline"
          @click="selectPeriod(days)"
        />
        <UButton
          label="‹"
          aria-label="Предыдущий день"
          color="neutral"
          variant="outline"
          :disabled="!canPrev"
          @click="shiftDay(-1)"
        />
        <h2 class="stats-page__day-title">{{ formatStatsLongDay(date) }} по часам</h2>
        <UButton
          label="›"
          aria-label="Следующий день"
          color="neutral"
          variant="outline"
          :disabled="!canNext"
          @click="shiftDay(1)"
        />
      </div>
      <UAlert
        v-if="error"
        color="error"
        variant="subtle"
        title="Не удалось загрузить статистику, обновите страницу"
      />
      <div
        v-else-if="stats"
        class="stats-page__card"
      >
        <h2 class="stats-page__title">Среднее время на сайте у тех, кто не заказал</h2>
        <div
          v-if="total"
          class="stats-page__total"
        >
          <p class="stats-page__total-label">
            {{ total.label
            }}{{ shownRange ? `, ${formatStatsDay(shownRange.from)} - ${formatStatsDay(shownRange.to)}` : '' }}
          </p>
          <div class="stats-page__total-numbers">
            <p>
              Посетителей:
              <strong data-key="visits">{{ total.visits.toLocaleString('ru') }}</strong>
              <span
                v-if="total.visitsChange !== null"
                :class="total.visitsChange >= 0 ? 'up' : 'down'"
              >
                {{ signed(total.visitsChange) }}
              </span>
            </p>
            <p>
              Среднее время:
              <strong data-key="time">{{ total.time }}</strong>
              <span
                v-if="total.timeChange !== null"
                :class="total.timeChange >= 0 ? 'up' : 'down'"
              >
                {{ signed(total.timeChange) }}
              </span>
            </p>
          </div>
        </div>
        <div class="stats-page__chips">
          <button
            type="button"
            class="stats-page__chip all"
            :class="{ active: !chosen.length }"
            @click="chosen = []"
          >
            Все сайты
          </button>
          <button
            v-for="site in stats.sites"
            :key="site.slug"
            type="button"
            class="stats-page__chip"
            :class="{ active: chosen.includes(site.slug), first: chosen.indexOf(site.slug) === 0 }"
            :style="{ '--site-color': statsSiteColor(chosen.indexOf(site.slug)) }"
            @click="toggleSite(site.slug)"
          >
            {{ site.title }}
          </button>
        </div>
        <StatsChart
          :key="chartKey"
          :days="stats.current.days.map(point => point.day)"
          :lines="lines"
          :hourly="!!date"
          @page="shiftDay"
          @hours="picked => router.push({ query: { day: picked } })"
        />
        <StatsTable
          :sites="stats.sites"
          :current="stats.current"
          :previous="stats.previous"
          :chosen="chosen"
          :against-label="date ? 'ко вчера' : 'к прошлым'"
          @toggle="toggleSite"
        />
      </div>
    </div>
  </AdminPanel>
</template>

<style scoped>
.stats-page {
  max-width: 760px;
}

.stats-page__periods {
  display: flex;
  width: 100%;
  margin-bottom: 14px;
}

.stats-page__period {
  flex: 1;
  justify-content: center;
}

.stats-page__range {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
}

.stats-page__range-label {
  color: var(--ui-text-muted);
  font-size: 13px;
}

.stats-page__range-input {
  width: 160px;
}

.stats-page__total {
  margin-bottom: 12px;
  padding: 10px 12px;
  border: 2px solid var(--ui-text-highlighted);
  border-radius: 8px;
}

.stats-page__total-label {
  margin-bottom: 4px;
  color: var(--ui-text-muted);
  font-size: 12.5px;
}

.stats-page__total-numbers {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 24px;
  font-size: 15px;
}

.stats-page__total-numbers strong {
  font-size: 18px;
}

.stats-page__total-numbers .up {
  margin-left: 4px;
  color: var(--ui-success);
  font-size: 13px;
}

.stats-page__total-numbers .down {
  margin-left: 4px;
  color: var(--ui-error);
  font-size: 13px;
}

.stats-page__day-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
}

.stats-page__day-title {
  margin: 0 4px;
  font-size: 15px;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}

.stats-page__card {
  padding: 14px;
  border: 1px solid var(--ui-border);
  border-radius: 8px;
}

.stats-page__title {
  margin-bottom: 8px;
  font-size: 15px;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}

.stats-page__chips {
  display: flex;
  gap: 6px;
  margin-bottom: 10px;
  padding-bottom: 4px;
  overflow-x: auto;
  white-space: nowrap;
}

@media (min-width: 640px) {
  .stats-page__chips {
    flex-wrap: wrap;
    overflow-x: visible;
  }
}

.stats-page__chip {
  flex-shrink: 0;
  padding: 4px 10px;
  border: 1px solid var(--ui-border);
  border-radius: 999px;
  font-size: 12.5px;
}

.stats-page__chip.active {
  border-color: transparent;
  background: var(--site-color);
  color: #fff;
}

.stats-page__chip.active.first {
  color: var(--ui-text-inverted);
}

.stats-page__chip.all.active {
  background: var(--ui-bg-inverted);
  color: var(--ui-text-inverted);
}
</style>
