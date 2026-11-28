<template>
  <button
    type="button"
    class="cart-button game-badge"
    aria-label="Зіграти"
  >
    <svg
      class="game-badge__icon"
      viewBox="0 0 24 24"
      width="26"
      height="26"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <rect
        x="3"
        y="8"
        width="18"
        height="4"
        rx="1"
      />
      <path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8" />
      <path d="M12 8v13" />
      <path d="M12 8c-1-3.2-5-4-5-1.8 0 1.4 2.2 1.8 5 1.8zm0 0c1-3.2 5-4 5-1.8 0 1.4-2.2 1.8-5 1.8z" />
    </svg>
  </button>
</template>

<style scoped>
/* class cart-button lends the site's own overrides (colours, shape, bottom offset) so the badge mirrors the cart button */
.game-badge {
  position: fixed;
  bottom: calc(var(--bottom-menu-height, 118px) + 10px);
  left: 14px;
  z-index: 120;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  padding: 0;
  background: var(--color-cart);
  border: 0;
  border-radius: 50%;
  box-shadow:
    0 0 0 2px var(--color-cart-line),
    var(--shadow-floating);
  color: var(--color-cart-text);
  cursor: pointer;
  animation: game-badge-pulse 2s ease-in-out infinite;
}

.game-badge:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.game-badge__icon {
  display: block;
}

@keyframes game-badge-pulse {
  0%,
  100% {
    transform: scale(1);
  }

  50% {
    transform: scale(1.1);
  }
}

@media (max-width: 520px) {
  .game-badge {
    left: 10px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-badge {
    animation: none;
  }
}
</style>
