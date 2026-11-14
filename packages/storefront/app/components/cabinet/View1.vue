<script setup lang="ts">
import { PHONE_MASK, phoneDigits } from '@limans/domain/phone'
import { vMaska } from 'maska/vue'

const { brand } = useAppConfig()
const { state, show, close, goLogin, sendCode, resendCode, checkCode } = useCabinet()
const phone = ref('')
const code = ref('')

function prefillPhone() {
  if (!phone.value) {
    phone.value = '+38 ('
  }
}

watch(
  () => state.screen,
  () => (code.value = '')
)
</script>

<template>
  <div class="cabinet-view1">
    <header class="cabinet-view1-bar">
      <p class="cabinet-view1-bar__brand">{{ brand.name }}</p>
      <button
        type="button"
        class="cabinet-view1-bar__close"
        @click="close"
      >
        Закрити
      </button>
    </header>
    <main class="cabinet-view1-page">
      <section
        v-if="state.screen === 'login'"
        class="cabinet-view1-card"
      >
        <h2 class="cabinet-view1-card__title">Особистий кабінет</h2>
        <p class="cabinet-view1-card__text">
          Введіть номер телефону, на який оформлено замовлення. Ми надішлемо код у СМС.
        </p>
        <form
          novalidate
          @submit.prevent="sendCode(phoneDigits(phone))"
        >
          <label
            class="cabinet-view1-card__label"
            for="cabinet-view1-phone"
          >
            Телефон
          </label>
          <input
            id="cabinet-view1-phone"
            v-model="phone"
            v-maska="PHONE_MASK"
            class="cabinet-view1-card__input"
            type="tel"
            inputmode="tel"
            autocomplete="tel"
            placeholder="+38 (0__) ___-__-__"
            @focus="prefillPhone"
          />
          <p
            v-if="state.phoneError"
            class="cabinet-view1-card__error"
            role="alert"
          >
            {{ state.phoneError }}
          </p>
          <button
            type="submit"
            class="cabinet-view1-card__button"
            :disabled="state.busy"
          >
            Отримати код
          </button>
        </form>
        <button
          v-if="state.fresh"
          type="button"
          class="cabinet-view1-card__link"
          @click="state.screen = 'orders'"
        >
          Повернутися до замовлення
        </button>
      </section>

      <section
        v-else-if="state.screen === 'code'"
        class="cabinet-view1-card"
      >
        <h2 class="cabinet-view1-card__title">Код надіслано</h2>
        <p class="cabinet-view1-card__text">Ми надіслали 4 цифри на номер {{ formatPhone(state.phone) }}.</p>
        <form
          novalidate
          @submit.prevent="checkCode(code)"
        >
          <CabinetCode
            v-model="code"
            class="cabinet-view1-card__code"
            @submit="checkCode"
          />
          <p
            v-if="state.codeError"
            class="cabinet-view1-card__error"
            role="alert"
          >
            {{ state.codeError }}
          </p>
          <button
            type="submit"
            class="cabinet-view1-card__button"
            :disabled="state.busy"
          >
            Увійти
          </button>
        </form>
        <div class="cabinet-view1-card-links">
          <button
            type="button"
            class="cabinet-view1-card__link"
            @click="goLogin"
          >
            Змінити номер
          </button>
          <button
            type="button"
            class="cabinet-view1-card__link"
            :disabled="state.resend > 0 || state.busy"
            @click="resendCode"
          >
            {{ state.resend > 0 ? `Надіслати ще раз через ${state.resend} с` : 'Надіслати ще раз' }}
          </button>
        </div>
      </section>

      <section
        v-else
        class="cabinet-view1-card"
      >
        <template v-if="state.loadError">
          <p class="cabinet-view1-card__text">Не вдалося завантажити замовлення. Спробуйте пізніше.</p>
          <button
            type="button"
            class="cabinet-view1-card__button"
            @click="show"
          >
            Ще раз
          </button>
        </template>
        <p
          v-else
          class="cabinet-view1-card__text"
        >
          Завантаження...
        </p>
      </section>
    </main>
  </div>
