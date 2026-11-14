<script setup lang="ts">
import type { LeadKind } from '@limans/domain/lead'
import { isValidPhone, PHONE_MASK, phoneDigits } from '@limans/domain/phone'
import { vMaska } from 'maska/vue'

const {
  kind,
  withMessage = false,
  choices = null,
} = defineProps<{
  kind: LeadKind
  withMessage?: boolean
  choices?: { label: string; options: readonly string[]; message: (picked: string[]) => string } | null
}>()
const emit = defineEmits<{ sent: [] }>()

const { sending, send } = useLeadSubmit(kind)
const nameId = useId()
const phoneId = useId()
const messageId = useId()
const name = ref('')
const phone = ref('')
const message = ref('')
const picked = ref<string[]>([])
const error = ref('')

function prefillPhone() {
  if (!phone.value) {
    phone.value = '+38 ('
  }
}

function validationError(): string {
  if (!name.value.trim() || (withMessage && !message.value.trim())) {
    return 'Заповніть, будь ласка, всі поля.'
  }
  if (!isValidPhone(phoneDigits(phone.value))) {
    return 'Введіть коректний номер телефону.'
  }
  return ''
}

async function submit() {
  if (sending.value) {
    return
  }
  error.value = validationError()
  if (error.value) {
    return
  }
  const text = choices
    ? choices.message(choices.options.filter((option: string) => picked.value.includes(option)))
    : withMessage
      ? message.value
      : ''
  if (!(await send({ name: name.value, phone: phone.value, message: text }))) {
    error.value = 'Не вдалося надіслати. Спробуйте ще раз або зателефонуйте нам.'
    return
  }
  emit('sent')
}
</script>

<template>
  <form
    class="header-lead-form"
    novalidate
    @submit.prevent="submit"
  >
    <label
      :for="nameId"
      class="header-lead-form__label"
    >
      Ім’я
    </label>
    <input
      :id="nameId"
      v-model="name"
      class="header-lead-form__input"
      type="text"
      autocomplete="name"
      placeholder="Ім’я"
    />
    <label
      :for="phoneId"
      class="header-lead-form__label"
    >
      Телефон
    </label>
    <input
      :id="phoneId"
      v-model="phone"
      v-maska="PHONE_MASK"
      class="header-lead-form__input"
      type="tel"
      inputmode="tel"
      autocomplete="tel"
      placeholder="Телефон"
      @focus="prefillPhone"
    />
    <template v-if="withMessage">
      <label
        :for="messageId"
        class="header-lead-form__label"
      >
        Текст повідомлення
      </label>
      <textarea
        :id="messageId"
        v-model="message"
        class="header-lead-form__input message"
        rows="3"
        maxlength="2000"
        placeholder="Текст повідомлення"
      />
    </template>
    <fieldset
      v-if="choices"
      class="header-lead-form-choices"
    >
      <legend class="header-lead-form-choices__legend">{{ choices.label }}</legend>
      <label
        v-for="option in choices.options"
        :key="option"
        class="header-lead-form-choices__option"
      >
        <input
          v-model="picked"
          class="header-lead-form-choices__check"
          type="checkbox"
          :value="option"
        />
        <span class="header-lead-form-choices__chip">{{ option }}</span>
      </label>
    </fieldset>
    <p
      v-if="error"
      class="header-lead-form__error"
      role="alert"
    >
      {{ error }}
    </p>
    <button
      type="submit"
      class="header-lead-form__submit"
      :disabled="sending"
      :aria-busy="sending"
    >
      {{ sending ? 'Надсилання…' : 'Надіслати' }}
    </button>
  </form>
</template>

<style scoped>
.header-lead-form {
  display: grid;
  gap: 6px;
}

.header-lead-form__label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.header-lead-form__input {
  width: 100%;
  min-height: 38px;
  padding: 8px 10px;
  background: var(--color-bg-soft);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-sm);
  outline: none;
  color: var(--color-text);
  font-family: inherit;
  font-size: 16px;
}

.header-lead-form__input::placeholder {
  color: var(--color-text-muted);
}

.header-lead-form__input:focus {
  border-color: var(--color-accent);
}

.header-lead-form-choices {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.header-lead-form-choices__legend {
  width: 100%;
  margin-bottom: 4px;
  padding: 0;
  color: var(--color-text-muted);
  font-size: 13px;
}

.header-lead-form-choices__option {
  position: relative;
}

.header-lead-form-choices__check {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}

.header-lead-form-choices__chip {
  display: inline-block;
  padding: 8px 14px;
  background: var(--color-bg-soft);
  border: 1px solid var(--color-line-strong);
  border-radius: 999px;
  color: var(--color-text);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.header-lead-form-choices__check:checked + .header-lead-form-choices__chip {
  background: var(--color-action);
  border-color: var(--color-action);
  color: var(--color-action-text);
}

.header-lead-form-choices__check:focus-visible + .header-lead-form-choices__chip {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.header-lead-form__input.message {
  min-height: 76px;
  resize: vertical;
}

.header-lead-form__error {
  margin: 0;
  color: var(--color-accent);
  font-size: 13px;
  font-weight: 700;
}

.header-lead-form__submit {
  min-height: 40px;
  padding: 8px 12px;
  background: var(--color-action);
  border: 0;
  border-radius: var(--radius-sm);
  color: var(--color-action-text);
  font-family: inherit;
  font-size: 14px;
  font-weight: 800;
  cursor: pointer;
}

.header-lead-form__submit:disabled {
  cursor: default;
  opacity: 0.7;
}

.header-lead-form__submit:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
</style>
