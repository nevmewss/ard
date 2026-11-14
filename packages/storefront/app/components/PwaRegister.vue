<script setup lang="ts">
import { isValidPhone, PHONE_MASK, phoneDigits } from '@limans/domain/phone'
import { vMaska } from 'maska/vue'

const NAME_MAX_LENGTH = 32

const { stage, registerFields, registerRejected, register } = usePwa()
const { brand } = useSiteConfig()
const nameId = useId()
const phoneId = useId()
const nameInput = useTemplateRef('nameInput')
const phoneInput = useTemplateRef('phoneInput')
const name = ref('')
const phone = ref('')
const invalid = ref<'name' | 'phone' | null>(null)
const sending = ref(false)

const lead = computed(() => {
  if (registerFields.value.name && registerFields.value.phone) {
    return "Вкажіть ім'я та номер телефону"
  }
  return registerFields.value.phone ? 'Вкажіть номер телефону' : 'Як до вас звертатися?'
})

const error = computed(() =>
  invalid.value === 'name'
    ? "Введіть ім'я"
    : invalid.value === 'phone'
      ? 'Введіть коректний номер телефону'
      : registerRejected.value
        ? 'Перевірте дані та спробуйте ще раз'
        : ''
)

function prefillPhone() {
  if (!phone.value) {
    phone.value = '+38 ('
  }
}

async function submit() {
  if (sending.value) {
    return
  }
  if (registerFields.value.name && !name.value.trim()) {
    invalid.value = 'name'
    nameInput.value?.focus()
    return
  }
  if (registerFields.value.phone && !isValidPhone(phoneDigits(phone.value))) {
    invalid.value = 'phone'
    phoneInput.value?.focus()
    return
  }
  invalid.value = null
  sending.value = true
  await register({
    name: registerFields.value.name ? name.value.trim() : undefined,
    phone: registerFields.value.phone ? phone.value : undefined,
  })
  sending.value = false
}
</script>

<template>
  <form
    v-if="stage === 'register'"
    class="pwa-register"
    novalidate
    @submit.prevent="submit"
  >
    <div class="pwa-register-card">
      <h2 class="pwa-register-card__title">Вітаємо в {{ brand.name }}</h2>
      <p class="pwa-register-card__lead">{{ lead }}</p>
      <div
        v-if="registerFields.name"
        class="pwa-register-card-field"
      >
        <label
          :for="nameId"
          class="pwa-register-card-field__label"
        >
          Ім'я
        </label>
        <input
          :id="nameId"
          ref="nameInput"
          v-model="name"
          class="pwa-register-card-field__input"
          type="text"
          autocomplete="given-name"
          :maxlength="NAME_MAX_LENGTH"
          :aria-invalid="invalid === 'name'"
        />
      </div>
      <div
        v-if="registerFields.phone"
        class="pwa-register-card-field"
      >
        <label
          :for="phoneId"
          class="pwa-register-card-field__label"
        >
          Номер телефону
        </label>
        <input
          :id="phoneId"
          ref="phoneInput"
          v-model="phone"
          v-maska="PHONE_MASK"
          class="pwa-register-card-field__input"
          type="tel"
          inputmode="tel"
          autocomplete="tel"
          placeholder="+38 (0__) ___-__-__"
          :aria-invalid="invalid === 'phone'"
          @focus="prefillPhone"
        />
      </div>
      <p
        v-if="error"
        class="pwa-register-card__error"
        role="alert"
      >
        {{ error }}
      </p>
      <button
        type="submit"
        class="pwa-register-card__submit"
        :disabled="sending"
        :aria-busy="sending"
      >
        Увійти
      </button>
    </div>
  </form>
</template>

<style scoped>
.pwa-register {
  position: fixed;
  inset: 0;
  z-index: 390;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 16px;
  overflow-y: auto;
  background: var(--color-bg);
  color: var(--color-text);
}

.pwa-register-card {
  width: 100%;
  max-width: 360px;
  text-align: center;
}

.pwa-register-card__title {
  margin: 0 0 8px;
  font-size: 24px;
  font-weight: 800;
  line-height: 1.2;
}

.pwa-register-card__lead {
  margin: 0 0 24px;
  color: var(--color-text-muted);
  font-size: 16px;
  line-height: 1.4;
}

.pwa-register-card-field {
  margin-bottom: 14px;
  text-align: left;
}

.pwa-register-card-field__label {
  display: block;
  margin-bottom: 6px;
  font-size: 14px;
  font-weight: 700;
}

.pwa-register-card-field__input {
  width: 100%;
  padding: 14px 12px;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  border-radius: 10px;
  color: var(--color-text);
}

.pwa-register-card-field__input[aria-invalid='true'] {
  border-color: var(--color-in-cart);
}

.pwa-register-card__error {
  margin: 0 0 14px;
  color: var(--color-in-cart);
  font-size: 14px;
}

.pwa-register-card__submit {
  display: block;
  width: 100%;
  margin-top: 8px;
  padding: 14px 12px;
  background: var(--color-action);
  border: 1px solid var(--color-action-line);
  border-radius: 10px;
  color: var(--color-action-text);
  font: 800 16px/1.2 var(--font-body);
  cursor: pointer;
}

.pwa-register-card__submit:disabled {
  opacity: 0.6;
  cursor: default;
}
</style>
