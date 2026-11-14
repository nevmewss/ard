<script setup lang="ts">
const { sku } = defineProps<{ sku: string; isTop: boolean }>()
const catalog = useCatalogStore()
const { running } = useSuperSale()
const onSale = computed(
  () => running.value && catalog.shownProducts.some(product => product.sku === sku && product.salePrice !== undefined)
)
</script>

<template>
  <div
    v-if="onSale"
    class="card-badge"
  >
    <span class="card-badge__label">
      <b class="card-badge__star">★</b>
      супер знижка
    </span>
  </div>
</template>

<style scoped>
.card-badge {
  position: absolute;
  top: 4px;
  left: 34px;
  z-index: 3;
  display: flex;
  align-items: center;
  height: 28px;
  pointer-events: none;
}

.card-badge__label {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 7px;
  background: #111;
  border-radius: 999px;
  box-shadow: 0 2px 6px rgba(17, 17, 17, 0.25);
  color: #fff;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  white-space: nowrap;
}

.card-badge__star {
  color: #ffc23c;
  font-size: 11px;
  line-height: 1;
}

@container (max-width: 200px) {
  .card-badge__label {
    gap: 2px;
    padding: 2px 3px;
    font-size: 7.5px;
    letter-spacing: 0;
  }

  .card-badge__star {
    font-size: 8.5px;
  }
}
</style>
