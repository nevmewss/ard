<script setup lang="ts">
import { isValidPhone, PHONE_MASK, phoneDigits } from '@limans/domain/phone'
import { vMaska } from 'maska/vue'

const SUCCESS_MS = 10_000

const { sending, send } = useLeadSubmit('footer')
const phoneId = useId()
const messageId = useId()
const phoneInput = useTemplateRef('phoneInput')
const messageInput = useTemplateRef('messageInput')
const phone = ref('')
const message = ref('')
const invalid = ref<'phone' | 'message' | null>(null)
const error = ref('')
const isSent = ref(false)
let successTimer: ReturnType<typeof setTimeout> | undefined

function prefillPhone() {
  if (!phone.value) {
    phone.value = '+38 ('
  }
}

function validationError(): string {
  if (!isValidPhone(phoneDigits(phone.value))) {
    invalid.value = 'phone'
    phoneInput.value?.focus()
    return 'Введіть коректний номер телефону.'
  }
  if (!message.value.trim()) {
    invalid.value = 'message'
    messageInput.value?.focus()
    return 'Заповніть, будь ласка, всі поля.'
  }
  invalid.value = null
  return ''
}

function hideSuccess() {
  clearTimeout(successTimer)
  isSent.value = false
}

async function submit() {
  if (sending.value) {
    return
  }
  hideSuccess()
  error.value = validationError()
  if (error.value) {
    return
  }
  if (!(await send({ phone: phone.value, message: message.value }))) {
    error.value = 'Не вдалося надіслати. Спробуйте ще раз або зателефонуйте нам.'
    return
  }
  phone.value = ''
  message.value = ''
  isSent.value = true
  successTimer = setTimeout(hideSuccess, SUCCESS_MS)
}

onBeforeUnmount(() => clearTimeout(successTimer))
</script>

<template>
  <div class="footer-question">
    <p class="footer-question-text">
      ЯКЩО Є ПИТАННЯ —
      <span class="footer-question-text__hint">Відправте повідомлення</span>
    </p>
    <form
      class="footer-question-form"
      novalidate
      @submit.prevent="submit"
    >
      <div
        v-if="isSent"
        class="footer-question-form-success"
        role="status"
      >
        Дякуємо! Повідомлення надіслано.
        <button
          type="button"
          class="footer-question-form-success__close"
          aria-label="Закрити повідомлення"
          @click="hideSuccess"
        >
          ×
        </button>
      </div>
      <div class="footer-question-form-row">
        <label
          :for="phoneId"
          class="footer-question-form-row__label"
        >
          Номер мобільного
        </label>
        <input
          :id="phoneId"
          ref="phoneInput"
          v-model="phone"
          v-maska="PHONE_MASK"
          class="footer-question-form-row__phone"
          type="tel"
          inputmode="tel"
          autocomplete="tel"
          placeholder="Номер мобільного"
          :aria-invalid="invalid === 'phone'"
          @focus="prefillPhone"
        />
        <button
          type="submit"
          class="footer-question-form-row__send"
          aria-label="Надіслати повідомлення"
          :disabled="sending"
          :aria-busy="sending"
        >
          →
        </button>
      </div>
      <label
        :for="messageId"
        class="footer-question-form__label"
      >
        Текст повідомлення
      </label>
      <textarea
        :id="messageId"
        ref="messageInput"
        v-model="message"
        class="footer-question-form__message"
        rows="4"
        maxlength="2000"
        placeholder="Текст повідомлення"
        :aria-invalid="invalid === 'message'"
      />
      <p
        v-if="error"
        class="footer-question-form__error"
        role="alert"
      >
        {{ error }}
      </p>
    </form>
  </div>
</template>

<style scoped>
.footer-question {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 18px;
  padding-top: 18px;
}

.footer-question-text {
  margin: 0;
  color: var(--color-inverse-text);
  font-size: 15px;
  font-weight: 800;
  line-height: 1.35;
  letter-spacing: 0.03em;
}

.footer-question-text__hint {
  display: inline-block;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.footer-question-form-success {
  position: relative;
  margin-bottom: 8px;
  padding: 8px 46px 8px 10px;
  background: color-mix(in srgb, var(--color-success) 10%, var(--color-bg));
  border: 1px solid var(--color-success);
  border-radius: var(--radius-sm);
  color: color-mix(in srgb, var(--color-success) 65%, var(--color-text));
  font-size: 12px;
  text-align: center;
}

.footer-question-form-success__close {
  position: absolute;
  top: 50%;
  right: 8px;
  width: 30px;
  height: 30px;
  padding: 0;
  background: color-mix(in srgb, var(--color-success) 10%, transparent);
  border: 0;
  border-radius: 50%;
  color: inherit;
  font: 700 24px/28px var(--font-body);
  transform: translateY(-50%);
  cursor: pointer;
}

.footer-question-form-success__close:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}

.footer-question-form-row {
  display: flex;
  align-items: stretch;
  gap: 8px;
}

.footer-question-form-row__label,
.footer-question-form__label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.footer-question-form-row__phone {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  padding: 11px 12px;
  background: color-mix(in srgb, var(--color-inverse-text) 6%, var(--color-inverse-bg));
  border: 1px solid var(--color-inverse-line);
  border-radius: var(--radius-sm);
  outline: none;
  color: var(--color-inverse-text);
  font-size: 14px;
}

.footer-question-form-row__phone::placeholder {
  color: var(--color-inverse-muted);
}

.footer-question-form-row__phone:focus {
  border-color: var(--color-accent);
}

.footer-question-form-row__send {
  display: inline-flex;
  flex: 0 0 48px;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  background: var(--color-send);
  border: 0;
  border-radius: 8px;
  outline: 1px solid var(--color-send-line);
  outline-offset: -4px;
  color: var(--color-send-text);
  font-size: 28px;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  transition:
    filter 0.15s ease,
    transform 0.1s ease;
}

.footer-question-form-row__send:hover {
  filter: brightness(0.92);
}

.footer-question-form-row__send:active {
  transform: translateY(1px);
}

.footer-question-form-row__send:disabled {
  cursor: default;
  opacity: 0.7;
}

.footer-question-form-row__send:focus-visible {
  outline: 2px solid var(--color-inverse-text);
  outline-offset: 2px;
}

.footer-question-form__message {
  display: block;
  width: 100%;
  min-height: 96px;
  margin-top: 10px;
  padding: 13px 14px;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  border-radius: 0;
  outline: none;
  color: var(--color-text);
  font-size: 16px;
  line-height: 1.4;
  resize: vertical;
}

.footer-question-form__message::placeholder {
  color: var(--color-text-muted);
  opacity: 1;
}

.footer-question-form__message:focus {
  border-color: var(--color-accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-accent) 18%, transparent);
}

.footer-question-form__error {
  margin: 10px 0 0;
  padding: 10px;
  background: color-mix(in srgb, var(--color-accent) 8%, var(--color-bg));
  border: 1px solid var(--color-accent);
  border-radius: var(--radius-sm);
  color: var(--color-accent);
  font-size: 13px;
  font-weight: 700;
}

@media (max-width: 639px) {
  .footer-question-text {
    margin-bottom: 4px;
  }
}
</style>
