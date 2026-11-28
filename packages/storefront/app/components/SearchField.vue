<script setup lang="ts">
const emit = defineEmits<{ press: []; focus: []; blur: [] }>()
const { search: config } = useSiteConfig()
const search = useSearchStore()
const input = useTemplateRef('input')

function clearPicks() {
  search.brand = ''
  search.note = ''
}

function clear() {
  search.query = ''
  clearPicks()
  input.value?.focus()
}

defineExpose({ focus: () => input.value?.focus({ preventScroll: true }) })
</script>

<template>
  <div
    class="search-field"
    role="search"
  >
    <span
      class="search-field__icon"
      aria-hidden="true"
    >
      ⌕
    </span>
    <input
      ref="input"
      v-model="search.query"
      type="search"
      class="search-field__input"
      :placeholder="config.placeholder"
      aria-label="Пошук"
      autocomplete="off"
      @input="clearPicks"
      @pointerdown.passive="emit('press')"
      @touchstart.passive="emit('press')"
      @focus="emit('focus')"
      @blur="emit('blur')"
    />
    <button
      v-if="search.query"
      type="button"
      class="search-field__clear"
      aria-label="Очистити пошук"
      @click="clear"
    >
      ×
    </button>
  </div>
</template>

<style scoped>
.search-field {
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 42px;
  padding: 5px 10px;
  background: var(--color-bg);
  border: 3px solid var(--color-text);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-raised);
}

.search-field:focus-within {
  border-color: var(--color-accent);
  box-shadow:
    0 0 0 3px color-mix(in srgb, var(--color-accent) 12%, transparent),
    var(--shadow-raised);
}

.search-field__icon {
  flex: 0 0 auto;
  color: var(--color-text);
  font-size: 24px;
  line-height: 1;
  transform: rotate(-20deg);
}

.search-field__input {
  flex: 1;
  min-width: 0;
  height: 32px;
  padding: 5px 2px;
  background: var(--color-bg);
  border: 0;
  outline: none;
  color: var(--color-text);
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.01em;
}

.search-field__input::placeholder {
  color: var(--color-text);
  font-size: clamp(11px, 3.4vw, 16px);
  opacity: 1;
}

.search-field__clear {
  flex: 0 0 32px;
  width: 32px;
  height: 32px;
  padding: 0;
  background: transparent;
  border: 0;
  color: var(--color-text-muted);
  font-size: 24px;
  line-height: 1;
  cursor: pointer;
}

.search-field__input::-webkit-search-cancel-button {
  display: none;
  appearance: none;
}

@media (min-width: 520px) {
  .search-field {
    min-height: 46px;
    padding: 6px 12px;
  }
}

@media (min-width: 960px) {
  .search-field {
    min-height: 48px;
  }
}
</style>
