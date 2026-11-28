<script setup lang="ts">
const { priceFilter } = useSiteConfig()
const search = useSearchStore()
const catalog = useCatalogStore()
const isOpen = ref(false)
const panelId = useId()
const fromMovedLast = ref(false)
const root = useTemplateRef('root')

const bounds = computed(() => {
  const prices = catalog.shownProducts.map(product => product.price)
  return prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : null
})
const min = computed(() => bounds.value?.min ?? 0)
const max = computed(() => bounds.value?.max ?? 0)
const from = ref(search.price?.from ?? min.value)
const to = ref(search.price?.to ?? max.value)
const fillStyle = computed(() => {
  const span = max.value - min.value || 1
  return {
    left: `${((from.value - min.value) / span) * 100}%`,
    right: `${((max.value - to.value) / span) * 100}%`,
  }
})

function apply(nextFrom: number, nextTo: number) {
  from.value = nextFrom
  to.value = nextTo
}

function confirm() {
  search.price = from.value <= min.value && to.value >= max.value ? null : { from: from.value, to: to.value }
  isOpen.value = false
}

function clamp(value: number, low: number, high: number) {
  return Math.min(Math.max(Math.round(value), low), high)
}

function moveFrom(event: Event) {
  const input = event.target as HTMLInputElement
  fromMovedLast.value = true
  apply(clamp(input.valueAsNumber, min.value, to.value), to.value)
  input.value = String(from.value)
}

function moveTo(event: Event) {
  const input = event.target as HTMLInputElement
  fromMovedLast.value = false
  apply(from.value, clamp(input.valueAsNumber, from.value, max.value))
  input.value = String(to.value)
}

function commitFrom(event: Event) {
  const input = event.target as HTMLInputElement
  apply(clamp(input.valueAsNumber || min.value, min.value, to.value), to.value)
  input.value = String(from.value)
}

function commitTo(event: Event) {
  const input = event.target as HTMLInputElement
  apply(from.value, clamp(input.valueAsNumber || max.value, from.value, max.value))
  input.value = String(to.value)
}

// pointerdown, not click: a slider dragged past the panel ends in a click outside it
function closeOutside(event: PointerEvent) {
  if (isOpen.value && !root.value?.contains(event.target as Node)) {
    isOpen.value = false
  }
}

onMounted(() => document.addEventListener('pointerdown', closeOutside))
onBeforeUnmount(() => document.removeEventListener('pointerdown', closeOutside))

watch(
  () => search.price,
  price => {
    from.value = price?.from ?? min.value
    to.value = price?.to ?? max.value
  }
)

watch(isOpen, open => {
  if (open) {
    from.value = search.price?.from ?? min.value
    to.value = search.price?.to ?? max.value
  }
})

watch(bounds, () => {
  from.value = search.price?.from ?? min.value
  to.value = search.price?.to ?? max.value
})
</script>

<template>
  <div
    v-if="priceFilter"
    ref="root"
    class="price-filter"
  >
    <button
      type="button"
      class="price-filter__toggle"
      :aria-controls="panelId"
      :aria-expanded="isOpen"
      @click="isOpen = !isOpen"
    >
      {{ priceFilter.label }}
    </button>
    <div
      v-if="isOpen && bounds"
      :id="panelId"
      class="price-filter-panel"
      role="group"
      aria-label="Фільтр по ціні"
    >
      <div class="price-filter-panel-slider">
        <span class="price-filter-panel-slider__track" />
        <span
          class="price-filter-panel-slider__fill"
          :style="fillStyle"
        />
        <input
          type="range"
          :class="['price-filter-panel-slider__thumb', { top: fromMovedLast }]"
          :min="min"
          :max="max"
          step="1"
          :value="from"
          aria-label="Повзунок ціни від"
          @input="moveFrom"
        />
        <input
          type="range"
          class="price-filter-panel-slider__thumb"
          :min="min"
          :max="max"
          step="1"
          :value="to"
          aria-label="Повзунок ціни до"
          @input="moveTo"
        />
      </div>
      <div class="price-filter-panel-fields">
        <label class="price-filter-panel-fields__field">
          <span>від</span>
          <input
            type="number"
            inputmode="numeric"
            class="price-filter-panel-fields__input"
            :min="min"
            :max="to"
            :value="from"
            aria-label="Ціна від, грн"
            @change="commitFrom"
          />
        </label>
        <label class="price-filter-panel-fields__field">
          <span>до</span>
          <input
            type="number"
            inputmode="numeric"
            class="price-filter-panel-fields__input"
            :min="from"
            :max="max"
            :value="to"
            aria-label="Ціна до, грн"
            @change="commitTo"
          />
        </label>
      </div>
      <button
        type="button"
        class="price-filter-panel__apply"
        @click="confirm"
      >
        Застосувати
      </button>
    </div>
  </div>
