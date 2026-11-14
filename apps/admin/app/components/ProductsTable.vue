<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import type { AdminProductRow } from '@limans/contracts/admin-products'
import type { AdminSite } from '@limans/contracts/admin-journal'
import { hiddenByStock } from '@limans/domain/admin-list'
import type { ListEdit } from '@limans/domain/admin-list-edit'
import { priceWarning, type CardPriceProblem } from '@limans/domain/admin-price'

const props = defineProps<{
  products: AdminProductRow[]
  sites: AdminSite[]
  pending: PendingEdits
  next: Map<string, AdminProductRow>
  problems: Map<string, CardPriceProblem[]>
  sectionMedians: Record<string, Record<string, number>>
  sectionTitles: Record<string, string>
  selected: Set<string>
  stock: AdminStock | null | undefined
}>()
const field = defineModel<ListField>('field', { required: true })
const emit = defineEmits<{ edit: [edit: ListEdit]; toggle: [sku: string]; 'toggle-page': [] }>()

const isNarrow = useIsNarrow()

const allOnPageSelected = computed(
  () => props.products.length > 0 && props.products.every(product => props.selected.has(product.sku))
)

const fieldItems = [
  { label: 'Цена', value: 'price', hint: priceFieldHints.price },
  { label: 'В топе', value: 'isTop', hint: priceFieldHints.isTop },
  { label: 'В ленте', value: 'inTicker', hint: priceFieldHints.inTicker },
]

const tooltipUi = { content: 'h-auto max-w-72 py-2 text-sm', text: 'whitespace-normal overflow-visible' }

const sitesStore = useSitesStore()

const columnCount = computed(() => (field.value === 'isTop' ? 1 : props.sites.length))
const scopeColumnWidth = 96
const fixedColumnsWidth = 422
const nameColumnMinWidth = 220
const allSitesLabel = computed(() => (props.sites.length === sitesStore.sites.length ? 'Все сайты' : 'Все выбранные'))
const tableMinWidth = computed(() => {
  const allColumn = field.value === 'inTicker' ? scopeColumnWidth : 0
  return Math.max(1070, fixedColumnsWidth + nameColumnMinWidth + allColumn + columnCount.value * scopeColumnWidth)
})

function currentOf(product: AdminProductRow) {
  return props.next.get(product.sku) ?? product
}

function siteOf(row: AdminProductRow, slug: string) {
  return row.sites.find(site => site.site === slug)!
}

function hasPending(sku: string, current: ListField, slug: string | null) {
  return props.pending.has(listEditKey({ sku, site: slug, field: current }))
}

function cellProblem(product: AdminProductRow, slug: string) {
  return props.problems.get(product.sku)?.find(item => item.site === slug)?.problem
}

function cellWarning(product: AdminProductRow, slug: string) {
  return priceWarning(
    siteOf(currentOf(product), slug).price,
    siteOf(product, slug).price,
    props.sectionMedians[slug]?.[product.section]
  )
}

function cellWarningText(product: AdminProductRow, slug: string) {
  const section = product.section
  return priceWarningText(
    props.sectionTitles[section] ?? section,
    siteOf(currentOf(product), slug).price,
    props.sectionMedians[slug]![section]!
  )
}

function cellMark(product: AdminProductRow, slug: string) {
  if (cellProblem(product, slug)) {
    return 'error'
  }
  return cellWarning(product, slug) ? 'warning' : undefined
}

function cellMarkText(product: AdminProductRow, slug: string) {
  const problem = cellProblem(product, slug)
  return problem ? priceProblemText(problem) : cellWarningText(product, slug)
}

function cellTitle(product: AdminProductRow, slug: string) {
  const parts: string[] = []
  if (props.pending.has(listEditKey({ sku: product.sku, site: slug, field: 'price' }))) {
    parts.push(`было ${siteOf(product, slug).price}`)
  }
  const problem = cellProblem(product, slug)
  if (problem) {
    parts.push(priceProblemText(problem))
  } else if (cellWarning(product, slug)) {
    parts.push(cellWarningText(product, slug))
  }
  return parts.length ? parts.join('. ') : undefined
}

const inputs = new Map<string, HTMLInputElement>()

