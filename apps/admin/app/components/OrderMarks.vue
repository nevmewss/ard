<script setup lang="ts">
defineProps<{ premiumSet: boolean; fop: boolean }>()
</script>

<template>
  <span
    v-if="premiumSet || fop"
    class="order-marks"
  >
    <OrderMark
      v-if="premiumSet"
      kind="set"
    />
    <OrderMark
      v-if="fop"
      kind="fop"
    />
  </span>
</template>

<style scoped>
.order-marks {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
}
</style>
