<script setup lang="ts">
const { title, slug } = defineProps<{ title: string; slug: string }>()
const emit = defineEmits<{ close: [] }>()
const dialog = useTemplateRef('dialog')
const html = ref('')
const failed = ref(false)

trackOpenWindow(ref(true))

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    emit('close')
  }
}

onMounted(async () => {
  document.addEventListener('keydown', closeOnEscape)
  dialog.value?.focus({ preventScroll: true })
  try {
    html.value = await loadInfoText(slug)
  } catch {
    failed.value = true
  }
})
onBeforeUnmount(() => document.removeEventListener('keydown', closeOnEscape))
</script>

<template>
  <div
    class="info-window"
    role="dialog"
    aria-modal="true"
    :aria-label="title"
  >
    <div
      class="info-window__backdrop"
      @click="emit('close')"
    />
    <div
      ref="dialog"
      class="info-window-dialog"
      tabindex="-1"
    >
      <button
        type="button"
        class="info-window-dialog__close"
        aria-label="Закрити вікно"
        @click="emit('close')"
      >
        ×
      </button>
      <!-- eslint-disable vue/no-v-html -- the text is the site's own static file from public/info -->
      <section
        v-if="html"
        class="info-window-dialog__text"
        v-html="html"
      />
      <!-- eslint-enable vue/no-v-html -->
      <p
        v-else-if="failed"
        class="info-window-dialog__text"
      >
        Не вдалося завантажити текст. Спробуйте ще раз.
      </p>
    </div>
  </div>
</template>

<style scoped>
.info-window {
  position: fixed;
  inset: 0;
  z-index: 300;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 10px;
}

.info-window__backdrop {
  position: absolute;
  inset: 0;
  background: var(--color-backdrop);
}

.info-window-dialog {
  position: relative;
  width: 100%;
  max-width: 760px;
  max-height: calc(100dvh - 20px);
  padding: 22px 16px 18px;
  overflow-y: auto;
  overscroll-behavior: contain;
  background: var(--color-bg);
  border-radius: 12px;
  outline: none;
  box-shadow: var(--shadow-floating);
}

.info-window-dialog__close {
  position: absolute;
  top: 6px;
  right: 7px;
  width: 36px;
  height: 36px;
  padding: 0;
  background: var(--color-bg);
  border: 2px solid var(--color-line-strong);
  border-radius: 50%;
  color: var(--color-text-muted);
  font-size: 24px;
  line-height: 1;
  cursor: pointer;
}

.info-window-dialog__close:hover,
.info-window-dialog__close:focus-visible {
  color: var(--color-accent);
}

.info-window-dialog__close:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 1px;
}

.info-window-dialog__text {
  margin: 0;
  padding: 30px 4px 6px;
  color: var(--color-text);
  font-size: 16px;
  font-weight: 300;
  line-height: 1.55;
  text-align: left;
}

.info-window-dialog__text :deep(strong) {
  font-weight: 700;
}

@media (min-width: 641px) {
  .info-window-dialog__text {
    padding: 34px 16px 12px;
    font-size: 18px;
  }
}

@media (max-width: 520px) {
  .info-window {
    align-items: flex-end;
    padding: 0;
  }

  .info-window-dialog {
    max-height: 94dvh;
    padding: 20px 14px calc(16px + env(safe-area-inset-bottom));
    border-radius: 15px 15px 0 0;
  }
}
</style>
