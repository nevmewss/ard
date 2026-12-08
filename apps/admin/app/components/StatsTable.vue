<script setup lang="ts">
import type { StatsPeriod } from '@limans/contracts/admin-stats'

const props = defineProps<{
  sites: { slug: string; title: string }[]
  current: StatsPeriod
  previous: StatsPeriod
  chosen: string[]
  againstLabel: string
}>()

defineEmits<{ toggle: [slug: string] }>()

const rows = computed(() =>
  props.sites
    .map(site => {
      const value = props.current.sites[site.slug]
      const seconds = statsSeconds(value)
      const before = statsSeconds(props.previous.sites[site.slug])
      const change = seconds != null && before ? roundPercent(((seconds - before) / before) * 100) : null
      return { ...site, visits: value?.visits ?? 0, seconds, change }
    })
    // most visits first (owner 08.12), the longer time breaks a tie
    .sort((a, b) => b.visits - a.visits || (b.seconds ?? -1) - (a.seconds ?? -1))
)

function roundPercent(percent: number): number {
  return Math.sign(percent) * Math.round(Math.abs(percent)) || 0
}

function color(slug: string): string | undefined {
  const order = props.chosen.indexOf(slug)
  return order >= 0 ? statsSiteColor(order) : undefined
}
</script>

<template>
  <table class="stats-table">
    <thead>
      <tr>
        <th>Сайт</th>
        <th class="num">Визиты</th>
        <th class="num">Время</th>
        <th class="num">{{ againstLabel }}</th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="row in rows"
        :key="row.slug"
        :class="{ chosen: chosen.includes(row.slug) }"
        :style="{ '--site-color': color(row.slug) }"
        @click="$emit('toggle', row.slug)"
      >
        <td>
          <button
            type="button"
            class="stats-table__site"
          >
            {{ row.title }}
          </button>
        </td>
        <td class="num">{{ row.visits.toLocaleString('ru') }}</td>
        <td class="num">{{ row.seconds == null ? '-' : formatStatsTime(row.seconds) }}</td>
        <td
          class="num"
          :class="row.change == null ? '' : row.change >= 0 ? 'up' : 'down'"
        >
          {{ row.change == null ? '-' : `${row.change >= 0 ? '+' : ''}${row.change}%` }}
        </td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
.stats-table {
  width: 100%;
  margin-top: 14px;
  border-collapse: collapse;
  font-size: 12.5px;
}

.stats-table th,
.stats-table td {
  padding: 8px 3px;
  border-bottom: 1px solid var(--ui-border);
  text-align: left;
  white-space: nowrap;
}

.stats-table th {
  font-weight: 500;
  color: var(--ui-text-muted);
}

.stats-table tbody tr {
  cursor: pointer;
}

.stats-table .num {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.stats-table .up {
  color: var(--ui-success);
}

.stats-table .down {
  color: var(--ui-error);
}

.stats-table__site {
  text-align: left;
}

.chosen .stats-table__site {
  font-weight: 600;
}

.chosen .stats-table__site::before {
  content: '';
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 6px;
  border-radius: 2px;
  background: var(--site-color);
}

@media (max-width: 767px) {
  .stats-table th:first-child,
  .stats-table td:first-child {
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
</style>
