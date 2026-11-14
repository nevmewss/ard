<script setup lang="ts">
const emit = defineEmits<{ submit: [code: string] }>()
const model = defineModel<string>({ default: '' })
const inputs = useTemplateRef<HTMLInputElement[]>('inputs')

const digits = computed(() => Array.from({ length: 4 }, (_, index) => model.value[index] ?? ''))

function focusAt(index: number) {
  inputs.value?.[Math.min(index, 3)]?.focus()
}

function onInput(index: number, event: Event) {
  const field = event.target as HTMLInputElement
  const typed = field.value.replace(/\D/g, '')
  const next = (model.value.slice(0, index) + typed + model.value.slice(index + 1)).slice(0, 4)
  model.value = next
  field.value = next[index] ?? ''
  if (typed) {
    focusAt(index + typed.length)
  }
  if (next.length === 4) {
    emit('submit', next)
  }
}

function onKeydown(index: number, event: KeyboardEvent) {
  if (event.key === 'Backspace' && !digits.value[index] && index > 0) {
    model.value = model.value.slice(0, index - 1)
    focusAt(index - 1)
  }
}
</script>

<template>
  <div class="cabinet-code">
    <input
      v-for="position in 4"
      ref="inputs"
      :key="position"
      class="cabinet-code__digit"
      type="text"
      inputmode="numeric"
      autocomplete="one-time-code"
      maxlength="4"
      :aria-label="`Цифра ${position} з 4`"
      :value="digits[position - 1]"
      @input="onInput(position - 1, $event)"
      @keydown="onKeydown(position - 1, $event)"
      @focus="($event.target as HTMLInputElement).select()"
    />
  </div>
</template>

<style scoped>
.cabinet-code {
  display: flex;
  gap: var(--cc-gap, 10px);
}

.cabinet-code__digit {
  width: var(--cc-size, 56px);
  height: calc(var(--cc-size, 56px) * 1.15);
  padding: 0;
  background: var(--cc-bg, #fff);
  border: var(--cc-border, 1px solid var(--color-line-strong));
  border-radius: var(--cc-radius, 14px) !important;
  color: var(--cc-text, var(--color-text));
  font: 500 var(--cc-font, 26px) / 1 var(--font-body);
  text-align: center;
}

.cabinet-code__digit:focus {
  outline: 2px solid var(--cc-focus, var(--color-accent));
  outline-offset: 2px;
}
</style>
