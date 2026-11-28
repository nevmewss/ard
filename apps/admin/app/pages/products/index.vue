<script setup lang="ts">
import type { AdminPriceProblem, AdminProductRow, AdminProductsResponse } from '@limans/contracts/admin-products'
import { filterAdminList, sortAdminList } from '@limans/domain/admin-list'
import { applyListEdits, listEditJournal, type ListEdit } from '@limans/domain/admin-list-edit'
import { cardPriceProblems, siteSectionMedians } from '@limans/domain/admin-price'
import { wizardUndo, type WizardNote } from '@limans/domain/admin-price-wizard'
import type { DiffRow } from '~/components/DiffModal.vue'
import type { PanelAction } from '~/components/AdminPanel.vue'
import type { WizardApply } from '~/components/PriceWizardModal.vue'
import type { PhotoBatchApplied } from '~/components/PhotoBatchModal.vue'
import type { ImportApplied } from '~/components/ProductsImportModal.vue'

const api = useAdminApi()
const adminStock = useAdminStock()
const sitesStore = useSitesStore()
const listSave = useProductListSave()
const { siteTitle } = useSites()
const toast = useToast()
const session = useSessionStore()
const isNarrow = useIsNarrow()

const updatedAt = ref(new Date())
const isRefreshing = ref(false)
const { data, refresh, error } = await useAsyncData('admin-products', async () => {
  const response = await api<AdminProductsResponse>('/products')
  updatedAt.value = new Date()
  return response
})
const updatedAtText = computed(() =>
  updatedAt.value.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
)

const stock = ref<AdminStock | null>()
const isStockLoading = computed(() => stock.value === undefined)
async function loadStock() {
  const next = await adminStock.load()
  if (next) {
    stock.value = next
    return
  }
  if (stock.value === undefined) {
    stock.value = null
  }
  toast.add({ title: 'Не получилось загрузить остатки, попробуйте ещё раз', color: 'error' })
}
onMounted(loadStock)
const stockAtText = computed(() => {
  if (!stock.value?.at) {
    return undefined
  }
  const at = new Date(stock.value.at)
  const time = at.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
  return at.toDateString() === new Date().toDateString()
    ? time
    : `${at.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })} ${time}`
})
const updatedText = computed(() =>
  stockAtText.value
    ? `Обновлено в ${updatedAtText.value}, остатки на ${stockAtText.value}`
    : `Обновлено в ${updatedAtText.value}`
)

async function reloadList() {
  isRefreshing.value = true
  const previous = data.value
  try {
    const stockLoading = loadStock()
    await refresh()
    // a failed refresh resolves without throwing and leaves data undefined
    if (error.value) {
      data.value = previous
      toast.add({ title: 'Не получилось обновить список, попробуйте ещё раз', color: 'error' })
    }
    await stockLoading
  } finally {
    isRefreshing.value = false
  }
}
const catalog = computed(() => (data.value && 'products' in data.value ? data.value : { products: [], sections: [] }))

const field = ref<ListField>('price')
const pageSize = 50

const filters = useUrlFilters({
  tab: raw => (raw === 'top' || raw === 'stock' ? raw : undefined),
  section: raw =>
    raw && (!catalog.value.sections.length || catalog.value.sections.some(section => section.slug === raw))
      ? raw
      : undefined,
  q: raw => raw?.trim() || undefined,
  page: raw => (raw && /^[1-9]\d*$/.test(raw) && raw !== '1' ? raw : undefined),
})

type ListView = 'all' | 'top' | 'stock'
const listView = computed(() => (filters.values.value.tab ?? 'all') as ListView)
const sectionFilter = computed(() => filters.values.value.section ?? 'all')
const search = useUrlText(
  computed(() => filters.values.value.q),
  value => filters.update({ q: value, page: undefined })
)

function setListView(value: string | number) {
  filters.update({ tab: String(value), page: undefined })
}

function setSection(value: string) {
  filters.update({ section: value, page: undefined })
}

const visibleSites = computed(() => sitesStore.sites.filter(site => sitesStore.selected.includes(site.slug)))

const sectionTitles = computed(() =>
  Object.fromEntries(catalog.value.sections.map(section => [section.slug, section.title]))
)

const sectionOptions = computed(() => [
  { label: 'Все разделы', value: 'all' },
  ...catalog.value.sections.map(section => ({ label: section.title, value: section.slug })),
])

