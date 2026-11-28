<script setup lang="ts">
const cart = useCartStore()
const checkout = useCheckoutStore()
const order = useOrderStore()
const { rows, totals } = useCart()
const productTitle = useProductTitle()
let focusedBefore: HTMLElement | null = null
const keyboard = ref<{ top: number; height: number } | null>(null)
const TEXT_FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=file]), textarea'

function startCheckout() {
  trackPixels(
    'InitiateCheckout',
    rows.value.map(row => ({
      sku: row.product.sku,
      title: productTitle(row.product.title),
      price: row.price,
      quantity: row.quantity,
    })),
    totals.value.products
  )
  checkout.step = checkout.lastStep || 1
}

function close() {
  cart.isOpen = false
}

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    close()
  }
}

// the phone keyboard shrinks only the visual viewport, a fixed sheet stays under it, so the sheet is fitted to what is left
function fitToVisualViewport() {
  const viewport = window.visualViewport!
  keyboard.value =
    viewport.scale === 1 && window.innerHeight - viewport.height > 100
      ? { top: viewport.offsetTop, height: viewport.height }
      : null
}

function revealFocused() {
  const active = document.activeElement
  if (keyboard.value && active?.matches(TEXT_FIELD) && active.closest('.cart-modal-dialog')) {
    active.scrollIntoView({ block: 'center' })
  }
}

function onKeyboardResize() {
  fitToVisualViewport()
  revealFocused()
}

function revealAfterKeyboard() {
  setTimeout(revealFocused, 300)
}

function watchKeyboard(on: boolean) {
  const method = on ? 'addEventListener' : 'removeEventListener'
  window.visualViewport?.[method]('resize', onKeyboardResize)
  window.visualViewport?.[method]('scroll', fitToVisualViewport)
  document[method]('focusin', revealAfterKeyboard)
  if (on) {
    fitToVisualViewport()
  } else {
    keyboard.value = null
  }
}

watch(
  () => cart.isOpen,
  isOpen => {
    document.body.style.overflow = isOpen ? 'hidden' : ''
    order.minimumShown = false
    if (isOpen) {
      focusedBefore = document.activeElement as HTMLElement | null
      checkout.step = 0
      document.addEventListener('keydown', closeOnEscape)
      watchKeyboard(true)
    } else {
      document.removeEventListener('keydown', closeOnEscape)
      watchKeyboard(false)
      focusedBefore?.focus()
    }
  }
)
</script>

<template>
  <div
    v-if="cart.isOpen"
    class="cart-modal"
    :style="
      keyboard
        ? { '--cart-keyboard-top': `${keyboard.top}px`, '--cart-keyboard-height': `${keyboard.height}px` }
        : undefined
    "
    role="dialog"
    aria-modal="true"
    aria-labelledby="cart-modal-title"
  >
    <div
      class="cart-modal__overlay"
      @click="close"
    />
    <!-- inline, because three sites override the dialog max-height with a stronger selector -->
    <div
      class="cart-modal-dialog"
      :style="keyboard ? { maxHeight: `${keyboard.height}px` } : undefined"
    >
      <button
        type="button"
        class="cart-modal-dialog__close"
        aria-label="Закрити вікно"
        @click="close"
      >
        ×
      </button>
      <h2
        id="cart-modal-title"
        class="cart-modal-dialog__title"
      >
        ОФОРМЛЕННЯ ЗАМОВЛЕННЯ
      </h2>
      <CartContents
        v-if="checkout.step === 0"
        @checkout="startCheckout"
      />
      <CheckoutWizard v-else />
    </div>
  </div>
</template>

<style scoped>
.cart-modal {
  position: fixed;
  inset: 0;
  z-index: 300;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 10px;
}

.cart-modal__overlay {
  position: absolute;
  inset: 0;
  background: var(--color-backdrop);
  animation: cart-modal-fade 0.18s ease;
}

.cart-modal-dialog {
  position: relative;
  width: 100%;
  max-width: 520px;
  max-height: calc(100dvh - 20px);
  padding: 22px 16px 18px;
  overflow-y: auto;
  background: var(--color-bg);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-floating);
  animation: cart-modal-pop 0.18s ease;
}

.cart-modal-dialog__close {
  position: absolute;
  top: 6px;
  right: 7px;
  z-index: 2;
  width: 36px;
  height: 36px;
  padding: 0;
  background: var(--color-bg);
  border: 2px solid var(--color-line-strong);
  border-radius: 50%;
  color: var(--color-text-muted);
  font-size: 24px;
  line-height: 1;
  cursor: pointer;
}

.cart-modal-dialog__close:hover,
.cart-modal-dialog__close:focus-visible {
  outline: none;
  color: var(--color-accent);
}

.cart-modal-dialog__title {
  margin: 2px 0 18px;
  padding: 0 34px;
  color: var(--color-text);
  font-size: 20px;
  font-weight: 800;
  line-height: 1.18;
  letter-spacing: 0.01em;
  text-align: center;
}

@keyframes cart-modal-fade {
  from {
    opacity: 0;
  }
}

@keyframes cart-modal-pop {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.98);
  }
}

@media (max-width: 520px) {
  .cart-modal {
    inset: var(--cart-keyboard-top, 0) 0 auto;
    align-items: flex-end;
    height: var(--cart-keyboard-height, 100%);
    padding: 0;
  }

  .cart-modal-dialog {
    max-height: min(94dvh, 100%);
    padding: 20px 14px calc(16px + env(safe-area-inset-bottom));
    border-radius: 15px 15px 0 0;
  }

  .cart-modal-dialog__title {
    margin-bottom: 15px;
    font-size: 18px;
  }
}
</style>
