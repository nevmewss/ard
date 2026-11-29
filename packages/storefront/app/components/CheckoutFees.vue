<script setup lang="ts">
import { formatPrice } from '@limans/domain/price'

const checkout = useCheckoutStore()
const { totals, rates } = useCart()
const { text } = useSettings()
const { cart } = useSiteConfig()
</script>

<template>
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
        {{ cart.sprayLabel ?? SPRAY_LABEL_FALLBACK }}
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
</template>

<style scoped>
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
  color: var(--color-accent);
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
</style>
