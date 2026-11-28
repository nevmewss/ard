<script setup lang="ts">
import { formatPrice } from '@limans/domain/price'

const checkout = useCheckoutStore()
const { totals, rates } = useCart()
</script>

<template>
  <label class="checkout-fop">
    <span :class="['checkout-fop__text', { blink: !checkout.fop }]">
      Бажаю сплатити одразу на ФОП та отримати знижку {{ rates.fopDiscountPercent }}% на все замовлення —
      <strong class="checkout-fop__amount">({{ formatPrice(totals.fopDiscountAvailable) }})</strong>
      <span class="checkout-fop__due">
        До сплати
        <strong class="checkout-fop__pay">{{ formatPrice(totals.subtotal - totals.fopDiscountAvailable) }}</strong>
      </span>
    </span>
    <input
      v-model="checkout.fop"
      class="checkout-fop__check"
      type="checkbox"
    />
  </label>
  <CheckoutFopPanel />
</template>

<style scoped>
.checkout-fop {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 14px 0 16px;
  padding: 12px;
  background: color-mix(in srgb, var(--color-accent) 4%, var(--color-bg));
  border: 1px solid var(--color-accent);
  border-radius: var(--radius);
  color: var(--color-text);
  font-size: 13px;
  font-weight: 800;
  line-height: 1.3;
  cursor: pointer;
  user-select: none;
}

.checkout-fop__amount,
.checkout-fop__pay {
  color: var(--color-accent);
  white-space: nowrap;
}

.checkout-fop__due {
  white-space: nowrap;
}

.checkout-fop__text.blink {
  animation: checkout-fop-blink 1.6s ease-in-out infinite;
}

@keyframes checkout-fop-blink {
  50% {
    opacity: 0.1;
  }
}

.checkout-fop__check {
  flex: 0 0 22px;
  width: 22px;
  height: 22px;
  margin: 0;
  accent-color: var(--color-accent);
  cursor: pointer;
}
</style>
