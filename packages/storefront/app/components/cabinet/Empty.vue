<script setup lang="ts">
const { state, close } = useCabinet()
const { orders } = useCabinetData()
</script>

<template>
  <div
    v-if="state.authed && state.me && !orders.length"
    class="cabinet-empty"
  >
    <p class="cabinet-empty__text">Замовлень поки немає</p>
    <button
      type="button"
      class="cabinet-empty__button"
      @click="close"
    >
      До каталогу
    </button>
  </div>
</template>

<style scoped>
.cabinet-empty {
  display: grid;
  justify-items: center;
  gap: 18px;
  padding: 44px 16px 36px;
  text-align: center;
}

.cabinet-empty__text {
  margin: 0;
  color: var(--color-text);
  font-size: 18px;
  font-weight: 700;
}

.cabinet-empty__button {
  min-height: 46px;
  padding: 0 32px;
  background: var(--cabinet-cta-bg);
  border: 1px solid var(--cabinet-cta-line);
  border-radius: var(--cabinet-cta-radius) !important;
  box-shadow: 0 6px 14px -6px color-mix(in srgb, var(--cabinet-cta-glow) 55%, transparent);
  color: var(--cabinet-cta-text);
  font: 800 13px/1 var(--font-body);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  cursor: pointer;
}
</style>
