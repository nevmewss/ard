<script setup lang="ts">
import { defineChart, dot, lineY, ruleX } from '@tanstack/charts'
import { decorative } from '@tanstack/charts/mark/decorative'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { scalePoint } from '@tanstack/charts/scales/point'
import type { StatsLine } from '~/utils/statsFormat'

const props = defineProps<{
  days: string[]
  lines: StatsLine[]
  hourly: boolean
}>()

const emit = defineEmits<{ hours: [day: string]; page: [offset: -1 | 1] }>()

// kept as the x value, not the index, so a refresh that shifts the window keeps the point
const picked = ref<string | null>(null)

const lastWithData = computed(() => {
  for (let index = props.days.length - 1; index >= 0; index--) {
    if (props.lines.some(line => !line.dashed && line.seconds[index] != null)) {
      return index
    }
  }
  return -1
})
const selected = computed(() => {
  const index = picked.value === null ? -1 : props.days.indexOf(picked.value)
  return index >= 0 ? index : lastWithData.value
})
const hasData = computed(() => lastWithData.value >= 0)

const strip = computed(() =>
  props.lines
    .map(line => ({ ...line, value: line.seconds[selected.value] }))
    .reverse()
    .map(line => ({
      key: line.key,
      label: line.label,
      color: line.color,
      text: line.value == null ? '-' : formatStatsTime(line.value),
    }))
)

const yAxis = computed(() => {
  let maxMinutes = 0
  for (const line of props.lines) {
    for (const seconds of line.seconds) {
      maxMinutes = Math.max(maxMinutes, (seconds ?? 0) / 60)
    }
  }
  const step = [0.5, 1, 2, 5, 10, 20, 50, 100].find(candidate => Math.ceil(maxMinutes / candidate) <= 4) ?? 100
  const top = Math.max(Math.ceil(maxMinutes / step), 1) * step
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, index) => index * step)
  return { top, ticks }
})

const xTicks = computed(() => {
  const last = props.days.length - 1
  if (props.hourly) {
    return ['00', '06', '12', '18', '23']
  }
  if (last < 7) {
    return props.days
  }
  return [0, Math.round(last / 3), Math.round((2 * last) / 3), last].map(index => props.days[index]!)
})

const definition = computed(() => {
  const rowsOf = (line: StatsLine) =>
    props.days.map((day, index) => ({ day, value: line.seconds[index] == null ? null : line.seconds[index]! / 60 }))
  const marks = hasData.value
    ? props.lines.flatMap(line => {
        const rows = rowsOf(line)
        // a lone day between gaps has no neighbour to connect to, so a line would draw nothing
        const lone = rows.filter(
          (row, index) => row.value != null && rows[index - 1]?.value == null && rows[index + 1]?.value == null
        )
        return [
          lineY(rows, {
            id: `line-${line.key}`,
            x: 'day',
            y: 'value',
            stroke: line.color,
            strokeWidth: line.dashed ? 2 : 2.4,
            strokeDasharray: line.dashed ? '4 3' : undefined,
          }),
          decorative(dot(lone, { id: `lone-${line.key}`, x: 'day', y: 'value', fill: line.color, r: 2.5 })),
        ]
      })
    : []
  const day = props.days[selected.value]
  if (hasData.value && day) {
    marks.push(
      decorative(
        ruleX([day], { id: 'selected-day', stroke: 'var(--ui-text-muted)', strokeDasharray: '3 3', strokeWidth: 1 })
      )
    )
    for (const line of props.lines) {
      const seconds = line.seconds[selected.value]
      if (seconds != null) {
        marks.push(
          decorative(
            dot([{ day, value: seconds / 60 }], {
              id: `dot-${line.key}`,
              x: 'day',
              y: 'value',
              fill: line.color,
              r: 3.5,
            })
          )
        )
      }
    }
  }
  return defineChart({
    marks,
    scales: {
      x: {
        scale: scalePoint().domain(props.days).padding(0),
        axis: {
          line: false,
          ticks: { values: xTicks.value, size: 0, format: props.hourly ? String : formatStatsDay },
          tickLabels: { thin: false },
        },
      },
      y: {
        scale: scaleLinear().domain([0, yAxis.value.top]),
        grid: true,
        axis: { line: false, ticks: { values: yAxis.value.ticks, size: 0, format: formatStatsMinutes } },
      },
    },
    focus: 'group-x',
    maxFocusDistance: Number.POSITIVE_INFINITY,
  })
})

