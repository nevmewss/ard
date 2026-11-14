<script setup lang="ts">
const props = defineProps<{ sku: string; stock: AdminStock | null | undefined; hidden: boolean; row?: boolean }>()

const state = computed(() => {
  const states = props.stock?.states
  return states && Object.hasOwn(states, props.sku) ? states[props.sku] : undefined
})

const mark = computed(() => {
  if (!state.value || state.value.state === 'inStock') {
    return undefined
  }
  if (state.value.state === 'out') {
    return 'нет в наличии'
  }
  return state.value.quantity === null ? 'выключен в OpenCart' : `${state.value.quantity} шт, выключен в OpenCart`
})

const plain = computed(() => {
  if (props.stock === undefined) {
    return undefined
  }
  if (!props.stock?.states) {
    return { text: 'нет данных', muted: true }
  }
  if (!state.value) {
    return { text: 'нет в OpenCart', muted: true }
  }
  if (state.value.state === 'inStock') {
    return { text: state.value.quantity === null ? 'в наличии' : `${state.value.quantity} шт`, muted: false }
  }
  return undefined
})
</script>

<template>
  <span
    class="stock-cell"
    :class="{ row }"
  >
    <UBadge
      v-if="mark"
      :label="mark"
      color="warning"
      variant="subtle"
      size="sm"
      class="whitespace-normal text-left"
    />
    <span
      v-if="mark && hidden"
      class="stock-cell__note"
    >
      на сайтах не виден
    </span>
    <span
      v-if="plain"
      class="stock-cell__plain"
      :class="{ muted: plain.muted }"
    >
      {{ plain.text }}
    </span>
  </span>
</template>

<style scoped>
.stock-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
}

.stock-cell.row {
  flex-direction: row;
  align-items: center;
  gap: 8px;
}

.stock-cell__note {
  font-size: 12px;
  color: var(--ui-text-muted);
}

.stock-cell__plain.muted {
  color: var(--ui-text-muted);
}
</style>
