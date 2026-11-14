<script setup lang="ts">
import type { CatalogProduct } from '@limans/contracts/catalog'
import { formatPrice } from '@limans/domain/price'

const { product, type } = defineProps<{ product: CatalogProduct; type: string }>()
const productTitle = useProductTitle()
const { add } = useCart()
const cart = useCartStore()

// the grey line under the name already says the gender and the volume
const title = computed(() =>
  productTitle(product.title).replace(/\s+(Чоловічі|Чоловічий|Жіночі|Жіночий|Унісекс)?\s*\d+\s*мл$/u, '')
)
const isInCart = computed(() => cart.items.some(item => item.sku === product.sku))
const volumeLine = computed(() => (product.volumeMl ? `${type}, ${product.volumeMl} мл` : type))

function buy() {
  add(product.sku)
  trackPixels('AddToCart', [{ sku: product.sku, title: title.value, price: product.price, quantity: 1 }], product.price)
}
</script>

<template>
  <article class="makeup-card">
    <div class="makeup-card-photo">
      <img
        class="makeup-card-photo__picture"
        :src="product.image.small"
        :alt="title"
        :width="product.image.width"
        :height="product.image.height"
        loading="lazy"
        decoding="async"
      />
      <span
        v-if="product.isTop"
        class="makeup-card-photo__label"
      >
        ТОП
      </span>
      <button
        type="button"
        :class="['makeup-card-photo__bag', { active: isInCart }]"
        :aria-label="`Додати в кошик ${title}`"
        @click="buy"
      >
        <svg
          viewBox="0 0 24 24"
          width="22"
          height="22"
          aria-hidden="true"
          focusable="false"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linejoin="round"
        >
          <path d="M5.5 8.5h13l-1 11.2a1 1 0 0 1-1 .8h-9a1 1 0 0 1-1-.8z" />
          <path
            d="M9 8.5V7a3 3 0 0 1 6 0v1.5"
            stroke-linecap="round"
          />
        </svg>
      </button>
    </div>
    <h3 class="makeup-card__title">{{ title }}</h3>
    <p class="makeup-card__type">{{ volumeLine }}</p>
    <p class="makeup-card__price">{{ formatPrice(product.price) }}</p>
  </article>
</template>

<style scoped>
.makeup-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.makeup-card-photo {
  position: relative;
  aspect-ratio: 1;
  background: var(--color-bg-soft);
}

.makeup-card-photo__picture {
  display: block;
  width: 100%;
  height: 100%;
  padding: 0;
  object-fit: contain;
  mix-blend-mode: multiply;
}

.makeup-card-photo__label {
  position: absolute;
  top: 8px;
  left: 8px;
  padding: 4px 8px;
  background: var(--color-text);
  color: var(--color-inverse-text);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.18em;
  line-height: 1.2;
}

.makeup-card-photo__bag {
  position: absolute;
  top: 8px;
  right: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  padding: 0;
  background: transparent;
  border: none;
  color: var(--color-text);
  cursor: pointer;
}

.makeup-card-photo__bag.active {
  background: var(--color-text);
  color: var(--color-inverse-text);
}

.makeup-card-photo__bag:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: -2px;
}

.makeup-card__title {
  display: -webkit-box;
  margin: 14px 0 0;
  overflow: hidden;
  font-size: 16px;
  font-weight: 400;
  line-height: 1.4;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.makeup-card__type {
  margin: 8px 0 0;
  color: var(--color-text-muted);
  font-size: 14px;
  line-height: 1.3;
}

.makeup-card__price {
  margin: auto 0 0;
  padding-top: 14px;
  font-size: 16px;
  font-weight: 800;
}

@media (min-width: 960px) {
  .makeup-card__title {
    font-size: 15px;
  }

  .makeup-card__type {
    font-size: 13px;
  }
}
</style>