function listed(view: ListView) {
  return sortAdminList(
    filterAdminList(
      catalog.value.products,
      {
        section: sectionFilter.value === 'all' ? null : sectionFilter.value,
        query: search.value,
        topOnly: view === 'top',
        outOfStockOnly: view === 'stock',
      },
      stock.value?.states ?? null
    ),
    search.value
  )
}

const productsByView = computed(() => ({ all: listed('all'), top: listed('top'), stock: listed('stock') }))

const listViewItems = computed(() => [
  { label: `Все товары ${productsByView.value.all.length}`, value: 'all' },
  { label: `Топовые ${productsByView.value.top.length}`, value: 'top' },
  {
    label: isStockLoading.value
      ? 'Не видны из-за остатка'
      : `Не видны из-за остатка ${productsByView.value.stock.length}`,
    value: 'stock',
  },
])
const isListPending = computed(() => listView.value === 'stock' && isStockLoading.value)
const emptyState = computed(() => {
  if (listView.value !== 'stock') {
    return { icon: 'i-lucide-search-x', title: 'Ничего не нашлось', description: 'Измените поиск или раздел' }
  }
  return stock.value?.states
    ? {
        icon: 'i-lucide-package',
        title: 'Из-за остатка ничего не скрыто',
        description: 'Все показанные товары по этому разделу и поиску есть в наличии',
      }
    : {
        icon: 'i-lucide-package',
        title: 'Остатков нет',
        description: 'OpenCart пока не ответил, вкладка заполнится после его первого ответа',
      }
})

const filteredProducts = computed(() => productsByView.value[listView.value])

const lastPage = computed(() => Math.max(1, Math.ceil(filteredProducts.value.length / pageSize)))
const page = computed(() => Math.min(Number(filters.values.value.page ?? 1), lastPage.value))

watch(
  [page, isListPending],
  ([value, isPending]) => {
    if (!isPending && catalog.value.products.length && String(value) !== (filters.values.value.page ?? '1')) {
      filters.update({ page: String(value) })
    }
  },
  { immediate: true }
)

const pageProducts = computed(() => {
  const start = (page.value - 1) * pageSize
  return filteredProducts.value.slice(start, start + pageSize)
})

const pageRangeLabel = computed(() => {
  const total = filteredProducts.value.length
  const start = (page.value - 1) * pageSize + 1
  return `${start}-${Math.min(page.value * pageSize, total)} из ${total}`
})

const selected = ref<Set<string>>(new Set())
const selectedSkus = computed(() => [...selected.value])
const showSelectAllByFilter = computed(() => filteredProducts.value.some(product => !selected.value.has(product.sku)))

function toggle(sku: string) {
  const next = new Set(selected.value)
  if (!next.delete(sku)) {
    next.add(sku)
  }
  selected.value = next
}

function togglePage() {
  const next = new Set(selected.value)
  const allSelected = pageProducts.value.every(product => next.has(product.sku))
  for (const product of pageProducts.value) {
    if (allSelected) {
      next.delete(product.sku)
    } else {
      next.add(product.sku)
    }
  }
  selected.value = next
}

function selectAllByFilter() {
  selected.value = new Set([...selected.value, ...filteredProducts.value.map(product => product.sku)])
}

function clearSelection() {
  selected.value = new Set()
}

const sectionMedians = computed(() => siteSectionMedians(catalog.value.products))

const pending = ref<PendingEdits>(new Map())
const pendingEdits = computed(() => [...pending.value.values()])
const pendingMessage = computed(() =>
  plural(pending.value.size, 'несохранённое изменение', 'несохранённых изменения', 'несохранённых изменений')
)

const editedProducts = computed(() => {
  const skus = new Set(pendingEdits.value.map(edit => edit.sku))
  return catalog.value.products.filter(product => skus.has(product.sku))
})
const nextProducts = computed(
  () => new Map(editedProducts.value.map(product => [product.sku, applyListEdits(product, pendingEdits.value)]))
)
const problems = computed(
  () => new Map([...nextProducts.value].map(([sku, product]) => [sku, cardPriceProblems(product)]))
)

function setPending(edit: ListEdit) {
  const product = catalog.value.products.find(item => item.sku === edit.sku)
  if (!product) {
    return
  }
  const normalized = normalizeListEdit(product, edit)
  const next = new Map(pending.value)
  if (normalized) {
    next.set(listEditKey(edit), normalized)
  } else {
    next.delete(listEditKey(edit))
  }
  pending.value = next
}

function discardPending() {
  pending.value = new Map()
}

useUnsavedGuard(() => pending.value.size > 0, 'Правки в списке товаров пропадут.')

