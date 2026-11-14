<script setup lang="ts">
import type { JournalEntry } from '@limans/contracts/admin-journal'

const props = defineProps<{ entries: JournalEntry[]; total: number; pageSize: number; sku?: string }>()
const page = defineModel<number>('page', { required: true })

const isNarrow = useIsNarrow()

// while searching every entry starts open, so the set holds the ones the user flipped
const flipped = ref(new Set<number>())

watch(
  () => props.sku,
  () => {
    flipped.value = new Set()
  }
)

function isOpen(entry: JournalEntry): boolean {
  return flipped.value.has(entry.id) !== Boolean(props.sku)
}

function toggle(entry: JournalEntry) {
  const next = new Set(flipped.value)
  if (!next.delete(entry.id)) {
    next.add(entry.id)
  }
  flipped.value = next
}

const monthNames = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
]

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

function dayLabel(iso: string): string {
  const date = new Date(iso)
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (isSameDay(date, today)) {
    return 'Сегодня'
  }
  if (isSameDay(date, yesterday)) {
    return 'Вчера'
  }
  return `${date.getDate()} ${monthNames[date.getMonth()]}`
}

type DayGroup = { label: string; entries: JournalEntry[] }

const groups = computed<DayGroup[]>(() => {
  const list: DayGroup[] = []
  for (const entry of props.entries) {
    const label = dayLabel(entry.at)
    const last = list[list.length - 1]
    if (last && last.label === label) {
      last.entries.push(entry)
    } else {
      list.push({ label, entries: [entry] })
    }
  }
  return list
})
</script>

<template>
  <div class="journal-table">
    <UEmpty
      v-if="groups.length === 0"
      icon="i-lucide-inbox"
      title="Записей не найдено"
    />
    <template v-else-if="isNarrow">
      <div
        v-for="group in groups"
        :key="group.label"
        class="journal-table-day"
      >
        <h3 class="journal-table-day__title">{{ group.label }}</h3>
        <ul class="journal-table-day-entries">
          <JournalEntryItem
            v-for="entry in group.entries"
            :key="entry.id"
            :entry="entry"
            :open="isOpen(entry)"
            :sku="sku"
            @toggle="toggle(entry)"
          />
        </ul>
      </div>
    </template>
    <div
      v-else
      class="journal-table__scroll"
    >
      <table class="journal-table__table">
        <thead>
          <tr>
            <th>Время</th>
            <th>Кто</th>
            <th>Сайт</th>
            <th>Что сделал</th>
            <th class="chevron-col"><span class="sr-only">Подробности</span></th>
          </tr>
        </thead>
        <tbody
          v-for="group in groups"
          :key="group.label"
        >
          <tr class="journal-table__day">
            <th colspan="5">{{ group.label }}</th>
          </tr>
          <JournalEntryItem
            v-for="entry in group.entries"
            :key="entry.id"
            :entry="entry"
            :open="isOpen(entry)"
            :sku="sku"
            @toggle="toggle(entry)"
          />
        </tbody>
      </table>
    </div>
    <UPagination
      v-if="total > pageSize"
      v-model:page="page"
      :total="total"
      :items-per-page="pageSize"
      :sibling-count="isNarrow ? 1 : 2"
      class="journal-table__pagination"
    />
  </div>
</template>

<style scoped>
.journal-table {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.journal-table-day {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.journal-table-day__title {
  color: var(--ui-text-muted);
  font-size: 13px;
  font-weight: 600;
}

.journal-table-day-entries {
  display: flex;
  flex-direction: column;
}

@media (max-width: 1023px) {
  .journal-table__scroll {
    overflow-x: auto;
  }
}

.journal-table__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}

.journal-table__table thead th {
  position: sticky;
  top: calc(-1 * var(--admin-body-pad));
  z-index: 2;
  padding: 10px 12px;
  background: var(--ui-bg);
  box-shadow: inset 0 -1px 0 var(--ui-border);
  color: var(--ui-text-muted);
  font-size: 12px;
  font-weight: 500;
  text-align: left;
  white-space: nowrap;
}

.journal-table__table :deep(td) {
  padding: var(--admin-row-pad) 12px;
  border-bottom: 1px solid var(--ui-border);
  vertical-align: middle;
}

.journal-table__table :deep(.muted) {
  color: var(--ui-text-muted);
}

.journal-table__table :deep(.strong) {
  font-weight: 600;
}

.journal-table__table :deep(.nowrap) {
  white-space: nowrap;
}

.journal-table__table :deep(.chevron-col) {
  width: 40px;
  padding-left: 0;
}

.journal-table__table thead th:nth-child(1) {
  width: 72px;
}

.journal-table__table thead th:nth-child(2) {
  width: 160px;
}

.journal-table__table thead th:nth-child(3) {
  width: 170px;
}

.journal-table__day th {
  padding: 18px 12px 6px;
  border-bottom: 1px solid var(--ui-border);
  color: var(--ui-text-muted);
  font-size: 13px;
  font-weight: 600;
  text-align: left;
}

.journal-table__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 4px;
}
</style>
