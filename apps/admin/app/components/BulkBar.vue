<script setup lang="ts">
const props = defineProps<{
  count: number
  totalFiltered: number
  showSelectAll: boolean
}>()
const emit = defineEmits<{
  'price-wizard': []
  clear: []
  'select-all': []
}>()
</script>

<template>
  <div class="bulk-bar">
    <div class="bulk-bar__info">
      <span class="bulk-bar__count">Выбрано {{ props.count }}</span>
      <UButton
        label="Снять выделение"
        color="neutral"
        variant="ghost"
        size="sm"
        @click="emit('clear')"
      />
      <UButton
        v-if="props.showSelectAll"
        :label="`Выбрать все ${props.totalFiltered} по фильтру`"
        color="neutral"
        variant="link"
        size="sm"
        @click="emit('select-all')"
      />
    </div>
    <div class="bulk-bar__actions">
      <UButton
        label="Мастер цен"
        icon="i-lucide-wand-sparkles"
        color="neutral"
        variant="outline"
        @click="emit('price-wizard')"
      />
    </div>
  </div>
</template>

<style scoped>
.bulk-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: min(720px, 100%);
  padding: 12px 16px;
  background: var(--ui-bg);
  border: 1px solid var(--ui-border);
  border-radius: calc(var(--ui-radius) * 3);
  box-shadow: 0 8px 24px oklch(0 0 0 / 0.12);
}

.bulk-bar__info {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.bulk-bar__count {
  font-size: 14px;
  font-weight: 600;
  color: var(--ui-text-highlighted);
  white-space: nowrap;
  margin-right: 4px;
}

.bulk-bar__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
</style>
