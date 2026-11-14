<script setup lang="ts">
import { isValidPhone, PHONE_MASK, phoneDigits } from '@limans/domain/phone'
import { formatPrice } from '@limans/domain/price'
import { vMaska } from 'maska/vue'

const checkout = useCheckoutStore()
const order = useOrderStore()
const push = usePushOfferStore()
const { rows, totals, fullTotals, catalogTotal, rates } = useCart()
const { submit } = useOrderSubmit()
const { text } = useSettings()
const error = ref('')
const root = useTemplateRef('root')

function validContacts(): boolean {
  if (!checkout.name.trim() || !checkout.surname.trim()) {
    error.value = 'Заповніть ім’я та прізвище.'
    return false
  }
  if (!isValidPhone(phoneDigits(checkout.phone))) {
    error.value = 'Введіть коректний номер телефону.'
    return false
  }
  error.value = ''
  return true
}

function validDelivery(): boolean {
  if (!checkout.areaRef && !checkout.manualCity) {
    error.value = 'Оберіть область зі списку.'
    return false
  }
  if (!checkout.cityRef && !(checkout.manualCity && checkout.city.trim())) {
    error.value = 'Оберіть місто зі списку або впишіть вручну.'
    return false
  }
  if (checkout.deliveryType === 'courier') {
    return validCourier()
  }
  if (!checkout.warehouseRef && !(checkout.manualWarehouse && checkout.warehouse.trim())) {
    error.value = 'Оберіть відділення зі списку або впишіть вручну.'
    return false
  }
  error.value = ''
  return true
}

function validCourier(): boolean {
  checkout.courierErrors = {
    street: checkout.streetRef ? '' : 'Оберіть вулицю зі списку підказок.',
    house: checkout.house.trim() ? '' : 'Вкажіть номер будинку.',
  }
  error.value = checkout.cityRef ? '' : 'Для доставки кур’єром оберіть місто зі списку.'
  return !error.value && !checkout.courierErrors.street && !checkout.courierErrors.house
}

function goTo(step: number) {
  error.value = ''
  checkout.step = step
}

function prefillPhone() {
  if (!checkout.phone) {
    checkout.phone = '+38 ('
  }
}

function confirm() {
  if (validContacts() && validDelivery()) {
    submit()
  }
}

watch(
  () => checkout.step,
  async step => {
    if (step > 0) {
      checkout.lastStep = step
    }
    await nextTick()
    root.value
      ?.querySelector<HTMLElement>(
        `[data-step="${step}"] input:not(:disabled):not([type='checkbox']), [data-step="${step}"] textarea`
      )
      ?.focus({ preventScroll: true })
  },
  { immediate: true }
)

watch(catalogTotal, () => {
  order.serverTotal = null
})

// a return to the tab that changed the offer and with it the total, PV-2: the same notice as after a 409
watch(
  () => [push.returnChanges, totals.value.total],
  ([changes, total], [changesBefore, totalBefore]) => {
    if (changes !== changesBefore && total !== totalBefore) {
      order.notice = totalChangedNotice(total!)
    }
  }
)

watch(
  () => rows.value.length,
  count => {
    if (count === 0) {
      checkout.step = 0
    }
  }
)
</script>

