<script setup lang="ts">
import type { AdminProductRow } from '@limans/contracts/admin-products'

defineProps<{
  items: string[]
  products: Map<string, AdminProductRow>
  compact?: boolean
}>()
const emit = defineEmits<{ 'update:items': [items: string[]] }>()
</script>

<template>
  <p
    v-if="items.length === 0"
    class="hits-list empty"
  >
    Товаров с галочкой "В топе" нет
  </p>
  <SortableList
    v-else
    :items="items"
    :item-key="sku => sku"
    :drag-anywhere="compact"
    class="hits-list"
    :class="{ compact }"
    @update:items="value => emit('update:items', value)"
  >
    <template #default="{ item: sku, index, move }">
      <span class="hits-list__position">{{ index + 1 }}</span>
      <img
        v-if="products.get(sku)?.image"
        :src="products.get(sku)?.image ?? undefined"
        class="hits-list__photo"
        alt=""
        draggable="false"
      />
      <span
        v-else
        class="hits-list__photo"
      />
      <div
        v-if="compact"
        class="hits-list__compact-info"
      >
        <span class="hits-list__compact-sku">{{ sku }}</span>
        <span class="hits-list__volume">
          {{ products.get(sku)?.volumeMl ? `${products.get(sku)?.volumeMl} мл` : '' }}
        </span>
      </div>
      <template v-else>
        <div class="hits-list__info">
          <span class="hits-list__title">{{ products.get(sku)?.title }}</span>
          <span class="hits-list__sku">арт. {{ sku }}</span>
        </div>
      </template>
      <div class="hits-list__controls">
        <UTooltip
          text="Выше"
          :delay-duration="0"
        >
          <UButton
            icon="i-lucide-chevron-up"
            color="neutral"
            variant="ghost"
            size="xs"
            :aria-label="`Выше, ${sku}`"
            :disabled="index === 0"
            @click="move(-1)"
          />
        </UTooltip>
        <UTooltip
          text="Ниже"
          :delay-duration="0"
        >
          <UButton
            icon="i-lucide-chevron-down"
            color="neutral"
            variant="ghost"
            size="xs"
            :aria-label="`Ниже, ${sku}`"
            :disabled="index === items.length - 1"
            @click="move(1)"
          />
        </UTooltip>
      </div>
    </template>
  </SortableList>
</template>

<style scoped>
.hits-list.empty {
  color: var(--ui-text-muted);
  font-size: 13px;
}

.hits-list.compact {
  --sortable-handle-icon: 16px;
  max-width: 360px;
}

.hits-list :deep(.sortable-list__row) {
  gap: 10px;
  padding: var(--admin-row-pad) 8px;
  border-bottom: 1px solid var(--ui-border);
}

.hits-list.compact :deep(.sortable-list__row) {
  gap: 8px;
  padding: 2px 8px;
}

.hits-list__position {
  width: 20px;
  color: var(--ui-text-muted);
  text-align: right;
}

.hits-list__photo {
  flex-shrink: 0;
  width: var(--admin-thumb-size);
  height: var(--admin-thumb-size);
  border-radius: var(--ui-radius);
  background: var(--ui-bg-muted);
  object-fit: contain;
}

.hits-list.compact .hits-list__photo {
  width: 20px;
  height: 20px;
}

.hits-list__compact-info {
  display: flex;
  flex: 1;
  align-items: baseline;
  gap: 8px;
}

.hits-list__compact-sku {
  font-size: 13px;
  font-weight: 600;
}

.hits-list__info {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.hits-list__title {
  font-size: 14px;
  font-weight: 500;
}

.hits-list__volume,
.hits-list__sku {
  color: var(--ui-text-muted);
  font-size: 12px;
}

.hits-list__controls {
  display: flex;
  gap: 2px;
}
</style>