function inputKey(slug: string, sku: string) {
  return `${slug}:${sku}`
}

function registerInput(slug: string, sku: string, element: Element | ComponentPublicInstance | null) {
  if (element instanceof HTMLInputElement) {
    inputs.set(inputKey(slug, sku), element)
  } else {
    inputs.delete(inputKey(slug, sku))
  }
}

function moveFocus(event: KeyboardEvent, slug: string, sku: string) {
  const direction = event.key === 'Enter' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
  if (!direction) {
    return
  }
  event.preventDefault()
  const index = props.products.findIndex(product => product.sku === sku)
  const neighbor = props.products[index + direction]
  inputs.get(inputKey(slug, sku))?.blur()
  if (neighbor) {
    inputs.get(inputKey(slug, neighbor.sku))?.focus()
  }
}

function onPriceInput(event: Event) {
  const input = event.target as HTMLInputElement
  input.value = input.value.replace(/\D/g, '')
}

let activeCell: { sku: string; slug: string } | null = null

function onPriceFocus(slug: string, sku: string) {
  activeCell = { sku, slug }
}

function onPriceCommit(event: Event) {
  const input = event.target as HTMLInputElement
  const cell = activeCell
  activeCell = null
  const product = props.products.find(item => item.sku === cell?.sku)
  if (!cell || !product) {
    return
  }
  if (input.value !== '') {
    emit('edit', { sku: cell.sku, site: cell.slug, field: 'price', value: Number(input.value) })
  }
  void nextTick(() => {
    if (field.value === 'price') {
      input.value = String(siteOf(currentOf(product), cell.slug).price)
    }
  })
}

watch(
  field,
  () => {
    for (const input of inputs.values()) {
      if (input === document.activeElement) {
        input.blur()
      }
    }
  },
  { flush: 'sync' }
)

function cellMarks(product: AdminProductRow) {
  return props.sites.flatMap(site => {
    const level = cellMark(product, site.slug)
    return level ? [{ slug: site.slug, title: site.title, level, text: cellMarkText(product, site.slug) }] : []
  })
}

function onCardPriceCommit(event: Event, product: AdminProductRow, slug: string) {
  const input = event.target as HTMLInputElement
  if (input.value !== '') {
    emit('edit', { sku: product.sku, site: slug, field: 'price', value: Number(input.value) })
  }
  void nextTick(() => {
    if (field.value === 'price') {
      input.value = String(siteOf(currentOf(product), slug).price)
    }
  })
}

function onCardPriceKey(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    const input = event.target as HTMLInputElement
    input.blur()
  }
}

function onTickerChange(event: Event, product: AdminProductRow, slug: string) {
  const input = event.target as HTMLInputElement
  emit('edit', { sku: product.sku, site: slug, field: 'inTicker', value: input.checked })
  void nextTick(() => {
    input.checked = siteOf(currentOf(product), slug).inTicker === true
  })
}

function tickerCount(product: AdminProductRow) {
  const current = currentOf(product)
  return props.sites.filter(site => siteOf(current, site.slug).inTicker === true).length
}

function onTickerAllChange(event: Event, product: AdminProductRow) {
  const input = event.target as HTMLInputElement
  const value = tickerCount(product) < props.sites.length
  for (const site of props.sites) {
    emit('edit', { sku: product.sku, site: site.slug, field: 'inTicker', value })
  }
  void nextTick(() => {
    const count = tickerCount(product)
    input.checked = count === props.sites.length
    input.indeterminate = count > 0 && count < props.sites.length
  })
}

function onTopChange(event: Event, product: AdminProductRow) {
  const input = event.target as HTMLInputElement
  emit('edit', { sku: product.sku, site: null, field: 'isTop', value: input.checked })
  void nextTick(() => {
    input.checked = currentOf(product).isTop
  })
}
</script>