<template>
  <form
    ref="root"
    class="checkout-wizard"
    novalidate
    @submit.prevent="confirm"
  >
    <p
      v-if="error"
      class="checkout-wizard__error"
      role="alert"
    >
      {{ error }}
    </p>

    <section
      v-show="checkout.step === 1"
      class="checkout-wizard-step"
      data-step="1"
    >
      <button
        type="button"
        class="checkout-wizard-step__back"
        @click="goTo(0)"
      >
        ← Назад до кошика
      </button>
      <div class="checkout-wizard-step-order">
        <h3 class="checkout-wizard-step-order__title">Ваше замовлення</h3>
        <CheckoutLines />
        <p class="checkout-wizard-step-order__total">
          <span>Вартість парфумів:</span>
          <strong>
            <s
              v-if="fullTotals"
              class="checkout-wizard-step-order__old-total"
            >
              {{ formatPrice(fullTotals.products) }}
            </s>
            {{ formatPrice(totals.products) }}
          </strong>
        </p>
        <small class="checkout-wizard-step-order__note">Без вартості флакона, спрею та пакування</small>
      </div>
      <div class="checkout-wizard-step-progress">
        <span class="checkout-wizard-step-progress__bar active" />
        <span class="checkout-wizard-step-progress__bar" />
        <span class="checkout-wizard-step-progress__bar" />
      </div>
      <h3 class="checkout-wizard-step__title">Контактні дані</h3>
      <label class="checkout-wizard-step-field">
        <span class="checkout-wizard-step-field__label">Ім’я</span>
        <input
          v-model="checkout.name"
          class="checkout-wizard-step-field__input"
          autocomplete="given-name"
          maxlength="32"
        />
      </label>
      <label class="checkout-wizard-step-field">
        <span class="checkout-wizard-step-field__label">Прізвище</span>
        <input
          v-model="checkout.surname"
          class="checkout-wizard-step-field__input"
          autocomplete="family-name"
          maxlength="32"
        />
      </label>
      <label class="checkout-wizard-step-field">
        <span class="checkout-wizard-step-field__label">Номер мобільного</span>
        <input
          v-model="checkout.phone"
          v-maska="PHONE_MASK"
          class="checkout-wizard-step-field__input"
          type="tel"
          inputmode="tel"
          autocomplete="tel"
          placeholder="+38 (063) 077-88-13"
          @focus="prefillPhone"
        />
      </label>
      <button
        type="button"
        class="checkout-wizard-step__next"
        @click="validContacts() && goTo(2)"
      >
        Продовжити
      </button>
    </section>

    <section
      v-show="checkout.step === 2"
      class="checkout-wizard-step"
      data-step="2"
    >
      <button
        type="button"
        class="checkout-wizard-step__back"
        @click="goTo(1)"
      >
        ← Назад
      </button>
      <div class="checkout-wizard-step-progress">
        <span class="checkout-wizard-step-progress__bar active" />
        <span class="checkout-wizard-step-progress__bar active" />
        <span class="checkout-wizard-step-progress__bar" />
      </div>
      <h3 class="checkout-wizard-step__title">Доставка</h3>
      <div class="checkout-wizard-step-order">
        <CheckoutLines />
      </div>
      <CheckoutDelivery />
      <label class="checkout-wizard-step-field">
        <span class="checkout-wizard-step-field__label">Коментар до замовлення</span>
        <textarea
          v-model="checkout.comment"
          class="checkout-wizard-step-field__input comment"
          placeholder="Необов’язково"
        />
      </label>
      <CheckoutPremiumSet />
      <button
        type="button"
        class="checkout-wizard-step__next"
        @click="validDelivery() && goTo(3)"
      >
        Перейти до підтвердження
      </button>
    </section>

    <section
      v-show="checkout.step === 3"
      class="checkout-wizard-step"
      data-step="3"
    >
      <button
        type="button"
        class="checkout-wizard-step__back"
        @click="goTo(2)"
      >
        ← Назад
      </button>
      <div class="checkout-wizard-step-progress">
        <span class="checkout-wizard-step-progress__bar active" />
        <span class="checkout-wizard-step-progress__bar active" />
        <span class="checkout-wizard-step-progress__bar active" />
      </div>
      <h3 class="checkout-wizard-step__title">Підтвердження замовлення</h3>
      <CheckoutLines />
      <p
        v-if="checkout.premiumSet"
        class="checkout-wizard-step-premium"
      >
        <span>★ {{ text('cart.setTitle') }}</span>
        <strong>{{ formatPrice(rates.premiumSetPrice) }}</strong>
      </p>
      <div class="checkout-wizard-step-fees">
        <p
          v-if="totals.feeUnits"
          class="checkout-wizard-step-fees-row"
        >
          <span
            class="checkout-wizard-step-fees-row__icon"
            aria-hidden="true"
          >
            🧪
          </span>
          <span class="checkout-wizard-step-fees-row__name">
            Флакон
            <small v-if="totals.feeUnits">× {{ totals.feeUnits }}</small>
          </span>
          <span aria-hidden="true">—</span>
          <strong>{{ formatPrice(totals.bottle) }}</strong>
        </p>
        <p
          v-if="totals.feeUnits"
          class="checkout-wizard-step-fees-row"
        >
          <span
            class="checkout-wizard-step-fees-row__icon"
            aria-hidden="true"
          >
            💧
          </span>
          <span class="checkout-wizard-step-fees-row__name">
            Спрей
            <small v-if="totals.feeUnits">× {{ totals.feeUnits }}</small>
          </span>
          <span aria-hidden="true">—</span>
          <strong>{{ formatPrice(totals.spray) }}</strong>
        </p>
        <p class="checkout-wizard-step-fees-row">
          <span
            class="checkout-wizard-step-fees-row__icon"
            aria-hidden="true"
          >
            🎁
          </span>
          <span class="checkout-wizard-step-fees-row__name">Пакування</span>
          <span aria-hidden="true">—</span>
          <strong>{{ formatPrice(totals.packing) }}</strong>
        </p>
      </div>
      <CheckoutFop />
      <p class="checkout-wizard-step__total">
        <span>Підсумкова сума:</span>
        <strong>
          <s
            v-if="fullTotals"
            class="checkout-wizard-step__old-total"
          >
            {{ formatPrice(fullTotals.total) }}
          </s>
          {{ formatPrice(order.serverTotal ?? totals.total) }}
        </strong>
      </p>
      <p
        v-if="order.notice"
        class="checkout-wizard-step__notice"
        role="alert"
      >
        {{ order.notice }}
      </p>
      <button
        type="submit"
        class="checkout-wizard-step__next confirm"
        :disabled="order.sending"
      >
        {{ order.sending ? 'Надсилання…' : 'Підтвердити замовлення' }}
      </button>
      <small class="checkout-wizard-step__consent">
        Натискаючи кнопку, ви погоджуєтесь на обробку персональних даних.
      </small>
    </section>
  </form>