</template>

<style scoped>
.price-filter {
  display: grid;
  justify-items: center;
}

.price-filter__toggle {
  width: calc(50% - 6px);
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

.price-filter__toggle:hover,
.price-filter__toggle[aria-expanded='true'] {
  background: var(--color-action-hover);
  border-color: var(--color-accent);
}

.price-filter__toggle:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.price-filter-panel {
  width: 100%;
  max-width: 420px;
  margin-top: 8px;
  padding: 16px 18px 14px;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-raised);
}

.price-filter-panel-slider {
  position: relative;
  height: 28px;
}

.price-filter-panel-slider__track,
.price-filter-panel-slider__fill {
  position: absolute;
  top: 12px;
  height: 4px;
  border-radius: 2px;
}

.price-filter-panel-slider__track {
  right: 0;
  left: 0;
  background: color-mix(in srgb, var(--color-text) 15%, var(--color-bg));
}

.price-filter-panel-slider__fill {
  background: var(--color-accent);
}

.price-filter-panel-slider__thumb {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 28px;
  margin: 0;
  background: none;
  appearance: none;
  pointer-events: none;
}

.price-filter-panel-slider__thumb.top {
  z-index: 1;
}

.price-filter-panel-slider__thumb::-webkit-slider-runnable-track {
  height: 28px;
  background: none;
}

.price-filter-panel-slider__thumb::-moz-range-track {
  height: 28px;
  background: none;
}

.price-filter-panel-slider__thumb::-webkit-slider-thumb {
  width: 24px;
  height: 24px;
  margin-top: 2px;
  background: var(--color-bg);
  border: 3px solid var(--color-accent);
  border-radius: 50%;
  appearance: none;
  pointer-events: auto;
  cursor: grab;
}

.price-filter-panel-slider__thumb::-moz-range-thumb {
  box-sizing: border-box;
  width: 24px;
  height: 24px;
  background: var(--color-bg);
  border: 3px solid var(--color-accent);
  border-radius: 50%;
  pointer-events: auto;
  cursor: grab;
}

.price-filter-panel-slider__thumb:focus-visible {
  outline: none;
}

.price-filter-panel-slider__thumb:focus-visible::-webkit-slider-thumb {
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-accent) 35%, transparent);
}

.price-filter-panel-slider__thumb:focus-visible::-moz-range-thumb {
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-accent) 35%, transparent);
}

.price-filter-panel-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 12px;
}

.price-filter-panel-fields__field {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--color-text-muted);
  font-size: 13px;
  font-weight: 600;
}

.price-filter-panel-fields__input {
  width: 100%;
  min-width: 0;
  min-height: 40px;
  padding: 6px 8px;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-sm);
  color: var(--color-text);
  font-family: inherit;
  font-size: 16px;
  font-weight: 700;
  text-align: center;
  appearance: textfield;
}

.price-filter-panel-fields__input::-webkit-outer-spin-button,
.price-filter-panel-fields__input::-webkit-inner-spin-button {
  margin: 0;
  appearance: none;
}

.price-filter-panel-fields__input:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 1px;
}

.price-filter-panel__apply {
  width: 100%;
  min-height: 44px;
  margin-top: 12px;
  background: var(--color-cta);
  border: 0;
  border-radius: var(--radius-sm);
  color: var(--color-button-text);
  font: 800 15px/1.2 var(--font-body);
  cursor: pointer;
}
</style>
