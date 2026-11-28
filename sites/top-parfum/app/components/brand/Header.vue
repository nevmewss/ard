<script setup lang="ts">
const { text } = useSettings()
const phones = computed(() => [text('contacts.phone1'), text('contacts.phone2')].filter(Boolean))
const isCallbackOpen = ref(false)
const isBrandsOpen = ref(false)
const sentCount = ref(0)
const isThanksShown = ref(false)
const callbackPanel = useTemplateRef('callbackPanel')

async function toggleCallback() {
  isCallbackOpen.value = !isCallbackOpen.value
  isBrandsOpen.value = false
  await nextTick()
  callbackPanel.value?.querySelector('input')?.focus()
}

function onSent() {
  sentCount.value += 1
  isThanksShown.value = true
}
</script>

<template>
  <div class="brand-title">
    <p class="brand-title__logo">TOP-PARFUM</p>
    <p class="brand-title__since">Працюємо з 2013 року</p>
  </div>
  <HeaderBar>
    <div class="brand-header-contacts">
      <div class="brand-header-contacts-phones">
        <a
          v-for="phone in phones"
          :key="phone"
          :href="`tel:${phone.replace(/\s/g, '')}`"
          class="brand-header-contacts-phones__phone"
        >
          {{ phone }}
        </a>
      </div>
      <p class="brand-header-contacts__hours">Час роботи магазину 09:00–21:00</p>
    </div>
    <div class="brand-header-actions">
      <button
        type="button"
        class="brand-header-actions__callback"
        :aria-expanded="isCallbackOpen"
        @click="toggleCallback"
      >
        Зворотний зв’язок
      </button>
      <SearchPicker
        v-model:open="isBrandsOpen"
        kind="brand"
        class="brand-header-actions__brands"
        pinned
        @click="isCallbackOpen = false"
      />
      <div
        v-if="isCallbackOpen"
        ref="callbackPanel"
        class="brand-header-actions-panel"
      >
        <div
          v-if="isThanksShown"
          class="brand-header-actions-panel-thanks"
          role="status"
        >
          Дякуємо! Ми скоро вам зателефонуємо.
          <button
            type="button"
            class="brand-header-actions-panel-thanks__close"
            aria-label="Закрити"
            @click="isThanksShown = false"
          >
            ×
          </button>
        </div>
        <HeaderLeadForm
          :key="sentCount"
          kind="callback"
          @sent="onSent"
        />
      </div>
    </div>
  </HeaderBar>
</template>

<style scoped>
.brand-title {
  width: min(100% - 28px, var(--container-width));
  margin: 0 auto;
  padding: 15px 0 12px;
}

.brand-title__logo {
  margin: 0;
  color: #000;
  font-size: 30px;
  font-weight: 800;
  letter-spacing: 0.5px;
}

.brand-title__since {
  margin: 0;
  font-size: 12px;
  font-weight: 500;
  text-transform: uppercase;
}

.brand-header-contacts {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  text-align: center;
}

.brand-header-contacts-phones {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px 16px;
  width: 100%;
  margin-bottom: 2px;
}

.brand-header-contacts-phones__phone {
  color: var(--color-text);
  font-size: 13px;
  font-weight: 700;
  line-height: 1.25;
  text-decoration: none;
  white-space: nowrap;
  transition: color 0.15s ease;
}

.brand-header-contacts-phones__phone:hover,
.brand-header-contacts-phones__phone:focus-visible {
  color: var(--color-accent);
}

.brand-header-contacts__hours {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 12px;
  white-space: nowrap;
}

.brand-header-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 8px 12px;
  max-width: 760px;
  margin: 14px auto 0;
}

.brand-header-actions__brands {
  grid-row: 1 / span 2;
  grid-column: 2;
}

/* The border is the white frame that must stay put while the list scrolls, so the grey line is drawn by the shadow. */
.brand-header-actions__brands :deep(.search-picker-panel) {
  position: static;
  max-height: 208px;
  margin: 9px 1px 1px;
  padding: 0;
  border: 8px solid var(--color-bg);
  border-radius: calc(var(--radius-sm) - 1px);
  box-shadow: 0 0 0 1px var(--color-line-strong);
  animation: brand-header-slide 0.18s ease;
}

.brand-header-actions__callback {
  min-height: 46px;
  padding: 10px 12px;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-sm);
  color: var(--color-text);
  font-size: 14px;
  font-weight: 700;
  text-align: center;
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    color 0.15s ease;
}

.brand-header-actions__callback:hover,
.brand-header-actions__callback[aria-expanded='true'] {
  border-color: var(--color-accent);
  color: var(--color-accent);
}

.brand-header-actions__callback:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.brand-header-actions-panel {
  display: grid;
  gap: 6px;
  padding: 8px;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-sm);
  animation: brand-header-slide 0.18s ease;
}

@keyframes brand-header-slide {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .brand-header-actions-panel,
  .brand-header-actions__brands :deep(.search-picker-panel) {
    animation: none;
  }
}

.brand-header-actions-panel-thanks {
  position: relative;
  padding: 12px 46px 12px 14px;
  background: #eaf7ec;
  border: 1px solid #19a64a;
  border-radius: var(--radius-sm);
  color: #176b2f;
  font-size: 13px;
  text-align: center;
}

.brand-header-actions-panel-thanks__close {
  position: absolute;
  top: 50%;
  right: 8px;
  width: 30px;
  height: 30px;
  padding: 0;
  background: rgba(23, 107, 47, 0.1);
  border: 0;
  border-radius: 50%;
  color: #176b2f;
  font-size: 24px;
  font-weight: 700;
  line-height: 28px;
  cursor: pointer;
  transform: translateY(-50%);
}

@media (min-width: 520px) {
  .brand-header-contacts-phones {
    gap: 6px 22px;
  }

  .brand-header-contacts-phones__phone {
    font-size: 15px;
  }

  .brand-header-contacts__hours {
    margin-top: 4px;
  }
}

@media (min-width: 641px) {
  .brand-title__logo {
    font-size: 42px;
  }
}
</style>
