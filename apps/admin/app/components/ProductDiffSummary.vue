<script setup lang="ts">
export type ProductDiffItem = {
  field: string
  label: string
  site: string
  siteLabel: string
}

defineProps<{ items: ProductDiffItem[] }>()
const emit = defineEmits<{ select: [item: ProductDiffItem] }>()
</script>

<template>
  <div class="product-diff-summary">
    <span class="product-diff-summary__title">Отличается на сайтах</span>
    <button
      v-for="item in items"
      :key="`${item.field}-${item.site}`"
      type="button"
      class="product-diff-summary__item"
      @click="emit('select', item)"
    >
      <span class="product-diff-summary__dot" />
      {{ item.label }} - {{ item.siteLabel }}
    </button>
  </div>
</template>

<style scoped>
.product-diff-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  font-size: 13px;
}

.product-diff-summary__title {
  color: var(--ui-text-muted);
}

.product-diff-summary__item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--ui-text-highlighted);
  cursor: pointer;
}

.product-diff-summary__item:hover {
  text-decoration: underline;
}

.product-diff-summary__dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--admin-accent);
}
</style>
