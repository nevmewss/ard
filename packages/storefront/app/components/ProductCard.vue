<script setup lang="ts">
import type { CatalogProduct } from '@limans/contracts/catalog'
import { addAromaGroupIcons } from '@limans/domain/aroma-group-icons'
import { discountPercent } from '@limans/domain/old-price'
import { FEE_FREE_SECTION } from '@limans/domain/order-total'
import { formatPrice } from '@limans/domain/price'
import { volumePair } from '@limans/domain/search'
import { cardLabelText, cardLabelWithAlt } from '@limans/domain/site-settings'
import { isLeftLow } from '@limans/domain/stock-left'

const TICKER_LEFT = 2

const { product, ticker = false } = defineProps<{ product: CatalogProduct; ticker?: boolean }>()
const emit = defineEmits<{ description: [open: boolean] }>()
const { card } = useSiteConfig()
const catalog = useCatalogStore()
const productTitle = useProductTitle()

const pair = computed(() => volumePair(product, catalog.shownProducts))
const volumes = computed(() =>
  pair.value ? [product, pair.value].sort((a, b) => (a.volumeMl ?? 0) - (b.volumeMl ?? 0)) : []
)
const shownSku = ref(product.sku)
const shown = computed(() => volumes.value.find(option => option.sku === shownSku.value) ?? product)
provide(cardProductKey, shown)
const title = computed(() => productTitle(shown.value.title))
const ordered = useOrderedCount(() => shown.value)
const root = useTemplateRef<HTMLElement>('root')
const left = ticker ? computed(() => TICKER_LEFT) : useLeftCount(() => shown.value, root)
const oldPriceOf = inject(oldPriceKey, null)
const promoOf = inject(promoPriceKey, null)
const promo = computed(() => promoOf?.(shown.value) ?? null)
const { percent, priceOf } = usePushOffer()
const salePrice = computed(() => promo.value?.price ?? shown.value.price)
const price = computed(() => priceOf(salePrice.value))
// a push discount crosses out what the product costs without it, the old price of the site is not drawn then
const oldPrice = computed(() => {
  if (percent.value !== null) {
    return salePrice.value
  }
  return promo.value ? shown.value.price : (oldPriceOf?.(shown.value) ?? null)
})
const discount = computed(() => (oldPrice.value === null ? null : discountPercent(price.value, oldPrice.value)))
const { number, text, list, optionalText, optionalList } = useSettings()
const { add } = useCart()
const cart = useCartStore()
const isInCart = computed(() => cart.items.some(item => item.sku === shown.value.sku))
const isDescriptionOpen = ref(false)
// a set is not one perfume, so the perfume claims (longevity, oils, similarity to the original) and the fake sold / left counters do not apply
const isSet = computed(() => shown.value.section === FEE_FREE_SECTION)
// a section may have its own block (EMILORA gels), every other section shows the common one
const sectionImportant = computed(() =>
  card.importantSections?.find(block => block.sections.includes(shown.value.section))
)
const important = computed(() => sectionImportant.value ?? card.important)
const customLabel = computed(() =>
  cardLabelText(text('labels.custom'), list('labels.customSections'), shown.value.section)
)
const volumeLabel = computed(() =>
  cardLabelText(text('labels.volume'), list('labels.volumeSections'), shown.value.section, shown.value.volumeMl)
)
const badges = computed(() => {
  if (isSet.value) {
    return []
  }
  const { section } = shown.value
  return [
    cardLabelWithAlt(
      cardLabelText(
        text('labels.longevity'),
        list('labels.longevitySections'),
        section,
        number('description.longevity')
      ),
      optionalText('labels.longevityAlt'),
      optionalList('labels.longevityAltSections'),
      section
    ),
    cardLabelWithAlt(
      cardLabelText(text('labels.oils'), list('labels.oilsSections'), section, number('description.oils')),
      optionalText('labels.oilsAlt'),
      optionalList('labels.oilsAltSections'),
      section
    ),
  ].filter(label => label !== null)
})
const inCartShown = computed(() => Boolean(card.inCart) && isInCart.value)
const shownDescription = computed(() => addAromaGroupIcons(shown.value.descriptionHtml))