</template>

<style scoped>
.cabinet-view1 {
  --cb-grad: var(--cabinet-cta-bg);
  --cb-shadow: 0 10px 26px -14px rgb(120 60 70 / 32%), 0 2px 6px rgb(120 60 70 / 6%);

  position: fixed;
  inset: 0;
  z-index: 380;
  overflow-y: auto;
  background: var(--cabinet-bg);
  color: var(--color-text);
}

.cabinet-view1-bar {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 62px;
  padding: 0 14px;
  background: var(--cabinet-top-bg);
  box-shadow: 0 6px 20px -14px rgb(0 0 0 / 30%);
}

.cabinet-view1-bar__brand {
  margin: 0;
  color: var(--cabinet-brand-color);
  font-family: var(--cabinet-brand-font);
  font-size: 20px;
  font-weight: var(--cabinet-brand-weight);
  letter-spacing: var(--cabinet-brand-spacing);
}

.cabinet-view1-bar__close {
  min-height: 40px;
  padding: 0 18px;
  background: #fff;
  border: 1px solid var(--color-line-strong);
  border-radius: 999px !important;
  color: var(--color-text);
  font: 700 13px/1 var(--font-body);
  cursor: pointer;
}

.cabinet-view1-page {
  width: 100%;
  max-width: 680px;
  margin: 0 auto;
  padding: 20px 14px 90px;
}

.cabinet-view1-card {
  padding: 26px 20px;
  background: #fff;
  border: 1px solid rgb(255 255 255 / 95%);
  border-radius: 22px !important;
  box-shadow: var(--cb-shadow);
}

.cabinet-view1-card__title {
  margin: 0 0 10px;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.cabinet-view1-card__text {
  margin: 0 0 20px;
  color: var(--color-text-muted);
  line-height: 1.5;
}

.cabinet-view1-card__label {
  display: block;
  margin: 0 0 6px 4px;
  font-size: 13px;
  font-weight: 700;
}

.cabinet-view1-card__input {
  width: 100%;
  height: 54px;
  padding: 0 20px;
  background: #fff;
  border: 1px solid var(--color-line-strong);
  border-radius: 999px !important;
  color: var(--color-text);
  font-size: 18px;
}

.cabinet-view1-card__input:focus {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.cabinet-view1-card__code {
  --cc-size: 58px;
  --cc-gap: 10px;
}

.cabinet-view1-card__error {
  margin: 10px 0 0 4px;
  color: #c0182f;
  font-weight: 700;
}

.cabinet-view1-card__button {
  width: 100%;
  min-height: 54px;
  margin-top: 16px;
  background: var(--cb-grad);
  border: 0;
  border-radius: var(--cabinet-cta-radius) !important;
  box-shadow: 0 6px 14px -6px color-mix(in srgb, var(--cabinet-cta-glow) 55%, transparent);
  color: var(--cabinet-cta-text);
  font: 800 14px/1.2 var(--font-body);
  text-transform: uppercase;
  cursor: pointer;
}

.cabinet-view1-card__button:disabled {
  opacity: 0.6;
  cursor: default;
}

.cabinet-view1-card__link {
  margin-top: 14px;
  padding: 4px 0;
  background: none;
  border: 0;
  color: var(--color-accent);
  font: 700 14px/1.3 var(--font-body);
  cursor: pointer;
}

.cabinet-view1-card__link:disabled {
  color: var(--color-text-muted);
  cursor: default;
}

.cabinet-view1-card-links {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0 16px;
}

@media (min-width: 960px) {
  .cabinet-view1-bar {
    padding: 0 32px;
  }

  .cabinet-view1-page {
    padding-top: 40px;
  }

  .cabinet-view1-card {
    padding: 36px 40px;
  }
}
</style>
