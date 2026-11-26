<script setup lang="ts">
import { LABEL_SECTION_TITLES, LABEL_SECTIONS, type LabelSection } from '@limans/domain/site-settings'
import type { PropType } from 'vue'
import type { MatrixAddress, MatrixRange, MatrixValue } from './SiteMatrix.vue'

// type null: an empty cell is null, which a constructor list would reject at runtime
const props = defineProps({
  kind: { type: String as PropType<'number' | 'range' | 'text' | 'addresses' | 'sections'>, required: true },
  modelValue: { type: null as unknown as PropType<MatrixValue>, required: true },
  label: { type: String, required: true },
  tone: { type: String as PropType<'common' | 'own'>, default: 'common' },
  error: { type: Boolean, default: false },
  autofocus: { type: Boolean, default: false },
  normalize: { type: Function as PropType<(text: string) => string>, default: undefined },
  wide: { type: Boolean, default: false },
})
const emit = defineEmits<{ 'update:modelValue': [value: MatrixValue]; done: [] }>()

const textUi = computed(() =>
  props.tone === 'own'
    ? { base: 'bg-[var(--admin-own-bg)] font-semibold' }
    : { base: 'border-[var(--ui-border-accented)] h-[34px]' }
)

const inputUi = computed(() =>
  props.tone === 'own'
    ? { base: 'bg-[var(--admin-own-bg)] font-semibold text-right' }
    : { base: 'border-[var(--ui-border-accented)] h-[34px] text-right' }
)

function toText(value: MatrixValue) {
  return value === null || typeof value === 'object' ? '' : String(value)
}

const pickedSections = computed(() => (props.modelValue ?? []) as string[])

function toggleSection(section: LabelSection) {
  const picked = pickedSections.value
  emit(
    'update:modelValue',
    LABEL_SECTIONS.filter(item => (item === section ? !picked.includes(item) : picked.includes(item)))
  )
}

const modalOpen = ref(props.autofocus && props.kind === 'addresses')
const addressList = computed(() => (Array.isArray(props.modelValue) ? (props.modelValue as MatrixAddress[]) : []))
const addressSummary = computed(() => plural(addressList.value.length, 'адрес', 'адреса', 'адресов'))

function closeModal() {
  modalOpen.value = false
  emit('done')
}

function applyAddresses(addresses: MatrixAddress[]) {
  modalOpen.value = false
  emit('update:modelValue', addresses)
  emit('done')
}

function commitText() {
  const normalized = props.normalize ? props.normalize(text.value) : text.value.trim()
  text.value = normalized
  if (normalized !== props.modelValue) {
    emit('update:modelValue', normalized)
  }
  emit('done')
}

function onTextInput(value: string | number) {
  text.value = String(value)
  if (live.value && text.value !== props.modelValue) {
    emit('update:modelValue', text.value)
  }
}

function rangeText(edge: 'min' | 'max') {
  const value = props.modelValue as MatrixRange | null
  return value ? String(value[edge]) : ''
}

const minText = ref(rangeText('min'))
const maxText = ref(rangeText('max'))

const text = ref(toText(props.modelValue))
// the inherited cell swaps itself for the own cell on the first emitted value, which would drop focus mid-typing
const live = computed(() => !props.autofocus)
const field = ref<{ inputRef: HTMLInputElement | null } | null>(null)

function numberOf(raw: string) {
  return raw === '' ? null : Number(raw)
}

function matchesTyped(value: MatrixValue) {
  if (props.kind === 'number') {
    return numberOf(text.value) === value
  }
  if (props.kind === 'range') {
    const range = value as MatrixRange | null
    return minText.value === String(range?.min ?? '') && maxText.value === String(range?.max ?? '')
  }
  return text.value === value
}

watch(
  () => props.modelValue,
  value => {
    if (live.value && matchesTyped(value)) {
      return
    }
    text.value = toText(value)
    minText.value = rangeText('min')
    maxText.value = rangeText('max')
  }
)

onMounted(() => {
  if (props.autofocus && rangeBox.value) {
    rangeBox.value.querySelector('input')?.focus()
  } else if (props.autofocus) {
    field.value?.inputRef?.focus()
    field.value?.inputRef?.select()
  }
})

function onInput(event: Event) {
  const input = event.target as HTMLInputElement
  input.value = input.value.replace(/\D/g, '')
  text.value = input.value
  if (live.value) {
    emitNumber()
  }
}

function onRangeInput(event: Event, edge: 'min' | 'max') {
  const input = event.target as HTMLInputElement
  input.value = input.value.replace(/\D/g, '')
  ;(edge === 'min' ? minText : maxText).value = input.value
  if (live.value && minText.value !== '' && maxText.value !== '') {
    emitRange()
  }
}