function shownItem() {
  return { sku: shown.value.sku, title: title.value, price: price.value, quantity: 1 }
}

function toggleDescription() {
  isDescriptionOpen.value = !isDescriptionOpen.value
  emit('description', isDescriptionOpen.value)
  if (isDescriptionOpen.value) {
    trackPixels('ViewContent', [shownItem()], price.value)
  }
}

function buy() {
  add(shown.value.sku, promo.value ?? undefined)
  trackPixels('AddToCart', [shownItem()], price.value)
}
</script>

<template>
  <article
    ref="root"
    class="product-card"
  >
    <div class="product-card-image">
      <img
        class="product-card-image__picture"
        :src="shown.image.small"
        :alt="title"
        :width="shown.image.width"
        :height="shown.image.height"
        loading="lazy"
        decoding="async"
      />
      <span
        v-if="discount"
        class="product-card-image__discount"
      >
        −{{ discount }}%
      </span>
      <span
        v-if="card.inCart && isInCart"
        :class="['product-card-image__in-cart', { lowered: discount }]"
      >
        {{ card.inCart.label }}
      </span>
      <span
        v-if="customLabel"
        :class="[
          'product-card-image__custom',
          {
            'after-discount': discount && !inCartShown,
            'after-in-cart': inCartShown && !discount,
            'after-both': discount && inCartShown,
          },
        ]"
      >
        {{ customLabel }}
      </span>
      <span
        v-if="volumeLabel"
        class="product-card-image__volume"
      >
        {{ volumeLabel }}
      </span>
      <div class="product-card-image-badges">
        <span
          v-for="(badge, index) in badges"
          :key="index"
          class="product-card-image-badges__badge"
        >
          {{ badge }}
        </span>
      </div>
    </div>
    <div class="product-card-body">
      <h3 class="product-card-body__title">{{ title }}</h3>
      <p class="product-card-body__sku">Код товару: {{ shown.sku }}</p>
      <p class="product-card-body__notes">{{ shown.aromaGroups.join(', ') }}</p>
      <div
        v-if="volumes.length"
        class="product-card-body-volumes"
        role="group"
        aria-label="Оберіть об’єм"
      >
        <button
          v-for="option in volumes"
          :key="option.sku"
          type="button"
          class="product-card-body-volumes__option"
          :aria-pressed="option.sku === shown.sku"
          @click="shownSku = option.sku"
        >
          {{ option.volumeMl }} мл
        </button>
      </div>
      <p class="product-card-body__price">
        {{ formatPrice(price) }}
        <s
          v-if="discount && oldPrice"
          class="product-card-body__old-price"
        >
          {{ formatPrice(oldPrice) }}
        </s>
      </p>
      <button
        type="button"
        class="product-card-body__description-toggle"
        :aria-expanded="isDescriptionOpen"
        @click="toggleDescription"
      >
        {{ isDescriptionOpen ? card.description.hideLabel : card.description.showLabel }}
      </button>
      <!-- eslint-disable vue/no-v-html -- the description comes from our own catalog database -->
      <div
        v-if="isDescriptionOpen"
        class="product-card-body-description"
        v-html="shownDescription"
      />
      <!-- eslint-enable vue/no-v-html -->
      <div
        v-if="important && !ticker && !isSet"
        class="product-card-body-important"
        :class="{ sectioned: sectionImportant }"
      >
        <p class="product-card-body-important__title">{{ important.title }}</p>
        <ol class="product-card-body-important-list">
          <li
            v-for="item in important.items"
            :key="item"
            class="product-card-body-important-list__item"
          >
            {{ item }}
          </li>
        </ol>
      </div>
      <p
        v-if="ordered && !ticker && !isSet"
        class="product-card-body__ordered"
      >
        {{ card.ordered.label }} {{ ordered }} шт
      </p>
      <div
        v-if="left && !isSet"
        class="product-card-body-left"
      >
        <span class="product-card-body-left__label">{{ card.left.label }}</span>
        <span :class="['product-card-body-left__count', { low: isLeftLow(left) }]">{{ left }} шт.</span>
      </div>
      <BrandCardExtra :sku="shown.sku" />
      <button
        type="button"
        class="product-card-body__buy"
        @click="buy"
      >
        {{ card.buy.label }}
      </button>
    </div>
    <BrandCardBadge
      :sku="shown.sku"
      :is-top="shown.isTop"
    />
  </article>