<template>
  <div
    v-if="isNarrow"
    class="products-cards"
  >
    <div class="products-cards__head">
      <label class="products-cards__all">
        <input
          type="checkbox"
          class="admin-check"
          :checked="allOnPageSelected"
          aria-label="Выбрать все товары на странице"
          @change="emit('toggle-page')"
        />
        Выбрать все на странице
      </label>
      <UTabs
        v-model="field"
        :items="fieldItems"
        :content="false"
        variant="pill"
        size="xs"
      />
    </div>
    <ul class="products-cards__list">
      <li
        v-for="product in products"
        :key="product.sku"
        class="products-card"
        :class="{ changed: next.has(product.sku) }"
      >
        <div class="products-card__top">
          <input
            type="checkbox"
            class="admin-check"
            :checked="selected.has(product.sku)"
            :aria-label="`Выбрать товар ${product.sku}`"
            @change="emit('toggle', product.sku)"
          />
          <img
            v-if="product.image"
            :src="product.image"
            :alt="product.title"
            loading="lazy"
            class="products-card__photo"
          />
          <NuxtLink
            :to="`/products/${product.sku}`"
            class="products-card__name"
          >
            {{ product.title }}
          </NuxtLink>
        </div>
        <div class="products-card__meta">
          <span>{{ product.sku }}</span>
          <span v-if="product.volumeMl">{{ product.volumeMl }} мл</span>
          <StockCell
            :sku="product.sku"
            :stock="stock"
            :hidden="hiddenByStock(product, stock?.states ?? null)"
          />
        </div>
        <label
          v-if="field === 'isTop'"
          class="products-card-top"
        >
          <input
            type="checkbox"
            class="admin-check"
            :class="{ pending: hasPending(product.sku, 'isTop', null) }"
            :checked="currentOf(product).isTop"
            :aria-label="`Топ, ${product.sku}`"
            @change="event => onTopChange(event, product)"
          />
          В топе
        </label>
        <div
          v-else-if="field === 'inTicker'"
          class="products-card-ticker"
        >
          <label class="products-card-ticker__cell products-card-ticker__all">
            <input
              type="checkbox"
              class="admin-check"
              :checked="tickerCount(product) === sites.length"
              :indeterminate="tickerCount(product) > 0 && tickerCount(product) < sites.length"
              :aria-label="`В ленте, ${allSitesLabel}, ${product.sku}`"
              @change="event => onTickerAllChange(event, product)"
            />
            <span class="products-card-ticker__site">{{ allSitesLabel }}</span>
          </label>
          <label
            v-for="site in sites"
            :key="site.slug"
            class="products-card-ticker__cell"
          >
            <input
              type="checkbox"
              class="admin-check"
              :class="{ pending: hasPending(product.sku, 'inTicker', site.slug) }"
              :checked="siteOf(currentOf(product), site.slug).inTicker === true"
              :aria-label="`В ленте, ${site.title}, ${product.sku}`"
              @change="event => onTickerChange(event, product, site.slug)"
            />
            <span class="products-card-ticker__site">{{ site.title }}</span>
          </label>
        </div>
        <div
          v-else
          class="products-card-prices"
        >
          <label
            v-for="site in sites"
            :key="site.slug"
            class="products-card-prices__cell"
          >
            <span class="products-card-prices__site">{{ site.title }}</span>
            <input
              type="text"
              inputmode="numeric"
              class="products-card-prices__input"
              :class="{
                pending: hasPending(product.sku, 'price', site.slug),
                error: cellProblem(product, site.slug),
              }"
              :value="siteOf(currentOf(product), site.slug).price"
              :aria-label="`Цена, ${site.title}, ${product.sku}`"
              @input="onPriceInput"
              @blur="event => onCardPriceCommit(event, product, site.slug)"
              @keydown="onCardPriceKey"
            />
          </label>
        </div>
        <ul
          v-if="field === 'price' && cellMarks(product).length"
          class="products-card__marks"
        >
          <li
            v-for="mark in cellMarks(product)"
            :key="mark.slug"
            class="products-card__mark"
            :class="mark.level"
          >
            {{ mark.title }}: {{ mark.text }}
          </li>
        </ul>
      </li>
    </ul>
  </div>
  <table
    v-else
    class="products-table"
    :style="{ minWidth: `${tableMinWidth}px` }"
  >
    <colgroup>
      <col class="products-table__select-col" />
      <col class="products-table__photo-col" />
      <col class="products-table__sku-col" />
      <col class="products-table__volume-col" />
      <col class="products-table__stock-col" />
      <col />
      <col
        v-if="field === 'inTicker'"
        class="products-table__scope-col"
      />
      <col
        v-for="index in columnCount"
        :key="index"
        class="products-table__scope-col"
      />
    </colgroup>
    <thead>
      <tr>
        <th
          rowspan="2"
          class="products-table__head products-table__select"
        >
          <input
            type="checkbox"
            class="admin-check"
            :checked="allOnPageSelected"
            aria-label="Выбрать все товары на странице"
            @change="emit('toggle-page')"
          />
        </th>
        <th
          rowspan="2"
          class="products-table__head"
        >
          <UTooltip
            text="Общее фото"
            :delay-duration="0"
            :content="{ side: 'bottom' }"
          >
            <UIcon
              name="i-lucide-image"
              class="products-table__photo-icon"
            />
          </UTooltip>
        </th>
        <th
          rowspan="2"
          class="products-table__head"
        >
          Артикул
        </th>
        <th
          rowspan="2"
          class="products-table__head"
        >
          Объём
        </th>
        <th
          rowspan="2"
          class="products-table__head"
        >
          Остаток
        </th>
        <th
          :colspan="columnCount + (field === 'inTicker' ? 2 : 1)"
          class="products-table-fields"
        >
          <UTabs
            v-model="field"
            :items="fieldItems"
            :content="false"
            variant="pill"
            size="xs"
            class="products-table-fields__tabs"
            :style="{ width: `${sites.length * scopeColumnWidth - 12}px` }"
          >
            <template #default="{ item }">
              <UTooltip
                :text="item.hint"
                :delay-duration="0"
                :content="{ side: 'bottom' }"
                :ui="tooltipUi"
              >
                <span>{{ item.label }}</span>
              </UTooltip>
            </template>
          </UTabs>
        </th>
      </tr>
      <tr>
        <th class="products-table__head">Название</th>
        <th
          v-if="field === 'inTicker'"
          class="products-table__scope-head products-table__all-head center"
        >
          {{ allSitesLabel }}
        </th>
        <th
          v-if="field === 'isTop'"
          class="products-table__scope-head center"
        >
          В топе
        </th>
        <template v-else>
          <th
            v-for="site in sites"
            :key="site.slug"
            class="products-table__scope-head"
            :class="{ center: field === 'inTicker' }"
          >
            {{ site.title }}
          </th>
        </template>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="product in products"
        :key="product.sku"
        :class="{ changed: next.has(product.sku) }"
      >
        <td class="products-table__select">
          <input
            type="checkbox"
            class="admin-check"
            :checked="selected.has(product.sku)"
            :aria-label="`Выбрать товар ${product.sku}`"
            @change="emit('toggle', product.sku)"
          />
        </td>
        <td class="products-table-photo">
          <img
            v-if="product.image"
            :src="product.image"
            :alt="product.title"
            loading="lazy"
            class="products-table-photo__image"
          />
        </td>
        <td class="products-table__sku">
          <NuxtLink
            :to="`/products/${product.sku}`"
            class="products-table-link"
          >
            {{ product.sku }}
          </NuxtLink>
        </td>
        <td class="products-table__volume">{{ product.volumeMl ? `${product.volumeMl} мл` : '' }}</td>
        <td>
          <StockCell
            :sku="product.sku"
            :stock="stock"
            :hidden="hiddenByStock(product, stock?.states ?? null)"
          />
        </td>
        <td
          class="products-table__name"
          :title="product.title"
        >
          <NuxtLink
            :to="`/products/${product.sku}`"
            class="products-table-link"
          >
            {{ product.title }}
          </NuxtLink>
        </td>
        <td
          v-if="field === 'isTop'"
          class="products-table-value"
        >
          <input
            type="checkbox"
            class="admin-check products-table-value__check"
            :class="{ pending: hasPending(product.sku, 'isTop', null) }"
            :checked="currentOf(product).isTop"
            :aria-label="`Топ, ${product.sku}`"
            @change="event => onTopChange(event, product)"
          />
        </td>
        <template v-else-if="field === 'inTicker'">
          <td class="products-table-value products-table__all">
            <input
              type="checkbox"
              class="admin-check products-table-value__check"
              :checked="tickerCount(product) === sites.length"
              :indeterminate="tickerCount(product) > 0 && tickerCount(product) < sites.length"
              :aria-label="`В ленте, ${allSitesLabel}, ${product.sku}`"
              @change="event => onTickerAllChange(event, product)"
            />
          </td>
          <td
            v-for="site in sites"
            :key="site.slug"
            class="products-table-value"
          >
            <input
              type="checkbox"
              class="admin-check products-table-value__check"
              :class="{ pending: hasPending(product.sku, 'inTicker', site.slug) }"
              :checked="siteOf(currentOf(product), site.slug).inTicker === true"
              :aria-label="`В ленте, ${site.title}, ${product.sku}`"
              @change="event => onTickerChange(event, product, site.slug)"
            />
          </td>
        </template>
        <template v-else>
          <td
            v-for="site in sites"
            :key="site.slug"
            class="products-table-value"
          >
            <input
              :ref="element => registerInput(site.slug, product.sku, element as Element | null)"
              type="text"
              inputmode="numeric"
              class="products-table-value__input"
              :class="{
                pending: hasPending(product.sku, 'price', site.slug),
                error: cellProblem(product, site.slug),
              }"
              :value="siteOf(currentOf(product), site.slug).price"
              :title="cellTitle(product, site.slug)"
              :aria-label="`Цена, ${site.title}, ${product.sku}`"
              @input="onPriceInput"
              @focus="onPriceFocus(site.slug, product.sku)"
              @blur="onPriceCommit"
              @keydown="event => moveFocus(event, site.slug, product.sku)"
            />
            <UTooltip
              v-if="cellMark(product, site.slug)"
              :text="cellMarkText(product, site.slug)"
              :delay-duration="0"
              :content="{ side: 'bottom' }"
              :ui="tooltipUi"
            >
              <UIcon
                name="i-lucide-triangle-alert"
                class="products-table-value__mark"
                :class="cellMark(product, site.slug)"
              />
            </UTooltip>
          </td>
        </template>
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
.products-table {
  width: 100%;
  table-layout: fixed;
  border-collapse: separate;
  border-spacing: 0;
  border-top: 1px solid var(--ui-border);
  border-left: 1px solid var(--ui-border);
}