</template>

<style scoped>
.checkout-wizard__error,
.checkout-wizard-step__notice {
  margin: 8px 0 10px;
  padding: 10px;
  background: color-mix(in srgb, var(--color-accent) 6%, var(--color-bg));
  border: 1px solid color-mix(in srgb, var(--color-accent) 35%, transparent);
  border-radius: var(--radius-sm);
  color: var(--color-accent);
  font-size: 13px;
  font-weight: 800;
}

.checkout-wizard-step__back {
  margin: -4px 0 10px;
  padding: 0;
  background: transparent;
  border: 0;
  color: var(--color-secondary);
  font-family: inherit;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
}

.checkout-wizard-step-order {
  margin: 0 0 12px;
  padding: 11px;
  background: linear-gradient(
    180deg,
    var(--color-bg) 0%,
    color-mix(in srgb, var(--color-secondary) 4%, var(--color-bg)) 100%
  );
  border: 1px solid color-mix(in srgb, var(--color-secondary) 14%, transparent);
  border-radius: var(--radius-lg);
}

.checkout-wizard-step-order__title {
  margin: 0 0 8px;
  color: var(--color-text);
  font-size: 14px;
  font-weight: 900;
}

.checkout-wizard-step-order__total {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin: 9px 0 0;
  font-weight: 900;
}

.checkout-wizard-step-order__total strong,
.checkout-wizard-step-premium strong,
.checkout-wizard-step__total strong {
  color: var(--color-accent);
}