const diffOpen = ref(false)
const isSaving = ref(false)
const serverProblems = ref<Map<string, AdminPriceProblem[]>>(new Map())

function problemText(problem: Pick<AdminPriceProblem, 'site' | 'problem'>) {
  return priceProblemText(problem.problem, siteTitle(problem.site))
}

const diffRows = computed<DiffRow[]>(() => {
  const journal = listEditJournal(
    editedProducts.value,
    editedProducts.value.map(product => nextProducts.value.get(product.sku)!),
    pendingEdits.value
  )
  const reported = new Set<string>()
  return journal.flatMap(entry =>
    entry.products.map(product => {
      const found = problems.value.get(product.sku)
      const reasons = found?.length ? found : (serverProblems.value.get(product.sku) ?? [])
      const error = reported.has(product.sku) ? '' : reasons.map(problemText).join('; ')
      reported.add(product.sku)
      return {
        sku: product.sku,
        title: product.title,
        scope: siteTitle(entry.scope),
        before: product.changes.map(change => `${change.field} ${change.before}`).join(', '),
        after: product.changes.map(change => `${change.field} ${change.after}`).join(', '),
        error: error || undefined,
      }
    })
  )
})

function openSaveDiff() {
  serverProblems.value = new Map()
  diffOpen.value = true
}

function replaceRows(products: AdminProductRow[]) {
  const fresh = new Map(products.map(product => [product.sku, product]))
  if (data.value && 'products' in data.value) {
    data.value = { ...data.value, products: data.value.products.map(product => fresh.get(product.sku) ?? product) }
  }
}

const wizardOpen = ref(false)
const isWizardSaving = ref(false)
const wizardProblems = ref<string[]>([])

watch(wizardOpen, () => {
  wizardProblems.value = []
})

function problemLines(problems: { sku: string; problems: AdminPriceProblem[] }[]) {
  const shown = problems.slice(0, 10).map(item => `${item.sku} - ${item.problems.map(problemText).join('; ')}`)
  return problems.length > shown.length
    ? [...shown, `И ещё ${plural(problems.length - shown.length, 'товар', 'товара', 'товаров')} с такой же ошибкой`]
    : shown
}

function failureText(result: ProductListSaved, edits: ListEdit[], base: string) {
  if (result && 'failure' in result) {
    if (result.failure === 'invalid_edits') {
      return `${base}: товар ${result.sku} изменился, пока вы работали. Обновите страницу`
    }
    if (edits.some(edit => typeof edit.value === 'number' && Math.abs(edit.value) > 1_000_000)) {
      return `${base}: цена не может быть больше 1 000 000`
    }
  }
  return `${base}, попробуйте ещё раз`
}

async function applyWizard({ edits, note, count, siteCount }: WizardApply) {
  const undoEdits = wizardUndo(
    catalog.value.products.filter(product => edits.some(edit => edit.sku === product.sku)),
    edits
  )
  isWizardSaving.value = true
  wizardProblems.value = []
  const result = await listSave.save(edits, note)
  isWizardSaving.value = false
  if (result && 'problems' in result) {
    wizardProblems.value = problemLines(result.problems)
    return
  }
  if (!result || !('products' in result)) {
    toast.add({ title: failureText(result, edits, 'Не получилось применить'), color: 'error' })
    return
  }
  replaceRows(result.products)
  wizardOpen.value = false
  clearSelection()
  const productsText =
    siteCount > 1
      ? `${plural(count, 'цена', 'цены', 'цен')} на ${plural(siteCount, 'сайте', 'сайтах', 'сайтах')}`
      : plural(count, 'товар', 'товара', 'товаров')
  toast.add({
    title: 'Цены изменены',
    description: productsText,
    color: 'success',
    duration: 10000,
    actions: [
      {
        label: 'Вернуть',
        color: 'neutral',
        variant: 'outline',
        onClick: () => undoWizard(undoEdits, note, productsText),
      },
    ],
  })
}

async function undoWizard(edits: ListEdit[], note: WizardNote, productsText: string) {
  const result = await listSave.save(edits, { ...note, undo: true })
  if (result && 'problems' in result) {
    toast.add({
      title: 'Не получилось вернуть цены, попробуйте ещё раз',
      description: problemLines(result.problems).join('. '),
      color: 'error',
    })
    return
  }
  if (!result || !('products' in result)) {
    toast.add({ title: failureText(result, edits, 'Не получилось вернуть цены'), color: 'error' })
    return
  }
  replaceRows(result.products)
  toast.add({ title: 'Цены возвращены', description: productsText, color: 'success' })
}