.products-table__select-col {
  width: 34px;
}

.products-table__photo-col {
  width: 64px;
}

.products-table__sku-col {
  width: 84px;
}

.products-table__volume-col {
  width: 72px;
}

.products-table__stock-col {
  width: 168px;
}

.products-table__scope-col {
  width: 96px;
}

.products-table thead {
  position: sticky;
  top: calc(-1 * var(--admin-body-pad));
  z-index: 2;
}

.products-table th,
.products-table td {
  border-right: 1px solid var(--ui-border);
  border-bottom: 1px solid var(--ui-border);
  padding: var(--admin-row-pad) 8px;
  vertical-align: middle;
  font-size: 13px;
}

.products-table th {
  background: var(--ui-bg-muted);
  font-weight: 600;
  text-align: left;
  vertical-align: bottom;
}

.products-table th.products-table-fields {
  padding: 4px 6px;
}

.products-table-fields__tabs {
  min-width: max-content;
  margin-left: auto;
}

.products-table th.products-table__scope-head {
  white-space: normal;
  text-align: right;
}

.products-table th.products-table__scope-head.center {
  text-align: center;
}

.products-table th.products-table__all-head,
.products-table td.products-table__all {
  background: color-mix(in oklch, var(--ui-primary) 10%, var(--ui-bg));
}

