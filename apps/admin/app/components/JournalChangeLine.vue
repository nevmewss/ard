<script setup lang="ts">
import type { JournalChange } from '@limans/contracts/admin-journal'

defineProps<{ change: JournalChange }>()
</script>

<template>
  <li
    v-if="change.lists"
    class="journal-change-line pixels"
  >
    <div class="journal-change-line__list">
      <b>Было</b>
      <span
        v-if="!change.lists.before.length"
        class="journal-change-line__empty"
      >
        пусто
      </span>
      <span
        v-for="id in change.lists.before"
        :key="id"
        class="journal-change-line__id"
        :class="{ removed: !change.lists.after.includes(id) }"
      >
        {{ id }}
      </span>
    </div>
    <div class="journal-change-line__list">
      <b>Стало</b>
      <span
        v-if="!change.lists.after.length"
        class="journal-change-line__empty"
      >
        пусто
      </span>
      <span
        v-for="id in change.lists.after"
        :key="id"
        class="journal-change-line__id"
        :class="{ added: !change.lists.before.includes(id) }"
      >
        {{ id }}
      </span>
    </div>
  </li>
  <li
    v-else
    class="journal-change-line"
  >
    <span class="journal-change-line__field">{{ change.field }}</span>
    <span class="journal-change-line__values">
      <template v-if="change.before !== undefined && change.after !== undefined">
        {{ change.before }} →
        <b>{{ change.after }}</b>
      </template>
      <template v-else-if="change.after !== undefined">
        <span class="journal-change-line__mark">добавлен</span>
        <b>{{ change.after }}</b>
      </template>
      <template v-else>
        <span class="journal-change-line__mark">убран</span>
        <span>{{ change.before }}</span>
      </template>
    </span>
  </li>
</template>

<style scoped>
.journal-change-line {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr);
  justify-content: start;
  align-items: baseline;
  column-gap: 16px;
  padding: 4px 10px;
  font-size: 13px;
}

@media (max-width: 767px) {
  .journal-change-line {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 10px;
  }
}

.journal-change-line.pixels {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

@media (max-width: 767px) {
  .journal-change-line.pixels {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    row-gap: 8px;
  }
}

.journal-change-line__list {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
}

.journal-change-line__id {
  padding: 0 4px;
  border-radius: 4px;
  font-variant-numeric: tabular-nums;
}

.journal-change-line__id.removed {
  background: color-mix(in srgb, var(--ui-error) 14%, transparent);
}

.journal-change-line__id.added {
  background: color-mix(in srgb, var(--ui-success) 14%, transparent);
}

.journal-change-line__empty {
  color: var(--ui-text-muted);
}

.journal-change-line__field {
  font-weight: 600;
  overflow-wrap: anywhere;
}

.journal-change-line__values {
  overflow-wrap: anywhere;
}

.journal-change-line__mark {
  margin-right: 6px;
  color: var(--ui-text-muted);
}
</style>
