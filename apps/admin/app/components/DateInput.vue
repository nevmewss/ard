<script setup lang="ts">
// A date field for the filters. iPhone (owner 09.12): "Сбросить" in the date wheel did nothing. Safari empties the field
// without an input event, or puts back the date the page was loaded with (the value attribute of the server render).
// So the field is also read when the wheel closes (change, blur), and the server-rendered attribute is dropped.
const props = defineProps<{ modelValue: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const field = useTemplateRef<{ inputRef: HTMLInputElement | null }>('field')

function sync(value: string) {
  if (value !== props.modelValue) {
    emit('update:modelValue', value)
  }
}

function syncFrom(event: Event) {
  sync((event.target as HTMLInputElement).value)
}

onMounted(() => {
  const input = field.value?.inputRef
  if (input) {
    // the reset goes to the default value; without the attribute that is an empty field
    input.removeAttribute('value')
    input.value = props.modelValue
  }
})
</script>

<template>
  <UInput
    ref="field"
    :model-value="modelValue"
    type="date"
    @update:model-value="sync(String($event ?? ''))"
    @change="syncFrom"
    @blur="syncFrom"
  />
</template>