.products-table th.products-table__select,
.products-table td.products-table__select {
  padding-right: 4px;
  padding-left: 10px;
}

.products-table__photo-icon {
  display: block;
  width: 16px;
  height: 16px;
  color: var(--ui-text-muted);
}

.products-table td.products-table-photo {
  padding-top: 4px;
  padding-bottom: 4px;
}

.products-table-photo__image {
  display: block;
  max-width: none;
  width: 48px;
  height: 48px;
  object-fit: contain;
  background: var(--ui-bg-muted);
  border-radius: var(--ui-radius);
}

.products-table__volume {
  white-space: nowrap;
  color: var(--ui-text-muted);
}

.products-table-link {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--ui-text);
}

.products-table__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.products-table tr.changed td {
  background: var(--admin-changed-bg);
}

.products-table tr.changed td:first-child {
  box-shadow: inset 4px 0 0 var(--admin-accent);
}

.products-table td.products-table-value {
  position: relative;
  padding: 0;
}

.products-table-value__input {
  position: absolute;
  top: 50%;
  left: 6px;
  width: calc(100% - 12px);
  height: 32px;
  transform: translateY(-50%);
  padding: 0 8px;
  text-align: right;
  font-size: 13px;
  color: var(--ui-text);
  background: var(--ui-bg);
  border: 1px solid var(--ui-border-accented);
  border-radius: calc(var(--ui-radius) * 1.5);
}

