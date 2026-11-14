<script setup lang="ts">
import { settingProblem, type SettingProblem } from '@limans/domain/site-settings'

const props = defineProps<{ open: boolean; title: string; text: string }>()
const emit = defineEmits<{ close: []; apply: [value: { title: string; text: string }] }>()

const titleDraft = ref('')
const textDraft = ref('')
const titleTouched = ref(false)
const textTouched = ref(false)

watch(
  () => props.open,
  isOpen => {
    if (isOpen) {
      titleTouched.value = false
      textTouched.value = false
      titleDraft.value = props.title
      textDraft.value = props.text
    }
  },
  { immediate: true }
)

const problemTexts: Partial<Record<SettingProblem, string>> = {
  empty: 'не может быть пустым',
  too_long: 'слишком длинное',
  format: 'в тексте есть перенос строки или невидимый символ, наберите текст заново вручную',
}

const trimmedTitle = computed(() => titleDraft.value.trim())
const trimmedText = computed(() => textDraft.value.trim())
const titleProblem = computed(() => settingProblem('cart.setTitle', trimmedTitle.value))
const textProblem = computed(() => settingProblem('cart.setText', trimmedText.value))
const canApply = computed(() => titleProblem.value === null && textProblem.value === null)

function shown(problem: SettingProblem | null, touched: boolean) {
  return problem && (problem !== 'empty' || touched) ? problemTexts[problem] : undefined
}

function apply() {
  if (canApply.value) {
    emit('apply', { title: trimmedTitle.value, text: trimmedText.value })
  }
}
</script>

<template>
  <UModal
    :open="open"
    title="Название и текст набора"
    description="Название видно в заказе и в сводке оформления, текст - у галочки набора. Одно для всех сайтов"
    @update:open="value => !value && emit('close')"
  >
    <template #body>
      <div class="set-text-modal">
        <UFormField
          label="Название"
          required
          :error="shown(titleProblem, titleTouched)"
        >
          <UInput
            v-model="titleDraft"
            aria-label="Название набора"
            placeholder="Название набора"
            class="set-text-modal__field"
            @blur="titleTouched = true"
          />
        </UFormField>
        <UFormField
          label="Текст у галочки"
          required
          :error="shown(textProblem, textTouched)"
        >
          <UInput
            v-model="textDraft"
            aria-label="Текст набора у галочки"
            placeholder="Текст у галочки набора"
            class="set-text-modal__field"
            @blur="textTouched = true"
          />
        </UFormField>
      </div>
    </template>
    <template #footer>
      <UButton
        label="Применить"
        :disabled="!canApply"
        @click="apply"
      />
      <UButton
        label="Отмена"
        color="neutral"
        variant="soft"
        @click="emit('close')"
      />
    </template>
  </UModal>
</template>

<style scoped>
.set-text-modal {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.set-text-modal__field {
  width: 100%;
}
</style>