const photoBatchOpen = ref(false)
const productPhotos = useProductPhotos()

function onPhotosApplied({ products, previous, site, count }: PhotoBatchApplied) {
  replaceRows(products)
  const productsText = plural(count, 'товар', 'товара', 'товаров')
  toast.add({
    title: 'Фото обновлены',
    description: productsText,
    color: 'success',
    duration: 10000,
    actions: [
      {
        label: 'Вернуть',
        color: 'neutral',
        variant: 'outline',
        onClick: () => undoPhotos(previous, site, productsText),
      },
    ],
  })
}

async function undoPhotos(previous: { sku: string; path: string | null }[], site: string | null, productsText: string) {
  const { linked, failed } = await productPhotos.linkChunked(site, previous, true)
  replaceRows(linked.products)
  if (failed.length) {
    toast.add({ title: 'Не получилось вернуть фото, попробуйте ещё раз', color: 'error' })
    return
  }
  toast.add({ title: 'Фото возвращены', description: productsText, color: 'success' })
}

const exportOpen = ref(false)
const importOpen = ref(false)

const exportQuery = computed(() => ({
  section: sectionFilter.value === 'all' ? undefined : sectionFilter.value,
  q: search.value || undefined,
  top: listView.value === 'top' ? '1' : undefined,
}))

const exportCount = computed(
  () => (listView.value === 'stock' ? productsByView.value.all : filteredProducts.value).length
)

async function onImported({ updated, created }: ImportApplied) {
  await refresh()
  toast.add({ title: `Изменено ${updated}, создано ${created}`, color: 'success' })
}

const panelActions = computed<PanelAction[]>(() => [
  {
    label: 'Мастер цен',
    icon: 'i-lucide-wand-sparkles',
    outline: true,
    onSelect: () => {
      wizardOpen.value = true
    },
  },
  {
    label: 'Фото пачкой',
    icon: 'i-lucide-images',
    outline: true,
    onSelect: () => {
      photoBatchOpen.value = true
    },
  },
  {
    label: 'Выгрузить',
    icon: 'i-lucide-download',
    outline: true,
    onSelect: () => {
      exportOpen.value = true
    },
  },
  ...(session.account?.isOwner
    ? [
        {
          label: 'Загрузить файлом',
          icon: 'i-lucide-upload',
          outline: true,
          onSelect: () => {
            importOpen.value = true
          },
        },
      ]
    : []),
  { label: 'Добавить товар', icon: 'i-lucide-plus', onSelect: () => navigateTo('/products/new') },
])

async function applyPending() {
  isSaving.value = true
  const result = await listSave.save(pendingEdits.value)
  isSaving.value = false
  if (result && 'products' in result) {
    replaceRows(result.products)
    pending.value = new Map()
    diffOpen.value = false
    toast.add({
      title: 'Сохранено',
      description: plural(result.products.length, 'товар', 'товара', 'товаров'),
      color: 'success',
    })
    return
  }
  if (result && 'problems' in result) {
    serverProblems.value = new Map(result.problems.map(item => [item.sku, item.problems]))
    return
  }
  diffOpen.value = false
  toast.add({ title: failureText(result, pendingEdits.value, 'Не получилось сохранить'), color: 'error' })
}

const hasFilters = computed(
  () => listView.value !== 'all' || sectionFilter.value !== 'all' || search.value.trim() !== ''
)

function resetFilters() {
  search.value = ''
  filters.update({ tab: undefined, section: undefined, q: undefined, page: undefined })
}
</script>

