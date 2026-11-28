<script setup lang="ts">
const { stripVisible, press, closeStrip } = usePwa()
const { brand } = useSiteConfig()
</script>

<template>
  <div
    v-if="stripVisible"
    class="pwa-install-bar"
  >
    <img
      class="pwa-install-bar__logo"
      src="/icon-192.png"
      alt=""
      width="32"
      height="32"
    />
    <p class="pwa-install-bar__text">Встановити додаток {{ brand.name }}. Замовлення в додатку дешевше</p>
    <button
      type="button"
      class="pwa-install-bar__press"
      @click="press"
    >
      Встановити
    </button>
    <button
      type="button"
      class="pwa-install-bar__close"
      aria-label="Закрити"
      @click="closeStrip"
    >
      ✕
    </button>
  </div>
</template>

<style scoped>
.pwa-install-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 4px 4px 4px 8px;
  background: var(--color-accent);
  color: var(--color-inverse-text);
}

.pwa-install-bar__logo {
  flex: none;
  width: 32px;
  height: 32px;
  padding: 2px;
  background: #fff;
  border-radius: 4px;
  object-fit: contain;
}

.pwa-install-bar__text {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: normal;
  line-height: 1.2;
}

.pwa-install-bar__press {
  flex: none;
  min-height: 32px;
  padding: 0 10px;
  background: var(--color-action);
  border: 2px solid var(--color-inverse-text);
  border-radius: 4px;
  color: var(--color-action-text);
  font: 800 11px/1 var(--font-body);
  letter-spacing: normal;
  text-transform: uppercase;
  cursor: pointer;
}

.pwa-install-bar__close {
  flex: none;
  width: 32px;
  height: 44px;
  padding: 0;
  background: none;
  border: 0;
  color: inherit;
  font-size: 14px;
  opacity: 0.8;
  cursor: pointer;
}
</style>