</template>

<style scoped>
.product-card {
  position: relative;
  display: flex;
  flex-direction: column;
  background: var(--color-bg);
  border: 1px solid var(--color-line);
  border-radius: var(--radius);
  transition:
    box-shadow 0.15s ease,
    transform 0.15s ease;
}

.product-card:hover {
  box-shadow: var(--shadow-raised);
  transform: translateY(-1px);
}

.product-card-image {
  position: relative;
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: calc(var(--radius) - 1px) calc(var(--radius) - 1px) 0 0;
  background: var(--color-bg);
  border-bottom: 1px solid var(--color-line);
}

.product-card-image__picture {
  display: block;
  width: 100%;
  height: 100%;
  padding: 8px;
  object-fit: contain;
}

.product-card-image__discount {
  position: absolute;
  top: 6px;
  left: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  background: var(--color-accent);
  border-radius: 50%;
  box-shadow: 0 2px 6px color-mix(in srgb, var(--color-accent) 40%, transparent);
  color: var(--color-inverse-text);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.02em;
}

.product-card-image__in-cart {
  position: absolute;
  top: 6px;
  left: 6px;
  padding: 4px 6px;
  background: var(--color-in-cart);
  border-radius: var(--radius-sm);
  color: #fff;
  font-size: 10px;
  font-weight: 700;
}

.product-card-image__in-cart.lowered {
  top: 50px;
}

.product-card-image__custom {
  position: absolute;
  top: 6px;
  left: 6px;
  max-width: calc(100% - 70px);
  padding: 3px 6px;
  background: color-mix(in srgb, var(--color-bg) 92%, transparent);
  border: 1px solid var(--color-line);
  border-radius: 10px;
  color: var(--color-text);
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: -0.1px;
  line-height: 1.1;
}

/* the left top corner holds the discount circle and the in-cart tag, the custom label stands under them */
.after-in-cart {
  top: 32px;
}

.after-discount {
  top: 50px;
}

.after-both {
  top: 76px;
}

/* the "watching" badge of the brand hangs over the same corner */
.product-card:has(.card-watching) .product-card-image__custom {
  margin-top: 34px;
}

.product-card-image__volume {
  position: absolute;
  top: 6px;
  right: 6px;
  padding: 4px 6px;
  background: var(--color-bg-soft);
  border-radius: var(--radius-sm);
  color: var(--color-text);
  font-size: 10px;
  font-weight: 700;
}

.product-card-image-badges {
  position: absolute;
  right: 2px;
  bottom: 6px;
  left: 2px;
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  justify-content: space-between;
}

.product-card-image-badges__badge {
  padding: 3px;
  background: color-mix(in srgb, var(--color-bg) 92%, transparent);
  border: 1px solid var(--color-line);
  border-radius: 999px;
  color: var(--color-text);
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: -0.1px;
  line-height: 1.1;
  white-space: nowrap;
}

.product-card-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 8px 10px;
}

.product-card-body__title {
  margin: 0;
  padding: 3px 2px;
  color: var(--color-text);
  font-size: var(--font-size-card-title);
  font-weight: var(--font-weight-card-title);
  line-height: 1.25;
  text-align: center;
}

.product-card-body__sku {
  margin: -4px 0 0;
  color: var(--color-text-muted);
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
}

.product-card-body__notes {
  margin: 0;
  padding: 2px;
  color: var(--color-text);
  font-size: 12px;
  line-height: 1.3;
  text-align: center;
}

.product-card-body-volumes {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
  width: min(100%, 150px);
  margin: 2px auto 0;
}

.product-card-body-volumes__option {
  min-height: 30px;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-sm);
  color: var(--color-text);
  font-family: inherit;
  font-size: 11px;
  font-weight: 800;
  cursor: pointer;
}