.products-table-value__input:hover {
  border-color: var(--ui-text-dimmed);
}

.products-table-value__input.pending {
  border-color: var(--admin-accent);
  box-shadow: 0 0 0 1px var(--admin-accent);
  font-weight: 600;
}

.products-table-value__input.error {
  border-color: var(--ui-error);
  box-shadow: 0 0 0 1px var(--ui-error);
}

.products-table-value__input:focus-visible {
  outline: none;
  border-color: var(--ui-primary);
  box-shadow: 0 0 0 1px var(--ui-primary);
}

.products-table-value__mark {
  position: absolute;
  top: 50%;
  left: 12px;
  width: 14px;
  height: 14px;
  transform: translateY(-50%);
  color: var(--ui-color-warning-600);
}

.products-table-value__mark.error {
  color: var(--ui-error);
}

.products-table-value__check {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
}

.products-cards {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.products-cards__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.products-cards__all {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
}

.products-cards__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.products-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--ui-border);
  border-radius: calc(var(--ui-radius) * 2);
}

.products-card.changed {
  background: var(--admin-changed-bg);
  box-shadow: inset 4px 0 0 var(--admin-accent);
}

.products-card__top {
  display: flex;
  align-items: center;
  gap: 10px;
}

.products-card__top .admin-check {
  flex-shrink: 0;
}

.products-card__photo {
  flex-shrink: 0;
  width: 48px;
  height: 48px;
  object-fit: contain;
  background: var(--ui-bg-muted);
  border-radius: var(--ui-radius);
}

.products-card__name {
  min-width: 0;
  font-size: 14px;
  font-weight: 500;
  color: var(--ui-text-highlighted);
  overflow-wrap: anywhere;
}

.products-card__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  font-size: 13px;
  color: var(--ui-text-muted);
}

.products-card-top {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
}

.products-card-ticker {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 8px;
}

.products-card-ticker__cell {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 14px;
}

.products-card-ticker__all {
  grid-column: 1 / -1;
  font-weight: 600;
}

.products-card-ticker__cell .admin-check {
  flex-shrink: 0;
}

.products-card-ticker__site {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.products-card-prices {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.products-card-prices__cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.products-card-prices__site {
  overflow: hidden;
  font-size: 12px;
  color: var(--ui-text-muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.products-card-prices__input {
  width: 100%;
  height: 36px;
  padding: 0 10px;
  text-align: right;
  font-size: 16px;
  color: var(--ui-text);
  background: var(--ui-bg);
  border: 1px solid var(--ui-border-accented);
  border-radius: calc(var(--ui-radius) * 1.5);
}

.products-card-prices__input.pending {
  border-color: var(--admin-accent);
  box-shadow: 0 0 0 1px var(--admin-accent);
  font-weight: 600;
}

.products-card-prices__input.error {
  border-color: var(--ui-error);
  box-shadow: 0 0 0 1px var(--ui-error);
}

.products-card-prices__input:focus-visible {
  outline: none;
  border-color: var(--ui-primary);
  box-shadow: 0 0 0 1px var(--ui-primary);
}

.products-card__marks {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.products-card__mark {
  font-size: 13px;
  color: var(--ui-color-warning-600);
}

.products-card__mark.error {
  color: var(--ui-error);
}
</style>
