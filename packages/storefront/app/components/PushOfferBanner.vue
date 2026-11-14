<script setup lang="ts">
const { variant } = defineProps<{ variant: 'pending' | 'delivery' | 'wheel' }>()
const store = usePushOfferStore()
const { openPending } = usePushOffer()
</script>

<template>
  <div
    v-if="variant === 'pending' && store.pending"
    class="push-offer-banner pending"
  >
    <p class="push-offer-banner__text">У вас є пропозиція: {{ store.pending.text }}</p>
    <button
      type="button"
      class="push-offer-banner__button"
      @click="openPending"
    >
      Відкрити
    </button>
  </div>
  <p
    v-else-if="variant === 'delivery'"
    class="push-offer-banner delivery"
  >
    <svg
      class="push-offer-banner__icon"
      viewBox="0 0 24 24"
      width="22"
      height="22"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M3 6h11v10H3zM14 9h4l3 3v4h-7" />
      <circle
        cx="7.5"
        cy="17.5"
        r="1.8"
      />
      <circle
        cx="17.5"
        cy="17.5"
        r="1.8"
      />
    </svg>
    <span class="push-offer-banner__text">Безкоштовна доставка</span>
  </p>
  <button
    v-else-if="variant === 'wheel'"
    type="button"
    class="push-offer-banner wheel"
    @click="store.popup = 'wheel'"
  >
    <span class="push-offer-banner__text">Крутіть барабан</span>
    <span aria-hidden="true">→</span>
  </button>
</template>

<style scoped>
.push-offer-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  box-sizing: border-box;
  margin: 0;
}

.push-offer-banner__text {
  margin: 0;
  font-weight: 800;
  line-height: 1.3;
}

.push-offer-banner.pending {
  position: relative;
  z-index: 1;
  justify-content: space-between;
  padding: 8px 12px;
  background: var(--color-action);
  border-bottom: 1px solid var(--color-action-line);
  color: var(--color-action-text);
  font-size: 14px;
}

.push-offer-banner__button {
  flex: none;
  min-height: 34px;
  padding: 6px 14px;
  background: var(--color-action-text);
  border: 0;
  border-radius: var(--radius-sm);
  color: var(--color-action);
  font: 800 13px/1.2 var(--font-body);
  cursor: pointer;
}

.push-offer-banner.delivery,
.push-offer-banner.wheel {
  width: 100%;
  padding: 10px 12px;
  background: color-mix(in srgb, var(--color-accent) 7%, var(--color-bg));
  border: 2px solid var(--color-accent);
  border-radius: var(--radius);
  color: var(--color-accent);
  font-size: 14px;
}

.push-offer-banner.wheel {
  justify-content: space-between;
  font-family: inherit;
  cursor: pointer;
}

.push-offer-banner__icon {
  flex: none;
}
</style>
