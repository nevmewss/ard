<script setup lang="ts">
const { offerVisible, press } = usePwa()
const { brand } = useSiteConfig()
</script>

<template>
  <div
    v-if="offerVisible"
    class="pwa-install-footer"
  >
    <img
      class="pwa-install-footer__logo"
      src="/icon-192.png"
      alt=""
      width="44"
      height="44"
    />
    <p class="pwa-install-footer__text">Встановіть додаток {{ brand.name }}. Замовлення в додатку дешевше</p>
    <button
      type="button"
      class="pwa-install-footer__press"
      @click="press"
    >
      Встановити
    </button>
  </div>
</template>

<style scoped>
.pwa-install-footer {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 20px;
  padding: 10px;
  background: var(--color-accent);
  border-radius: var(--radius);
  color: var(--color-inverse-text);
}

.pwa-install-footer__logo {
  flex: none;
  width: 44px;
  height: 44px;
  padding: 3px;
  background: #fff;
  border-radius: 6px;
  object-fit: contain;
}

.pwa-install-footer__text {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: normal;
  line-height: 1.25;
  text-transform: uppercase;
}

.pwa-install-footer__press {
  flex: none;
  min-height: 40px;
  padding: 0 10px;
  background: var(--color-action);
  border: 2px solid var(--color-inverse-text);
  border-radius: 6px;
  color: var(--color-action-text);
  font: 800 11px/1 var(--font-body);
  letter-spacing: normal;
  text-transform: uppercase;
  cursor: pointer;
}
</style>
