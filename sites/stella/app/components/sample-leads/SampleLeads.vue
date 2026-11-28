<script setup lang="ts">
type Kind = 'aroma' | 'testers'

const { testerScents } = useSiteConfig()

const testerChoices = testerScents && {
  ...testerScents,
  message: (picked: string[]) =>
    picked.length ? `Хоче спробувати: ${picked.join(', ')}` : 'Хоче отримувати тестові флакони ароматів',
}
const openKind = ref<Kind | null>(null)
const root = useTemplateRef('root')
const toast = useTemplateRef<{ show: (message: string) => void }>('toast')
const panel = useTemplateRef('panel')

watch(panel, opened => opened?.scrollIntoView({ behavior: 'smooth', block: 'center' }))

function toggle(kind: Kind) {
  openKind.value = openKind.value === kind ? null : kind
}

function closeOutside(event: MouseEvent) {
  if (openKind.value && !root.value?.contains(event.target as Node)) {
    openKind.value = null
  }
}

function onSent() {
  openKind.value = null
  toast.value?.show('Дякуємо! Заявку надіслано.')
}

onMounted(() => document.addEventListener('click', closeOutside))
onBeforeUnmount(() => document.removeEventListener('click', closeOutside))
</script>

<template>
  <div
    ref="root"
    class="sample-leads"
  >
    <div class="sample-leads-item">
      <button
        type="button"
        class="sample-leads-item__toggle"
        :aria-expanded="openKind === 'aroma'"
        @click="toggle('aroma')"
      >
        ОТРИМАТИ АРОМАТ
      </button>
      <p class="sample-leads-item__note">НЕ СПОДОБАВСЯ АРОМАТ? МОЖЕМО ВІДПРАВИТИ АРОМАТ ЗА СВІЙ РАХУНОК</p>
    </div>
    <div class="sample-leads-item">
      <button
        type="button"
        class="sample-leads-item__toggle"
        :aria-expanded="openKind === 'testers'"
        @click="toggle('testers')"
      >
        ТЕСТОВІ АРОМАТИ
      </button>
      <p class="sample-leads-item__note">ХОЧУ ОТРИМУВАТИ ТЕСТОВІ ФЛАКОНИ АРОМАТІВ</p>
    </div>
    <div
      v-if="openKind"
      ref="panel"
      :class="['sample-leads-panel', { right: openKind === 'testers' }]"
    >
      <HeaderLeadForm
        :key="openKind"
        :kind="openKind"
        :with-message="openKind === 'aroma'"
        :choices="openKind === 'testers' ? (testerChoices ?? null) : null"
        @sent="onSent"
      />
    </div>
    <HeaderToast ref="toast" />
  </div>
</template>

<style scoped>
.sample-leads {
  position: relative;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 12px;
  align-items: start;
}

.sample-leads-item {
  display: grid;
  gap: 6px;
  min-width: 0;
}

.sample-leads-item__toggle {
  width: 100%;
  min-height: 36px;
  padding: 0 10px;
  cursor: pointer;
}

.sample-leads-item__note {
  margin: 0;
}

.sample-leads-panel {
  position: absolute;
  top: 100%;
  left: 0;
  z-index: 3;
  width: min(360px, 100%);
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

.sample-leads-panel.right {
  right: 0;
  left: auto;
}
</style>
