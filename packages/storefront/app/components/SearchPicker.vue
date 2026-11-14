<script setup lang="ts">
const { kind, pinned = false } = defineProps<{ kind: 'brand' | 'note'; pinned?: boolean }>()
const { searchPicker } = useSiteConfig()
const search = useSearchStore()
const catalog = useCatalogStore()
const isOpen = defineModel<boolean>('open', { default: false })
const root = useTemplateRef('root')

const items = computed(() =>
  [
    ...new Set(catalog.shownProducts.flatMap(product => (kind === 'brand' ? [product.brand] : product.aromaGroups))),
  ].sort((a, b) => a.localeCompare(b, 'uk'))
)
const chosen = computed(() => (kind === 'brand' ? search.brand : search.note))

function choose(item: string) {
  search.query = ''
  search.brand = kind === 'brand' ? item : ''
  search.note = kind === 'note' ? item : ''
  isOpen.value = false
}

function closeOutside(event: MouseEvent) {
  if (!pinned && isOpen.value && !root.value?.contains(event.target as Node)) {
    isOpen.value = false
  }
}

onMounted(() => document.addEventListener('click', closeOutside))
onBeforeUnmount(() => document.removeEventListener('click', closeOutside))
</script>

<template>
  <div
    ref="root"
    class="search-picker"
  >
    <button
      type="button"
      class="search-picker__toggle"
      :aria-expanded="isOpen"
      @click="isOpen = !isOpen"
    >
      {{ kind === 'brand' ? searchPicker.brandLabel : searchPicker.noteLabel }}
    </button>
    <div
      v-if="isOpen"
      class="search-picker-panel"
      role="group"
      :aria-label="kind === 'brand' ? 'Доступні бренди' : 'Доступні ноти'"
    >
      <button
        v-for="item in items"
        :key="item"
        type="button"
        class="search-picker-panel__item"
        :aria-pressed="item === chosen"
        @click="choose(item)"
      >
        {{ item }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.search-picker {
  position: relative;
}

.search-picker__toggle {
  width: 100%;
  min-height: 46px;
  padding: 10px 12px;
  background: var(--color-action);
  border: 1px solid var(--color-action);
  border-radius: var(--radius-sm);
  outline: 1px solid var(--color-action-line);
  outline-offset: -4px;
  color: var(--color-action-text);
  font-family: inherit;
  font-size: 14px;
  font-weight: 700;
  text-align: center;
  text-transform: uppercase;
  cursor: pointer;
  transition:
    background 0.15s ease,
    border-color 0.15s ease;
}

.search-picker__toggle:hover,
.search-picker__toggle[aria-expanded='true'] {
  background: var(--color-action-hover);
  border-color: var(--color-accent);
}

.search-picker__toggle:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.search-picker-panel {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  left: 0;
  z-index: 51;
  display: grid;
  gap: 4px;
  max-height: 210px;
  padding: 8px;
  overflow: auto;
  overscroll-behavior: contain;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-raised);
}

.search-picker-panel__item {
  width: 100%;
  min-height: 32px;
  padding: 6px 8px;
  background: var(--color-bg);
  border: 0;
  border-bottom: 1px solid var(--color-line);
  color: var(--color-text);
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

.search-picker-panel__item:hover,
.search-picker-panel__item:focus-visible,
.search-picker-panel__item[aria-pressed='true'] {
  background: color-mix(in srgb, var(--color-bg-soft) 40%, var(--color-bg));
  outline: none;
  color: var(--color-accent);
}
</style>