<template>
  <AdminPanel
    title="Товары"
    :actions="panelActions"
  >
    <div class="products-page">
      <div class="products-page-toolbar">
        <UTabs
          :model-value="listView"
          :items="listViewItems"
          :content="false"
          variant="link"
          :ui="{ list: 'overflow-x-auto', indicator: 'bottom-0', trigger: 'shrink-0' }"
          class="products-page-toolbar__tabs"
          @update:model-value="setListView"
        />
        <USelect
          :model-value="sectionFilter"
          :items="sectionOptions"
          aria-label="Раздел"
          :ui="{ base: 'w-50' }"
          class="products-page-toolbar__section"
          @update:model-value="setSection"
        />
        <UInput
          v-model="search"
          placeholder="Поиск по названию, бренду или артикулу"
          aria-label="Поиск товара"
          icon="i-lucide-search"
          class="products-page-toolbar__search"
        />
        <UButton
          v-if="hasFilters"
          label="Сбросить фильтры"
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          @click="resetFilters"
        />
        <div class="products-page-toolbar__updated">
          <span>{{ updatedText }}</span>
          <UTooltip
            :text="pending.size ? 'Сначала сохраните или отмените правки' : undefined"
            :disabled="!pending.size"
            :delay-duration="0"
          >
            <span>
              <UButton
                label="Обновить"
                icon="i-lucide-refresh-cw"
                color="neutral"
                variant="ghost"
                size="sm"
                :disabled="pending.size > 0"
                :loading="isRefreshing"
                @click="reloadList"
              />
            </span>
          </UTooltip>
        </div>
      </div>
      <p
        v-if="isListPending"
        class="products-page__pending"
      >
        Загружаю остатки
      </p>
      <UEmpty
        v-else-if="filteredProducts.length === 0"
        v-bind="emptyState"
        :actions="[{ label: 'Сбросить фильтры', color: 'neutral', variant: 'outline', onClick: resetFilters }]"
      />
      <template v-else>
        <div class="products-page__table-scroll">
          <ProductsTable
            v-model:field="field"
            :products="pageProducts"
            :sites="visibleSites"
            :pending="pending"
            :next="nextProducts"
            :problems="problems"
            :section-medians="sectionMedians"
            :section-titles="sectionTitles"
            :selected="selected"
            :stock="stock"
            @edit="setPending"
            @toggle="toggle"
            @toggle-page="togglePage"
          />
        </div>
        <div class="products-page-footer">
          <span class="products-page-footer__range">{{ pageRangeLabel }}</span>
          <UPagination
            :page="page"
            :total="filteredProducts.length"
            :items-per-page="pageSize"
            :sibling-count="isNarrow ? 1 : 2"
            @update:page="filters.update({ page: String($event) })"
          />
        </div>
      </template>
    </div>
    <div
      v-if="selected.size || pending.size"
      class="products-page-dock"
    >
      <BulkBar
        v-if="selected.size"
        :count="selected.size"
        :total-filtered="filteredProducts.length"
        :show-select-all="showSelectAllByFilter"
        @price-wizard="wizardOpen = true"
        @clear="clearSelection"
        @select-all="selectAllByFilter"
      />
      <SaveBar
        v-if="pending.size"
        :message="pendingMessage"
        @save="openSaveDiff"
        @discard="discardPending"
      />
    </div>
    <PriceWizardModal
      v-model:open="wizardOpen"
      :products="catalog.products"
      :selected-skus="selectedSkus"
      :sites="visibleSites"
      :section-medians="sectionMedians"
      :section-titles="sectionTitles"
      :blocked="pending.size > 0"
      :server-problems="wizardProblems"
      :is-saving="isWizardSaving"
      @apply="applyWizard"
      @change="wizardProblems = []"
    />
    <PhotoBatchModal
      v-model:open="photoBatchOpen"
      :products="catalog.products"
      @applied="onPhotosApplied"
    />
    <ProductsExportModal
      v-model:open="exportOpen"
      :count="exportCount"
      :query="exportQuery"
    />
    <ProductsImportModal
      v-model:open="importOpen"
      :blocked="pending.size > 0"
      @applied="onImported"
    />
    <DiffModal
      v-model:open="diffOpen"
      :rows="diffRows"
      :is-saving="isSaving"
      @apply="applyPending"
    />
  </AdminPanel>
</template>

<style scoped>
.products-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  container-type: inline-size;
}

.products-page-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.products-page__pending {
  padding: 48px 0;
  text-align: center;
  color: var(--ui-text-muted);
}

.products-page-toolbar__updated {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  color: var(--ui-text-muted);
  font-size: 13px;
}

.products-page-toolbar__tabs {
  flex-shrink: 0;
  max-width: 100%;
}

.products-page-toolbar__search {
  flex: 1 1 260px;
  min-width: 200px;
}

@container (width < 1070px) {
  .products-page__table-scroll {
    overflow-x: auto;
  }
}

.products-page-dock {
  position: sticky;
  bottom: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding-bottom: 16px;
}

.products-page-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.products-page-footer__range {
  font-size: 13px;
  color: var(--ui-text-muted);
}

@media (max-width: 767px) {
  .products-page-toolbar :deep(.products-page-toolbar__section),
  .products-page-toolbar__search {
    flex: 1 1 100%;
    width: 100%;
  }

  .products-page-toolbar__updated {
    flex: 1 1 100%;
    justify-content: space-between;
    margin-left: 0;
  }

  .products-page-footer {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
