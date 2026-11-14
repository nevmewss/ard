<script setup lang="ts">
import { formatPrice } from '@limans/domain/price'

const order = useOrderStore()
const { brand } = useAppConfig()
const card = useTemplateRef('card')
const cabinet = useCabinet()

function close() {
  order.thanks = null
}

function openCabinet() {
  close()
  cabinet.show()
}

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    close()
  }
}

watch(
  () => order.thanks,
  async thanks => {
    if (thanks) {
      document.addEventListener('keydown', closeOnEscape)
      await nextTick()
      card.value?.focus()
    } else {
      document.removeEventListener('keydown', closeOnEscape)
    }
  }
)
</script>

<template>
  <div
    v-if="order.thanks"
    class="order-thanks"
  >
    <div
      class="order-thanks__backdrop"
      @click="close"
    />
    <section
      ref="card"
      class="order-thanks-card"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-thanks-title"
      tabindex="-1"
    >
      <div
        class="order-thanks-card__check"
        aria-hidden="true"
      >
        ✓
      </div>
      <p class="order-thanks-card__brand">{{ brand.name }}</p>
      <h2
        id="order-thanks-title"
        class="order-thanks-card__title"
      >
        Дякуємо за замовлення!
      </h2>
      <p class="order-thanks-card__text">
        Ваше замовлення {{ order.thanks.orderNumber ? `№${order.thanks.orderNumber} ` : '' }}успішно прийнято. Менеджер
        зателефонує вам найближчим часом.
      </p>
      <div class="order-thanks-card-order">
        <span>Сума замовлення</span>
        <strong>{{ formatPrice(order.thanks.total) }}</strong>
      </div>
      <p
        v-if="order.thanks.certificate"
        class="order-thanks-card__certificate"
      >
        Сертифікат соціальної допомоги ви зможете використати згідно інструкції. Сертифікат ви отримаєте в посилці з
        парфумами
      </p>
      <button
        type="button"
        class="order-thanks-card__cabinet"
        @click="openCabinet"
      >
        Перейдіть в особистий кабінет, ознайомтесь зі статусом замовлення та отримайте подарунки
      </button>
      <button
        type="button"
        class="order-thanks-card__button"
        @click="close"
      >
        Повернутися до каталогу
      </button>
    </section>
  </div>
</template>

<style scoped>
.order-thanks {
  position: fixed;
  inset: 0;
  z-index: 350;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 22px;
}

.order-thanks__backdrop {
  position: absolute;
  inset: 0;
  background: var(--color-backdrop);
}

.order-thanks-card {
  position: relative;
  width: 100%;
  max-width: 560px;
  max-height: 100%;
  padding: 42px 34px;
  overflow-y: auto;
  background: var(--color-bg);
  border: 1px solid var(--color-line);
  border-radius: 20px;
  outline: none;
  box-shadow: var(--shadow-floating);
  text-align: center;
}

.order-thanks-card__check {
  display: grid;
  place-items: center;
  width: 84px;
  height: 84px;
  margin: 0 auto 20px;
  background: var(--color-success);
  border-radius: 50%;
  box-shadow: 0 0 0 12px color-mix(in srgb, var(--color-success) 10%, transparent);
  color: var(--color-inverse-text);
  font-size: 50px;
  font-weight: 900;
  line-height: 1;
}

.order-thanks-card__brand {
  margin: 0 0 10px;
  color: var(--color-accent);
  font-size: 13px;
  font-weight: 900;
  letter-spacing: 0.14em;
}

.order-thanks-card__title {
  margin: 0;
  color: var(--color-text);
  font-size: clamp(29px, 6vw, 43px);
  font-weight: 800;
  line-height: 1.1;
}

.order-thanks-card__text {
  max-width: 430px;
  margin: 18px auto 24px;
  color: var(--color-text-muted);
  font-size: 16px;
  line-height: 1.55;
}

.order-thanks-card-order {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 9px 18px;
  margin: 0 auto 26px;
  padding: 16px;
  background: var(--color-bg-soft);
  border: 1px solid var(--color-line);
  border-radius: 12px;
  text-align: left;
}

.order-thanks-card-order span {
  color: var(--color-text-muted);
}

.order-thanks-card-order strong {
  color: var(--color-accent);
  font-size: 18px;
  overflow-wrap: anywhere;
}

.order-thanks-card__certificate {
  margin: -10px 0 26px;
  padding: 14px 16px;
  background: var(--color-bg-soft);
  border: 1px solid var(--color-line);
  border-radius: 12px;
  color: var(--color-text);
  font-size: 15px;
  font-weight: 700;
  line-height: 1.45;
}

.order-thanks-card__button {
  width: 100%;
  min-height: 54px;
  background: var(--color-cta);
  border: 0;
  border-radius: 9px;
  outline: 1px solid var(--color-button-line);
  outline-offset: -4px;
  color: var(--color-button-text);
  font: 900 15px/1.2 var(--font-body);
  cursor: pointer;
}

.order-thanks-card__cabinet {
  width: 100%;
  min-height: 68px;
  margin-bottom: 10px;
  padding: 12px 22px;
  background: var(--cabinet-cta-bg);
  border: 1px solid var(--cabinet-cta-line);
  border-radius: var(--cabinet-cta-radius) !important;
  color: var(--cabinet-cta-text);
  font: 900 14px/1.3 var(--font-body);
  cursor: pointer;
  animation: order-thanks-blink 1.5s ease-in-out infinite;
}

@keyframes order-thanks-blink {
  0%,
  100% {
    box-shadow: 0 0 0 0 rgb(233 30 99 / 45%);
    filter: none;
  }

  50% {
    box-shadow: 0 0 0 9px transparent;
    filter: brightness(1.15);
  }
}

@media (prefers-reduced-motion: reduce) {
  .order-thanks-card__cabinet {
    animation: none;
  }
}

.order-thanks-card__button:focus-visible {
  outline: 2px solid var(--color-text);
  outline-offset: 2px;
}

@media (max-width: 520px) {
  .order-thanks {
    padding: 14px;
  }

  .order-thanks-card {
    padding: 34px 18px;
    border-radius: 17px;
  }

  .order-thanks-card__check {
    width: 72px;
    height: 72px;
    font-size: 44px;
  }

  .order-thanks-card__text {
    font-size: 15px;
  }
}
</style>
