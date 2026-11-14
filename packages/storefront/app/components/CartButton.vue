<script setup lang="ts">
const cart = useCartStore()
const { cartButton } = useSiteConfig()
const certificate = useCertificateStore()
const { totals, hasPrize } = useCart()
const count = computed(() => totals.value.units + (hasPrize.value ? 1 : 0) + (certificate.inCart ? 1 : 0))
</script>

<template>
  <button
    type="button"
    class="cart-button"
    aria-label="Відкрити кошик"
    @click="cart.isOpen = true"
  >
    <span
      v-if="'emoji' in cartButton"
      class="cart-button__emoji"
      aria-hidden="true"
    >
      {{ cartButton.emoji }}
    </span>
    <svg
      v-else-if="cartButton.icon === 'basket'"
      class="cart-button__icon"
      viewBox="0 0 24 24"
      width="22"
      height="22"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M2 11h20" />
      <path d="m3.5 11 1.6 7.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 2-1.6l1.7-7.4" />
      <path d="M4.5 15.5h15" />
      <path d="m5 11 4-7" />
      <path d="m19 11-4-7" />
      <path d="m9 11 1 9" />
      <path d="m15 11-1 9" />
    </svg>
    <svg
      v-else
      class="cart-button__icon"
      viewBox="0 0 24 24"
      width="22"
      height="22"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M5.5 8h13l-1 12.2a1 1 0 0 1-1 .8h-9a1 1 0 0 1-1-.8z"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linejoin="round"
      />
      <path
        d="M9 10.5V7a3 3 0 0 1 6 0v3.5"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      />
    </svg>
    <span class="cart-button__text">Кошик</span>
    <span :class="['cart-button__badge', { empty: !count }]">{{ count }}</span>
  </button>
</template>

<style scoped>
.cart-button {
  position: fixed;
  right: 14px;
  bottom: calc(var(--bottom-menu-height, 118px) + 10px);
  z-index: 120;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 48px;
  padding: 9px 13px;
  background: var(--color-cart);
  border: 0;
  border-radius: 999px;
  box-shadow:
    0 0 0 2px var(--color-cart-line),
    var(--shadow-floating);
  color: var(--color-cart-text);
  font-family: inherit;
  font-size: 13px;
  font-weight: 800;
  line-height: 1;
  cursor: pointer;
}

.cart-button:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.cart-button__icon {
  display: block;
  flex: 0 0 22px;
  width: 22px;
  height: 22px;
}

.cart-button__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  background: var(--color-accent);
  border-radius: 999px;
  color: var(--color-inverse-text);
  font-size: 12px;
}

.cart-button__badge.empty {
  background: var(--color-text-muted);
}

@media (max-width: 520px) {
  .cart-button {
    right: 10px;
  }

  .cart-button__text {
    display: none;
  }
}
</style>