.product-card-body-volumes__option[aria-pressed='true'] {
  background: var(--color-selected);
  border-color: var(--color-selected);
  color: var(--color-inverse-text);
}

.product-card-body-volumes__option:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.product-card-body__price {
  margin: 4px 0 0;
  color: var(--color-accent);
  font-size: 16px;
  font-weight: 800;
  letter-spacing: 0.01em;
  text-align: center;
}

.product-card-body__old-price {
  margin-left: 4px;
  color: var(--color-text-muted);
  font-size: 12px;
  font-weight: 400;
  letter-spacing: 0;
}

.product-card-body__description-toggle {
  align-self: center;
  min-height: 28px;
  padding: 6px 10px;
  background: var(--color-bg-soft);
  border: 1px solid var(--color-line);
  border-radius: 999px;
  color: var(--color-text);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: color 0.15s ease;
}

.product-card-body__description-toggle:hover,
.product-card-body__description-toggle[aria-expanded='true'] {
  color: var(--color-accent);
}

.product-card-body__description-toggle:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 1px;
}

.product-card-body-description {
  padding: 10px 4px 2px;
  background: var(--color-bg-soft);
  border: 1px dashed var(--color-line-strong);
  border-radius: var(--radius-sm);
  color: var(--color-text);
  font-size: 13px;
  line-height: 1.45;
  text-align: left;
}

.product-card-body-description :deep(p) {
  margin: 0;
}

.product-card-body-description :deep(p + p) {
  margin-top: 1.45em;
}

.product-card-body-important {
  margin: 12px 0 14px;
  padding: 12px 0;
  border-top: 1px solid var(--color-line);
  border-bottom: 1px solid var(--color-line);
  color: var(--color-text);
  font-size: 10px;
  line-height: 1.5;
}

.product-card-body-important__title {
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 700;
  text-transform: uppercase;
}

.product-card-body-important-list {
  margin: 0;
  padding-left: 20px;
}

.product-card-body-important-list__item + .product-card-body-important-list__item {
  margin-top: 6px;
}

.product-card-body-important-list__item::marker {
  font-weight: 600;
}

.product-card-body__ordered {
  margin: 4px 0 0;
  color: var(--color-counter);
  font-size: 12px;
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
}

.product-card-body-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  margin-top: 8px;
  font-size: 13px;
}

.product-card-body-left__label {
  color: var(--color-counter);
  font-weight: 700;
}

.product-card-body-left__count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 54px;
  height: 25px;
  padding: 0 7px;
  background: var(--color-bg);
  border: 1px solid var(--color-counter);
  border-radius: var(--radius-sm);
  color: var(--color-counter);
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
}

.product-card-body-left__count.low {
  background: var(--color-counter);
  color: var(--color-inverse-text);
  animation: left-pulse 0.75s infinite;
}

@keyframes left-pulse {
  0%,
  100% {
    transform: scale(1);
    box-shadow: 0 0 0 0 color-mix(in srgb, var(--color-counter) 55%, transparent);
  }

  50% {
    transform: scale(1.13);
    box-shadow: 0 0 0 5px transparent;
  }
}

@media (prefers-reduced-motion: reduce) {
  .product-card-body-left__count.low {
    animation: none;
  }
}

.product-card-body__buy {
  width: 100%;
  min-height: 44px;
  margin-top: 4px;
  background: var(--color-action);
  border: none;
  border-radius: var(--radius-sm);
  outline: 1px solid var(--color-action-line);
  outline-offset: -4px;
  color: var(--color-action-text);
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  cursor: pointer;
  transition:
    background 0.15s ease,
    transform 0.1s ease;
}

.product-card-body__buy:hover {
  background: var(--color-action-hover);
}

.product-card-body__buy:active {
  transform: translateY(1px);
}

.product-card-body__buy:focus-visible {
  outline: 2px solid var(--color-text);
  outline-offset: 2px;
}

@media (min-width: 640px) {
  .product-card-body {
    padding: 10px 12px 12px;
  }
}
</style>
