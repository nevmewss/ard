<script setup lang="ts">
const isOpen = ref(false)
const root = useTemplateRef('root')
const toast = useTemplateRef('toast')

function closeOutside(event: MouseEvent) {
  if (isOpen.value && !root.value?.contains(event.target as Node)) {
    isOpen.value = false
  }
}

function onSent() {
  isOpen.value = false
  toast.value?.show('Дякуємо! Ми скоро вам зателефонуємо.')
}

onMounted(() => document.addEventListener('click', closeOutside))
onBeforeUnmount(() => document.removeEventListener('click', closeOutside))
</script>

<template>
  <div
    ref="root"
    class="header-replace"
  >
    <button
      type="button"
      class="header-replace__toggle"
      :aria-expanded="isOpen"
      @click="isOpen = !isOpen"
    >
      ЗАМІНИТИ АРОМАТ
    </button>
    <p class="header-replace__caption">Не сподобався аромат? Натисніть кнопку - відправимо аромат за свій рахунок</p>
    <div
      v-if="isOpen"
      class="header-replace-panel"
    >
      <HeaderLeadForm
        kind="replace"
        @sent="onSent"
      />
    </div>
    <HeaderToast ref="toast" />
  </div>
</template>

<style scoped>
.header-replace {
  position: relative;
  min-width: 0;
}

.header-replace__toggle {
  display: block;
  width: 100%;
  min-height: 36px;
  padding: 8px 10px;
  background: var(--color-action);
  border: 1px solid var(--color-action);
  border-radius: var(--radius-sm);
  color: var(--color-action-text);
  font-family: inherit;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
  cursor: pointer;
}

.header-replace__toggle:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.header-replace__caption {
  margin: 5px 0 0;
  color: var(--color-text);
  font-size: 8.5px;
  font-weight: 600;
  line-height: 1.3;
}

.header-replace-panel {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 51;
  width: calc(200% + 12px);
  max-height: 70vh;
  padding: 8px;
  overflow-y: auto;
  overscroll-behavior: contain;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-floating);
}

@media (min-width: 640px) {
  .header-replace__toggle {
    min-height: 40px;
    font-size: 14px;
  }

  .header-replace__caption {
    font-size: 11px;
  }

  .header-replace-panel {
    width: 100%;
  }
}
</style>
