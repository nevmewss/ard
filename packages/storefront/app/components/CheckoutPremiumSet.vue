<script setup lang="ts">
import { formatPrice } from '@limans/domain/price'

const checkout = useCheckoutStore()
const catalog = useCatalogStore()
const { rows, rates } = useCart()
const { text } = useSettings()

const images = computed(() => {
  const found = new Set<string>()
  for (const product of [...rows.value.map(row => row.product), ...catalog.shownProducts]) {
    if (found.size === 4) {
      break
    }
    found.add(product.image.small)
  }
  return [...found]
})
</script>

<template>
  <label class="checkout-premium-set">
    <input
      v-model="checkout.premiumSet"
      class="checkout-premium-set__check"
      type="checkbox"
    />
    <span
      class="checkout-premium-set__star"
      aria-hidden="true"
    >
      ★
    </span>
    <span class="checkout-premium-set-images">
      <img
        v-for="src in images"
        :key="src"
        class="checkout-premium-set-images__image"
        :src="src"
        alt=""
      />
    </span>
    <span class="checkout-premium-set-copy">
      <b class="checkout-premium-set-copy__title">Преміум пропозиція</b>
      <span class="checkout-premium-set-copy__text">{{ text('cart.setText') }}</span>
    </span>
    <strong class="checkout-premium-set__price">{{ formatPrice(rates.premiumSetPrice) }}</strong>
  </label>
</template>

<style scoped>
.checkout-premium-set {
  display: grid;
  grid-template-columns: auto auto 52px 1fr auto;
  align-items: center;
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
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-secondary) 8%, transparent);
  cursor: pointer;
}

.checkout-premium-set__check {
  width: 19px;
  height: 19px;
  margin: 0;
  accent-color: var(--color-accent);
}

.checkout-premium-set__star {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  background: linear-gradient(135deg, var(--color-secondary), var(--color-accent));
  border-radius: 50%;
  color: var(--color-premium-star);
  font-weight: 900;
}

.checkout-premium-set-images {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1px;
  width: 52px;
  height: 52px;
  overflow: hidden;
  background: var(--color-bg);
  border-radius: var(--radius-sm);
}

.checkout-premium-set-images__image {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.checkout-premium-set-copy__title {
  display: block;
  margin-bottom: 3px;
  color: var(--color-premium);
  font-size: 12px;
  text-transform: uppercase;
}

.checkout-premium-set-copy__text {
  color: var(--color-text);
  font-size: 12px;
  line-height: 1.25;
}

.checkout-premium-set__price {
  color: var(--color-accent);
  white-space: nowrap;
}

@media (max-width: 520px) {
  .checkout-premium-set {
    grid-template-columns: auto auto 44px 1fr auto;
    gap: 8px;
  }

  .checkout-premium-set-images {
    width: 44px;
    height: 44px;
  }

  .checkout-premium-set-copy__text {
    font-size: 11px;
  }
}
</style>
