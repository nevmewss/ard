<script setup lang="ts">
import type { CatalogProduct } from '@limans/contracts/catalog'
import { formatPrice } from '@limans/domain/price'

const { product, quantity, price, fullPrice } = defineProps<{
  product: CatalogProduct
  quantity: number
  price: number
  fullPrice: number
}>()
const cart = useCartStore()
const stock = useStockStore()
const { setQuantity } = useCart()
const productTitle = useProductTitle()

const QUANTITY_WITHOUT_CAP = 10

const cap = computed(() => stock.caps[product.sku])
const longest = computed(() =>
  cap.value === undefined ? Math.max(quantity, QUANTITY_WITHOUT_CAP) : Math.max(1, quantity, cap.value)
)
const isFilled = ref(false)
const optionCount = computed(() =>
  isFilled.value ? longest.value : Math.min(longest.value, Math.max(quantity, QUANTITY_WITHOUT_CAP))
)
const note = computed(() => {
  const short = cart.short[product.sku]
  if (short !== undefined) {
    return `Нам шкода, залишилось вашого аромату ${short} шт`
  }
  if (cap.value !== undefined && quantity >= cap.value) {
    return `На жаль, залишилось ${cap.value} шт`
  }
  return ''
})

function choose(event: Event) {
  setQuantity(product.sku, Number((event.target as HTMLSelectElement).value))
}
</script>

<template>
  <div class="cart-line">
    <img
      class="cart-line__thumb"
      :src="product.image.small"
      :alt="productTitle(product.title)"
    />
    <div class="cart-line-info">
      <p class="cart-line-info__name">{{ productTitle(product.title) }}</p>
      <p
        v-if="product.volumeMl"
        class="cart-line-info__volume"
      >
        {{ product.volumeMl }} мл
      </p>
      <p class="cart-line-info__sku">Код товару: {{ product.sku }}</p>
      <div class="cart-line-info-controls">
        <button
          type="button"
          class="cart-line-info-controls__step"
          aria-label="Зменшити кількість"
          @click="setQuantity(product.sku, quantity - 1)"
        >
          −
        </button>
        <select
          class="cart-line-info-controls__quantity"
          aria-label="Кількість"
          :value="quantity"
          @pointerdown="isFilled = true"
          @focusin="isFilled = true"
          @change="choose"
        >
          <option
            v-for="count in optionCount"
            :key="count"
            :value="count"
          >
            {{ count }}
          </option>
        </select>
        <button
          type="button"
          class="cart-line-info-controls__step"
          aria-label="Збільшити кількість"
          @click="setQuantity(product.sku, quantity + 1)"
        >
          +
        </button>
        <button
          type="button"
          class="cart-line-info-controls__remove"
          @click="setQuantity(product.sku, 0)"
        >
          Видалити
        </button>
      </div>
      <p
        v-if="note"
        class="cart-line-info__note"
      >
        {{ note }}
      </p>
    </div>
    <p class="cart-line__price">
      <s
        v-if="fullPrice !== price"
        class="cart-line__old-price"
      >
        {{ formatPrice(fullPrice * quantity) }}
      </s>
      {{ formatPrice(price * quantity) }}
    </p>
  </div>
</template>

<style scoped>
.cart-line {
  display: grid;
  grid-template-columns: 68px minmax(0, 1fr) auto;
  align-items: center;
  gap: 11px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--color-line);
}

.cart-line__thumb {
  width: 68px;
  height: 76px;
  background: color-mix(in srgb, var(--color-bg-soft) 40%, var(--color-bg));
  border-radius: var(--radius-sm);
  object-fit: contain;
}

.cart-line-info {
  min-width: 0;
}

.cart-line-info__name {
  margin: 0 0 5px;
  color: var(--color-text);
  font-size: 14px;
  font-weight: 800;
  line-height: 1.25;
}

.cart-line-info__volume {
  margin: 0 0 8px;
  color: var(--color-text-muted);
  font-size: 11px;
}

.cart-line-info__sku {
  margin: -4px 0 7px;
  color: var(--color-text-muted);
  font-size: 11px;
  font-weight: 700;
}

.cart-line-info-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

.cart-line-info-controls__step {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 25px;
  height: 25px;
  padding: 0;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  border-radius: 50%;
  color: var(--color-text);
  font-size: 17px;
  line-height: 1;
  cursor: pointer;
}

.cart-line-info-controls__quantity {
  min-width: 56px;
  height: 32px;
  padding: 2px 24px 2px 8px;
  background: var(--color-bg);
  border: 1px solid var(--color-text);
  border-radius: var(--radius-sm);
  color: var(--color-text);
  font-weight: 700;
  text-align: center;
  cursor: pointer;
}

.cart-line-info-controls__remove {
  min-height: 32px;
  margin-left: 8px;
  padding: 7px 12px;
  background: var(--color-accent);
  border: 1px solid var(--color-accent);
  border-radius: var(--radius-sm);
  color: var(--color-inverse-text);
  font-family: inherit;
  font-size: 12px;
  font-weight: 800;
  line-height: 1;
  text-transform: uppercase;
  cursor: pointer;
}

.cart-line-info-controls__remove:hover {
  background: var(--color-accent-hover);
  border-color: var(--color-accent-hover);
}

.cart-line-info__note {
  margin: 5px 0 0;
  color: var(--color-accent);
  font-size: 12px;
  font-weight: 700;
  line-height: 1.3;
}

.cart-line__price {
  margin: 0;
  color: var(--color-text);
  font-size: 15px;
  font-weight: 800;
  text-align: right;
  white-space: nowrap;
}

.cart-line__old-price {
  display: block;
  color: var(--color-text-muted);
  font-size: 12px;
  font-weight: 700;
}

@media (max-width: 520px) {
  .cart-line {
    grid-template-columns: 58px minmax(0, 1fr) auto;
    gap: 9px;
  }

  .cart-line__thumb {
    width: 58px;
    height: 68px;
  }

  .cart-line-info__name {
    font-size: 13px;
  }

  .cart-line__price {
    font-size: 14px;
  }
}
</style>
