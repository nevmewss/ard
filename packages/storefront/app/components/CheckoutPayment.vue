<script setup lang="ts">
const checkout = useCheckoutStore()
const { rates } = useCart()

const methods = computed(
  () =>
    [
      { key: 'cod', title: 'Післяплата на Новій Пошті', hint: 'Комісія Нової пошти 20 грн + 2%' },
      {
        key: 'fop',
        title: 'Оплата на ФОП одразу',
        hint: `Знижка ${rates.value.fopDiscountPercent}% від суми замовлення`,
        badge: 'Рекомендуємо',
        extra: '+ Економія на комісії Нової пошти (20 грн + 2%)',
      },
    ] as const
)

function choose(key: 'cod' | 'fop') {
  checkout.payment = key
  checkout.fop = key === 'fop'
}
</script>

<template>
  <div
    class="checkout-payment"
    role="radiogroup"
    aria-label="Спосіб оплати"
  >
    <label
      v-for="method in methods"
      :key="method.key"
      :class="['checkout-payment-method', { selected: checkout.payment === method.key }]"
    >
      <input
        class="checkout-payment-method__input"
        type="radio"
        name="checkout-payment"
        :value="method.key"
        :checked="checkout.payment === method.key"
        @change="choose(method.key)"
      />
      <span class="checkout-payment-method__text">
        <span
          v-if="'badge' in method"
          class="checkout-payment-method__badge"
        >
          {{ method.badge }}
        </span>
        <strong class="checkout-payment-method__title">{{ method.title }}</strong>
        <small class="checkout-payment-method__hint">{{ method.hint }}</small>
        <small
          v-if="'extra' in method"
          class="checkout-payment-method__extra"
        >
          {{ method.extra }}
        </small>
      </span>
    </label>
  </div>
  <CheckoutFopPanel />
</template>

<style scoped>
.checkout-payment {
  display: grid;
  gap: 10px;
  margin: 0 0 16px;
}

.checkout-payment-method {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 13px 12px;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius);
  color: var(--color-text);
  cursor: pointer;
}

.checkout-payment-method.selected {
  background: color-mix(in srgb, var(--color-accent) 4%, var(--color-bg));
  border-color: var(--color-accent);
  box-shadow: 0 0 0 1px var(--color-accent);
}

.checkout-payment-method__input {
  flex: 0 0 22px;
  width: 22px;
  height: 22px;
  margin: 0;
  accent-color: var(--color-accent);
  cursor: pointer;
}

.checkout-payment-method__text {
  display: grid;
  gap: 3px;
}

.checkout-payment-method__title {
  font-size: 15px;
  font-weight: 900;
  line-height: 1.2;
}

.checkout-payment-method__hint {
  color: var(--color-text-muted);
  font-size: 12px;
  font-weight: 700;
  line-height: 1.3;
}
.checkout-payment-method__badge {
  justify-self: start;
  padding: 2px 6px;
  border: 1px solid currentColor;
  border-radius: 3px;
  color: var(--color-accent);
  font-size: 11px;
  font-weight: 900;
  line-height: 1.2;
  text-transform: uppercase;
}

.checkout-payment-method__extra {
  color: var(--color-accent);
  font-size: 12px;
  font-weight: 800;
  line-height: 1.3;
}
</style>