const rangeBox = ref<HTMLElement | null>(null)

function onRangeFocusOut(event: FocusEvent) {
  if (!rangeBox.value?.contains(event.relatedTarget as Node | null)) {
    commitRange()
  }
}

function emitRange() {
  const value = props.modelValue as MatrixRange | null
  if (minText.value !== String(value?.min ?? '') || maxText.value !== String(value?.max ?? '')) {
    emit('update:modelValue', { min: Number(minText.value), max: Number(maxText.value) })
  }
}

function commitRange() {
  emitRange()
  emit('done')
}

function emitNumber() {
  const value = numberOf(text.value)
  if (value !== props.modelValue) {
    emit('update:modelValue', value)
  }
}

function commit() {
  emitNumber()
  void nextTick(() => {
    text.value = toText(props.modelValue)
  })
}
</script>

<template>
  <UInput
    v-if="kind === 'text'"
    ref="field"
    :model-value="text"
    :aria-label="label"
    type="text"
    size="md"
    :ui="textUi"
    :color="error ? 'error' : undefined"
    :highlight="error"
    class="matrix-text-input"
    :class="{ wide }"
    @update:model-value="onTextInput"
    @blur="commitText"
    @keydown.enter="commitText"
  />
  <span
    v-else-if="kind === 'sections'"
    class="matrix-sections"
    :class="{ own: tone === 'own' }"
    role="group"
    :aria-label="label"
  >
    <button
      v-for="section in LABEL_SECTIONS"
      :key="section"
      type="button"
      class="matrix-sections__chip"
      :class="{ active: pickedSections.includes(section) }"
      :aria-pressed="pickedSections.includes(section)"
      @click="toggleSection(section)"
    >
      {{ LABEL_SECTION_TITLES[section] }}
    </button>
  </span>
  <span
    v-else-if="kind === 'addresses'"
    class="matrix-addresses"
  >
    <span class="matrix-addresses__summary">{{ addressSummary }}</span>
    <UButton
      label="Изменить"
      size="xs"
      color="neutral"
      variant="outline"
      :aria-label="`Изменить, ${label}`"
      @click="modalOpen = true"
    />
    <AddressesModal
      :open="modalOpen"
      :title="label"
      :addresses="addressList"
      @close="closeModal"
      @apply="applyAddresses"
    />
  </span>
  <span
    v-else-if="kind === 'range'"
    ref="rangeBox"
    class="matrix-range"
    @focusout="onRangeFocusOut"
  >
    <UInput
      :model-value="minText"
      :aria-label="`${label}, от`"
      type="text"
      inputmode="numeric"
      size="md"
      :ui="inputUi"
      :color="error ? 'error' : undefined"
      :highlight="error"
      class="matrix-value-input"
      @input="(event: Event) => onRangeInput(event, 'min')"
      @keydown.enter="commitRange"
    />
    <span>-</span>
    <UInput
      :model-value="maxText"
      :aria-label="`${label}, до`"
      type="text"
      inputmode="numeric"
      size="md"
      :ui="inputUi"
      :color="error ? 'error' : undefined"
      :highlight="error"
      class="matrix-value-input"
      @input="(event: Event) => onRangeInput(event, 'max')"
      @keydown.enter="commitRange"
    />
  </span>
  <UInput
    v-else
    ref="field"
    :model-value="text"
    :aria-label="label"
    type="text"
    inputmode="numeric"
    size="md"
    :ui="inputUi"
    :color="error ? 'error' : undefined"
    :highlight="error"
    class="matrix-value-input"
    @input="onInput"
    @blur="commit"
    @keydown.enter="commit"
  />
</template>

<style scoped>
.matrix-value-input {
  width: 84px;
}

.matrix-text-input {
  width: 220px;
}

.matrix-text-input.wide {
  width: 340px;
}

.matrix-addresses {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
}

.matrix-sections {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  width: 230px;
}

.matrix-sections.own {
  padding: 4px;
  background: var(--admin-own-bg);
  border-radius: var(--ui-radius);
}

.matrix-sections__chip {
  padding: 3px 10px;
  border: 1px solid var(--ui-border-accented);
  border-radius: calc(var(--ui-radius) * 3);
  background: transparent;
  color: var(--ui-text);
  font-size: 13px;
  cursor: pointer;
}

.matrix-sections__chip.active {
  border-color: var(--ui-primary);
  background: var(--ui-primary);
  color: var(--ui-text-inverted);
}

.matrix-range {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
</style>