// in the day view a touch drag or a swipe must not move the picked hour, only a tap does; the mouse hover still picks
let touchStart: { x: number; y: number; at: number } | null = null
// the chart re-emits focus-change after a touch ends and after a refetch, so the last pointer type decides, not a touch in progress
let pointerType = 'mouse'
let dragged = false

function touchBegin(event: TouchEvent) {
  const touch = event.touches[0]!
  touchStart = { x: touch.clientX, y: touch.clientY, at: Date.now() }
  dragged = false
}

function touchMove(event: TouchEvent) {
  const touch = event.touches[0]!
  if (touchStart && Math.hypot(touch.clientX - touchStart.x, touch.clientY - touchStart.y) > 10) {
    dragged = true
  }
}

function touchEnd(event: TouchEvent) {
  const touch = event.changedTouches[0]!
  if (!props.hourly || !touchStart) {
    return
  }
  const dx = touch.clientX - touchStart.x
  const dy = touch.clientY - touchStart.y
  if (Date.now() - touchStart.at < 600 && Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) {
    emit('page', dx > 0 ? -1 : 1)
  }
  touchStart = null
}

function seePointer(event: PointerEvent) {
  pointerType = event.pointerType
}

function pickOnFocus(point: { xValue?: unknown } | null) {
  if (!(props.hourly && pointerType === 'touch')) {
    pick(point)
  }
}

function pickOnSelect(point: { xValue?: unknown } | null) {
  if (!(props.hourly && dragged)) {
    pick(point)
  }
}

function pick(point: { xValue?: unknown } | null) {
  if (typeof point?.xValue === 'string' && props.days.includes(point.xValue)) {
    picked.value = point.xValue
  }
}
</script>

<template>
  <div class="stats-chart">
    <div class="stats-chart__strip">
      <template v-if="hasData">
        <span class="stats-chart__day">
          {{ hourly ? formatStatsHourRange(days[selected] ?? '') : formatStatsDay(days[selected] ?? '') }}
        </span>
        <span
          v-for="item in strip"
          :key="item.key"
          class="stats-chart__item"
        >
          <i
            class="stats-chart__swatch"
            :style="{ background: item.color }"
          />
          {{ item.label }}
          <b>{{ item.text }}</b>
        </span>
        <button
          v-if="!hourly"
          type="button"
          class="stats-chart__hours"
          @click="emit('hours', days[selected]!)"
        >
          По часам
        </button>
      </template>
      <span
        v-else
        class="stats-chart__day"
      >
        нет визитов
      </span>
    </div>
    <div
      class="stats-chart__plot"
      @touchstart.passive="touchBegin"
      @touchmove.passive="touchMove"
      @touchend="touchEnd"
      @pointerdown.passive="seePointer"
      @pointermove.passive="seePointer"
    >
      <UChart
        :definition="definition"
        :tooltip="false"
        :height="220"
        :aria-label="hourly ? 'Время на сайте по часам' : 'Время на сайте по дням'"
        @focus-change="pickOnFocus"
        @select="pickOnSelect"
      />
    </div>
  </div>
</template>

<style scoped>
.stats-chart__strip {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  min-height: 20px;
  margin-bottom: 6px;
  font-size: 13px;
}

.stats-chart__day {
  color: var(--ui-text-muted);
}

.stats-chart__item b {
  font-weight: 600;
  color: var(--ui-text-highlighted);
}

.stats-chart__swatch {
  display: inline-block;
  width: 10px;
  height: 3px;
  margin-right: 5px;
  border-radius: 2px;
  vertical-align: 3px;
}

.stats-chart__hours {
  margin-left: auto;
  padding: 0 10px;
  border: 1px solid var(--ui-border);
  border-radius: 999px;
  font-size: 12.5px;
}

.stats-chart__plot {
  touch-action: pan-y;
}
</style>
