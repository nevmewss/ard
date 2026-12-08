<script setup lang="ts">
import { FEE_FREE_SECTION } from '@limans/domain/order-total'
import { formatPrice } from '@limans/domain/price'

const { rows, setQuantity } = useCart()
const gift = useCabinetGift()
const { delivery, gifts: pushGifts, refuseGift } = usePushOffer()
const pushGiftGroups = computed(() => pushGiftGroupsOf(pushGifts.value))
const certificate = useCertificateStore()
const productTitle = useProductTitle()
const linePriceNote = useSiteConfig().checkout?.linePriceNote
</script>

<template>
  <div class="checkout-lines">
    <div
      v-for="row in rows"
      :key="row.product.sku"
      class="checkout-lines-row"
    >
      <img
        class="checkout-lines-row__thumb"
        :src="row.product.image.small"
        :alt="productTitle(row.product.title)"
      />
      <div class="checkout-lines-row-info">
        <p class="checkout-lines-row-info__name">{{ productTitle(row.product.title) }}</p>
        <p class="checkout-lines-row-info__meta">
          <template v-if="row.product.volumeMl">
            {{ row.product.volumeMl }} мл
            <br />
          </template>
          <span class="checkout-lines-row-info__sku">Код товару: {{ row.product.sku }}</span>
        </p>
        <div class="checkout-lines-row-info-quantity">
          <button
            type="button"
            class="checkout-lines-row-info-quantity__step"
            aria-label="Зменшити кількість"
            @click="setQuantity(row.product.sku, row.quantity - 1)"
          >
            −
          </button>
          <span>{{ row.quantity }}</span>
          <button
            type="button"
            class="checkout-lines-row-info-quantity__step"
            aria-label="Збільшити кількість"
            @click="setQuantity(row.product.sku, row.quantity + 1)"
          >
            +
          </button>
          <button
            type="button"
            class="checkout-lines-row-info-quantity__remove"
            @click="setQuantity(row.product.sku, 0)"
          >
            Видалити
          </button>
        </div>
      </div>
      <strong class="checkout-lines-row__price">
        <s
          v-if="row.fullPrice !== row.price"
          class="checkout-lines-row__old-price"
        >
          {{ formatPrice(row.fullPrice * row.quantity) }}
        </s>
        {{ formatPrice(row.price * row.quantity) }}
        <small
          v-if="linePriceNote && row.product.section !== FEE_FREE_SECTION"
          class="checkout-lines-row__note"
        >
          {{ linePriceNote }}
        </small>
      </strong>
    </div>
    <PrizeLine
      v-if="gift"
      class="checkout-lines__prize"
      :prize="String(gift)"
    />
    <PrizeLine
      v-for="[volume, count] in pushGiftGroups"
      :key="`push-${volume}`"
      push
      class="checkout-lines__prize"
      :prize="String(volume)"
      :count="count"
      @remove="refuseGift"
    />
    <PushOfferBanner
      v-if="delivery"
      class="checkout-lines__delivery"
      variant="delivery"
    />
    <CertificateLine
      v-if="certificate.inCart"
      class="checkout-lines__certificate"
    />
  </div>
</template>

<style scoped>
.checkout-lines-row {
  display: grid;
  grid-template-columns: 68px 1fr auto;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
  border-bottom: 1px solid var(--color-line);
}

.checkout-lines-row:last-child {
  border-bottom: 0;
}

.checkout-lines__prize,
.checkout-lines__certificate {
  padding-top: 8px;
  border-top: 1px solid var(--color-line);
  border-bottom: 0;
}

.checkout-lines-row__thumb {
  width: 58px;
  height: 58px;
  background: var(--color-bg);
  border-radius: var(--radius-sm);
  object-fit: contain;
}

.checkout-lines-row-info__name {
  margin: 0;
  color: var(--color-text);
  font-size: 13px;
  font-weight: 900;
  line-height: 1.15;
}

.checkout-lines-row-info__meta {
  margin: 4px 0 0;
  color: var(--color-text-muted);
  font-size: 11px;
  line-height: 1.25;
}

.checkout-lines-row-info-quantity {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 7px;
}

.checkout-lines-row-info-quantity__step {
  width: 25px;
  height: 25px;
  padding: 0;
  background: var(--color-bg);
  border: 1px solid color-mix(in srgb, var(--color-secondary) 22%, transparent);
  border-radius: 50%;
  color: var(--color-secondary);
  font-weight: 900;
  line-height: 1;
  cursor: pointer;
}

.checkout-lines-row-info-quantity__remove {
  margin-left: 4px;
  padding: 6px 11px;
  background: var(--color-accent);
  border: 1px solid var(--color-accent);
  border-radius: var(--radius-sm);
  color: var(--color-inverse-text);
  font-family: inherit;
  font-size: 11px;
  font-weight: 800;
  line-height: 1;
  text-transform: uppercase;
  cursor: pointer;
}

.checkout-lines-row-info-quantity__remove:hover {
  background: var(--color-accent-hover);
  border-color: var(--color-accent-hover);
}

.checkout-lines-row__price {
  color: var(--color-text);
  font-size: 14px;
  font-weight: 900;
  text-align: right;
  white-space: nowrap;
}

.checkout-lines-row__old-price {
  display: block;
  color: var(--color-text-muted);
  font-size: 12px;
  font-weight: 700;
}

.checkout-lines-row__note {
  display: block;
  margin-top: 3px;
  color: var(--color-text);
  font-size: 10px;
  font-weight: 900;
  text-transform: uppercase;
}

.checkout-lines__delivery {
  margin: 8px 0 0;
}

@media (max-width: 520px) {
  .checkout-lines-row {
    grid-template-columns: 66px 1fr auto;
  }

  .checkout-lines-row-info-quantity__remove {
    margin-left: 0;
    padding: 6px 9px;
    font-size: 10px;
  }
}
</style>
