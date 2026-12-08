<script setup lang="ts">
import { MIN_ORDER_PRODUCTS } from '@limans/domain/order-total'
import { formatPrice } from '@limans/domain/price'

const emit = defineEmits<{ checkout: [] }>()
const cart = useCartStore()
const order = useOrderStore()
const gift = useCabinetGift()
const { delivery, wheelToSpin, gifts: pushGifts, refuseGift } = usePushOffer()
// one line per volume of the push bottles, 2 × 5 мл is one line with the count
const pushGiftGroups = computed(() => pushGiftGroupsOf(pushGifts.value))
const certificate = useCertificateStore()
const { rows, goneProducts, totals, fullTotals, hasPrize, forget } = useCart()
const productTitle = useProductTitle()
const continueButton = useTemplateRef('continueButton')
const gateShown = computed(() => !totals.value.units && hasPrize.value)
const certificateGateShown = computed(() => !totals.value.units && certificate.inCart)
const belowMinimum = computed(() => totals.value.units > 0 && totals.value.products < MIN_ORDER_PRODUCTS)

watch(belowMinimum, below => {
  if (!below) {
    order.minimumShown = false
  }
})

function checkout() {
  if (belowMinimum.value) {
    order.minimumShown = true
    return
  }
  emit('checkout')
}

onMounted(() => continueButton.value?.focus())
</script>

<template>
  <div class="cart-contents">
    <div
      v-for="product in goneProducts"
      :key="product.sku"
      class="cart-contents-gone"
      role="status"
    >
      <div>
        <p class="cart-contents-gone__name">{{ productTitle(product.title) }}</p>
        <p class="cart-contents-gone__note">Товар закінчився, останній флакон замовили 1 хвилину тому</p>
      </div>
      <button
        type="button"
        class="cart-contents-gone__remove"
        @click="forget(product.sku)"
      >
        Видалити
      </button>
    </div>
    <PushOfferBanner
      v-if="delivery"
      class="cart-contents__push"
      variant="delivery"
    />
    <PushOfferBanner
      v-if="wheelToSpin"
      class="cart-contents__push"
      variant="wheel"
    />
    <div
      v-if="rows.length || hasPrize || certificate.inCart"
      class="cart-contents__lines"
    >
      <CartLine
        v-for="row in rows"
        :key="row.product.sku"
        :product="row.product"
        :quantity="row.quantity"
        :price="row.price"
        :full-price="row.fullPrice"
      />
      <PrizeLine
        v-if="gift"
        :prize="String(gift)"
      />
      <PrizeLine
        v-for="[volume, count] in pushGiftGroups"
        :key="`push-${volume}`"
        push
        :prize="String(volume)"
        :count="count"
        @remove="refuseGift"
      />
      <CertificateLine v-if="certificate.inCart" />
    </div>
    <p
      v-else
      class="cart-contents__empty"
    >
      Кошик поки порожній
    </p>
    <p class="cart-contents__total">
      Разом:
      <s
        v-if="fullTotals"
        class="cart-contents__old-sum"
      >
        {{ formatPrice(fullTotals.products + fullTotals.prize) }}
      </s>
      <strong class="cart-contents__sum">{{ formatPrice(totals.products + totals.prize) }}</strong>
    </p>
    <p
      v-if="gateShown"
      class="cart-contents__gate"
      role="alert"
    >
      Щоб отримати подарунок за 1 грн, потрібно зробити покупку на будь-яку суму
    </p>
    <p
      v-else-if="certificateGateShown"
      class="cart-contents__gate"
      role="alert"
    >
      Щоб отримати сертифікат, потрібно зробити покупку на будь-яку суму
    </p>
    <p
      v-else-if="order.minimumShown && belowMinimum"
      class="cart-contents__gate"
      role="alert"
    >
      Мінімальна сума замовлення {{ MIN_ORDER_PRODUCTS }} грн
    </p>
    <div class="cart-contents-actions">
      <button
        ref="continueButton"
        type="button"
        class="cart-contents-actions__continue"
        @click="cart.isOpen = false"
      >
        Продовжити покупки
      </button>
      <button
        type="button"
        class="cart-contents-actions__checkout"
        :disabled="!totals.units"
        @click="checkout"
      >
        Оформити замовлення
      </button>
    </div>
  </div>
</template>

<style scoped>
.cart-contents-gone {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin: 0 0 10px;
  padding: 9px 11px;
  background: color-mix(in srgb, var(--color-accent) 5%, var(--color-bg));
  border: 2px solid var(--color-accent);
  border-radius: var(--radius);
  font-size: 13px;
  font-weight: 700;
  line-height: 1.35;
}

.cart-contents-gone__name {
  margin: 0;
  color: var(--color-text);
  text-decoration: line-through;
}

.cart-contents-gone__note {
  margin: 3px 0 0;
  color: var(--color-accent);
  font-size: 12px;
}

.cart-contents-gone__remove {
  flex: 0 0 auto;
  padding: 7px 12px;
  background: var(--color-accent);
  border: 1px solid var(--color-accent);
  border-radius: var(--radius-sm);
  color: var(--color-inverse-text);
  font-family: inherit;
  font-size: 12px;
  font-weight: 800;
  text-transform: uppercase;
  cursor: pointer;
}

.cart-contents__push {
  margin-bottom: 12px;
}

.cart-contents__lines {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.cart-contents__empty {
  margin: 0;
  padding: 26px 12px;
  border: 1px dashed var(--color-line-strong);
  border-radius: var(--radius-sm);
  color: var(--color-text-muted);
  text-align: center;
}

.cart-contents__total {
  display: flex;
  align-items: baseline;
  justify-content: flex-end;
  gap: 8px;
  margin: 15px 0;
  color: var(--color-text);
  font-size: 16px;
  font-weight: 800;
}

.cart-contents__old-sum {
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 700;
}

.cart-contents__sum {
  color: var(--color-accent);
  font-size: 18px;
}

.cart-contents__gate {
  margin: 0 0 12px;
  padding: 10px 12px;
  background: #fff1f3;
  border: 1px solid #ffb4bf;
  border-radius: 8px;
  color: #d60000;
  font-size: 14px;
  font-weight: 800;
  line-height: 1.35;
  text-align: center;
}

.cart-contents-actions {
  display: grid;
  gap: 8px;
}

.cart-contents-actions__continue,
.cart-contents-actions__checkout {
  min-height: 46px;
  padding: 10px 14px;
  border: 1px solid var(--color-cta);
  border-radius: var(--radius-sm);
  font-family: inherit;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.cart-contents-actions__continue {
  background: var(--color-bg);
  color: var(--color-cta);
}

.cart-contents-actions__checkout {
  background: var(--color-cta);
  outline: 1px solid var(--color-button-line);
  outline-offset: -4px;
  color: var(--color-button-text);
}

.cart-contents-actions__checkout:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}
</style>