.checkout-wizard-step-order__note,
.checkout-wizard-step__consent {
  display: block;
  margin-top: 8px;
  color: var(--color-text-muted);
  font-size: 11px;
}

.checkout-wizard-step__consent {
  text-align: center;
}

.checkout-wizard-step-progress {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 7px;
  margin: 14px 0 16px;
}

.checkout-wizard-step-progress__bar {
  display: block;
  height: 4px;
  background: var(--color-line);
  border-radius: 999px;
}

.checkout-wizard-step-progress__bar.active {
  background: linear-gradient(90deg, var(--color-secondary) 52%, var(--color-accent) 52%);
}

.checkout-wizard-step__title {
  margin: 0 0 12px;
  color: var(--color-text);
  font-size: 20px;
  font-weight: 900;
  line-height: 1.15;
}

.checkout-wizard-step-field {
  display: block;
  margin-bottom: 12px;
}

.checkout-wizard-step-field__label {
  display: block;
  margin-bottom: 5px;
  color: var(--color-text-muted);
  font-size: 13px;
  font-weight: 800;
}

.checkout-wizard-step-field__input {
  width: 100%;
  min-height: 46px;
  padding: 10px 12px;
  background: var(--color-bg);
  border: 1px solid var(--color-text);
  border-radius: 0;
  color: var(--color-text);
  font-size: 16px;
  line-height: 1.35;
}

.checkout-wizard-step-field__input.comment {
  min-height: 90px;
  resize: vertical;
}

.checkout-wizard-step-field__input:focus {
  border-color: var(--color-accent);
  outline: none;
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-accent) 14%, transparent);
}

.checkout-wizard-step-premium {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin: 12px 0;
  padding: 10px;
  background: linear-gradient(
    135deg,
    var(--color-premium-soft) 0%,
    var(--color-bg) 60%,
    color-mix(in srgb, var(--color-secondary) 6%, var(--color-bg)) 100%
  );
  border: 1px solid color-mix(in srgb, var(--color-accent) 35%, transparent);
  border-radius: var(--radius);
  font-weight: 800;
}

.checkout-wizard-step-premium strong {
  white-space: nowrap;
}

.checkout-wizard-step-fees {
  margin: 16px 0;
  padding-top: 6px;
}

.checkout-wizard-step-fees-row {
  display: grid;
  grid-template-columns: 42px 1fr auto auto;
  align-items: center;
  gap: 10px;
  margin: 11px 0;
}

.checkout-wizard-step-fees-row__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  background: color-mix(in srgb, var(--color-secondary) 6%, var(--color-bg));
  border: 1px solid color-mix(in srgb, var(--color-secondary) 22%, transparent);
  border-radius: var(--radius-sm);
  font-size: 23px;
}

.checkout-wizard-step-fees-row__name {
  font-size: 18px;
  font-weight: 900;
}

.checkout-wizard-step__total {
  display: flex;
  align-items: baseline;
  justify-content: flex-end;
  gap: 10px;
  margin: 18px 0 16px;
  padding-top: 14px;
  border-top: 1px solid var(--color-line-strong);
  font-weight: 900;
}

.checkout-wizard-step__total strong {
  font-size: 24px;
}

.checkout-wizard-step-order__old-total,
.checkout-wizard-step__old-total {
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 700;
}

.checkout-wizard-step__next {
  width: 100%;
  min-height: 52px;
  background: var(--gradient-step);
  border: 0;
  border-radius: var(--radius-sm);
  outline: 1px solid var(--color-button-line);
  outline-offset: -4px;
  color: var(--color-button-text);
  font-family: inherit;
  font-size: 15px;
  font-weight: 900;
  line-height: 1.1;
  text-transform: uppercase;
  cursor: pointer;
}

.checkout-wizard-step__next:hover {
  filter: brightness(0.96);
}

.checkout-wizard-step__next:disabled {
  cursor: wait;
  opacity: 0.7;
}

.checkout-wizard-step__next.confirm {
  background: var(--gradient-confirm);
}
</style>
