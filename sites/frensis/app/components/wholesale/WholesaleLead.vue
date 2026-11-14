<script setup lang="ts">
const isOpen = ref(false)
const root = useTemplateRef('root')
const toast = useTemplateRef<{ show: (message: string) => void }>('toast')
const panel = useTemplateRef('panel')

watch(panel, opened => opened?.scrollIntoView({ behavior: 'smooth', block: 'center' }))

function closeOutside(event: MouseEvent) {
  if (isOpen.value && !root.value?.contains(event.target as Node)) {
    isOpen.value = false
  }
}

function onSent() {
  isOpen.value = false
  toast.value?.show('Дякуємо! Заявку надіслано.')
}

onMounted(() => document.addEventListener('click', closeOutside))
onBeforeUnmount(() => document.removeEventListener('click', closeOutside))
</script>

<template>
  <div
    ref="root"
    class="wholesale-lead"
  >
    <div class="wholesale-lead-anchor">
      <button
        type="button"
        class="wholesale-lead__toggle"
        :aria-expanded="isOpen"
        @click="isOpen = !isOpen"
      >
        ЗАЛИШИТИ ЗАЯВКУ
      </button>
      <div
        v-if="isOpen"
        ref="panel"
        class="wholesale-lead-panel"
      >
        <HeaderLeadForm
          kind="wholesale"
          with-message
          @sent="onSent"
        />
      </div>
    </div>
    <p class="wholesale-lead__note">ДЛЯ ОПТОВИКІВ ВІД (25 000 ГРН)</p>
    <HeaderToast ref="toast" />
  </div>
</template>

<style scoped>
.wholesale-lead {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.wholesale-lead-anchor {
  position: relative;
}

.wholesale-lead-panel {
  position: absolute;
  top: 100%;
  left: 0;
  z-index: 3;
  width: min(360px, calc(100vw - 28px));
  max-height: 70vh;
  margin-top: 6px;
  padding: 8px;
  overflow-y: auto;
  overscroll-behavior: contain;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-floating);
}

.wholesale-lead__note {
  margin: 0;
}
</style>
