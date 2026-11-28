<script setup lang="ts">
import type { AdminCard, AdminCardOptions } from '@limans/contracts/admin-product-card'
import type { AdminProductRow } from '@limans/contracts/admin-products'
import { hiddenByStock } from '@limans/domain/admin-list'
import { cardPriceProblems, priceWarning } from '@limans/domain/admin-price'
import type { MatrixMark, MatrixRow, MatrixSite, MatrixValue } from './SiteMatrix.vue'
import type { ProductDiffItem } from './ProductDiffSummary.vue'

const props = defineProps<{
  product: CardDraft
  options: AdminCardOptions
  isNew: boolean
  sources?: AdminProductRow[]
}>()

const sitesStore = useSitesStore()
const productCard = useProductCard()
const productPhotos = useProductPhotos()
const toast = useToast()
const router = useRouter()
const confirm = useConfirm()
const { siteTitle } = useSites()

function cloneCard(card: CardDraft): CardDraft {
  return JSON.parse(JSON.stringify(card))
}

const saved = ref(cloneCard(props.product))
const draft = ref(cloneCard(props.product))
const isSaving = ref(false)
const uploadingPhoto = ref<string | null>(null)

const collator = new Intl.Collator('uk')
const sectionItems = computed(() =>
  props.options.sections.map(section => ({ label: section.title, value: section.slug }))
)
const knownBrands = ref([...props.options.brands])
const knownGroups = ref([...props.options.aromaGroups])
const brands = computed(() => [...knownBrands.value].sort(collator.compare))

const siteCards = computed(() =>
  sitesStore.sites.flatMap(site => {
    const card = draft.value.sites.find(item => item.site === site.slug)
    return card ? [{ title: site.title, card }] : []
  })
)
const matrixSites = computed<MatrixSite[]>(() => siteCards.value.map(({ title, card }) => ({ slug: card.site, title })))

const commonTitle = computed(() => draft.value.title)
const titleMissing = computed(() => !draft.value.title.trim())
const isDirty = computed(() => JSON.stringify(draft.value) !== JSON.stringify(saved.value))
const showRequired = computed(() => isDirty.value || !props.isNew)

const skuValue = computed(() => draft.value.sku.trim())
const skuProblem = computed(() =>
  skuValue.value.length > 32 || /\s/.test(skuValue.value) ? 'Артикул - до 32 символов, без пробелов' : undefined
)
const takenBy = ref<string | null>(null)
const notInOpencart = ref(false)
watch(skuValue, () => {
  takenBy.value = null
  notInOpencart.value = false
})

const debouncedSku = useDebounced(skuValue, 400)
const adminStock = useAdminStock()
const stock = ref<AdminStock | null>()
onMounted(async () => {
  stock.value = await adminStock.load()
})
const hiddenFromSites = computed(
  () => !props.isNew && hiddenByStock({ sku: skuValue.value }, stock.value?.states ?? null)
)
const skuKnown = ref<boolean | null>(null)
watch(debouncedSku, async value => {
  skuKnown.value = null
  if (!value || value === saved.value.sku || skuProblem.value) {
    return
  }
  const known = await productCard.isKnownInOpencart(value)
  if (known && stock.value?.states && !Object.hasOwn(stock.value.states, value)) {
    stock.value = (await adminStock.load()) ?? stock.value
  }
  if (value === debouncedSku.value) {
    skuKnown.value = known
  }
})
const skuError = computed(() => {
  if (notInOpencart.value || (skuKnown.value === false && skuValue.value === debouncedSku.value)) {
    return 'В опенкарте нет такого артикула - сначала заведите товар там'
  }
  return takenBy.value === null ? skuProblem.value : `Этот артикул уже у товара "${takenBy.value}"`
})

const copyFrom = ref<string | undefined>(undefined)
const copyItems = computed(() =>
  (props.sources ?? []).map(product => ({ label: `${product.sku} - ${product.title}`, value: product.sku }))
)

function copyOf(source: CardDraft): CardDraft {
  return {
    ...cloneCard(source),
    sku: draft.value.sku,
    photo: null,
    sites: sitesStore.sites.map(site => ({
      site: site.slug,
      price: source.sites.find(item => item.site === site.slug)?.price ?? null,
      photo: null,
    })),
  }
}

watch(copyFrom, async sourceSku => {
  if (!sourceSku) {
    return
  }
  const source = await productCard.load(sourceSku).catch(() => null)
  if (source) {
    draft.value = copyOf(source.product)
  } else {
    toast.add({ title: 'Не получилось скопировать товар, попробуйте ещё раз', color: 'error' })
  }
})

const priceProblems = computed(() =>
  cardPriceProblems({
    sites: draft.value.sites.flatMap(card => (card.price === null ? [] : [{ site: card.site, price: card.price }])),
  })
)
const missingPrices = computed(() => draft.value.sites.filter(card => card.price === null).map(card => card.site))
const priceProblemTexts = computed(() => [
  ...priceProblems.value.map(({ site, problem }) => priceProblemText(problem, siteTitle(site))),
  ...missingPrices.value.map(site => `${siteTitle(site)} - укажите цену`),
])

function isPriceWarning(card: CardDraft['sites'][number]) {
  return (
    card.price !== null &&
    priceWarning(
      card.price,
      saved.value.sites.find(item => item.site === card.site)?.price ?? null,
      props.options.sectionMedians[card.site]?.[draft.value.section]
    )
  )
}

const priceMarks = computed(() => {
  const marks: Record<string, MatrixMark> = {}
  if (!showRequired.value) {
    return marks
  }
  for (const { site, problem } of priceProblems.value) {
    marks[site] = { level: 'error', text: priceProblemText(problem) }
  }
  for (const site of missingPrices.value) {
    marks[site] = { level: 'error', text: 'Укажите цену' }
  }
  for (const { card } of siteCards.value) {
    if (!marks[card.site] && isPriceWarning(card)) {
      const section = draft.value.section
      const sectionTitle = props.options.sections.find(item => item.slug === section)?.title ?? section
      marks[card.site] = {
        level: 'warning',
        text: priceWarningText(sectionTitle, card.price!, props.options.sectionMedians[card.site]![section]!),
      }
    }
  }
  return marks
})

const canSave = computed(
  () =>
    !titleMissing.value &&
    draft.value.section !== '' &&
    draft.value.brand.trim() !== '' &&
    skuValue.value !== '' &&
    !skuError.value &&
    !priceProblems.value.length &&
    !missingPrices.value.length &&
    !uploadingPhoto.value &&
    !isSaving.value
)

const rows = computed<MatrixRow[]>(() => [
  {
    key: 'price',
    label: 'Цена',
    hint: priceFieldHints.price,
    kind: 'number',
    suffix: ' грн',
    common: null,
    isSiteOnly: true,
    sites: Object.fromEntries(siteCards.value.map(({ card }) => [card.site, card.price])),
    marks: priceMarks.value,
  },
])

const diffItems = computed<ProductDiffItem[]>(() =>
  siteCards.value.flatMap(({ title, card }) => {
    const items: ProductDiffItem[] = []
    if (card.photo !== null) {
      items.push({ field: 'photo', label: 'фото', site: card.site, siteLabel: title })
    }
    return items
  })
)

function handleSite(key: string, site: string, value: MatrixValue | undefined) {
  const card = draft.value.sites.find(item => item.site === site)
  if (!card) {
    return
  }
  if (key === 'price') {
    card.price = value === undefined ? null : Number(value)
  }
}

async function replacePhoto(site: string | null, file: File) {
  uploadingPhoto.value = site ?? 'common'
  const result = await productPhotos.upload(saved.value.sku, site, file)
  uploadingPhoto.value = null
  if (!('path' in result)) {
    toast.add({ title: 'Фото не загрузилось', description: photoFailureText(result.failure), color: 'error' })
    return
  }
  if (site === null) {
    draft.value.photo = result.path
    return
  }
  const card = draft.value.sites.find(item => item.site === site)
  if (card) {
    card.photo = result.path
  }
}

function resetSitePhoto(site: string) {
  const card = draft.value.sites.find(item => item.site === site)
  if (card) {
    card.photo = null
  }
}

async function save() {
  if (!canSave.value) {
    return
  }
  isSaving.value = true
  const body = {
    sku: skuValue.value,
    title: draft.value.title,
    section: draft.value.section,
    brand: draft.value.brand,
    aromaGroups: draft.value.aromaGroups,
    collections: draft.value.collections,
    descriptionHtml: draft.value.descriptionHtml,
    isTop: draft.value.isTop,
    photo: draft.value.photo,
    sites: draft.value.sites.flatMap(card =>
      card.price === null ? [] : [{ site: card.site, price: card.price, photo: card.photo }]
    ),
  }
  const result = props.isNew ? await productCard.create(body) : await productCard.save(props.product.sku, body)
  isSaving.value = false
  if (result && 'product' in result) {
    remember(result.product)
    saved.value = cloneCard(result.product)
    draft.value = cloneCard(result.product)
    if (props.isNew) {
      toast.add({ title: 'Товар добавлен', color: 'success' })
      await router.push(`/products/${encodeURIComponent(result.product.sku)}`)
      return
    }
    toast.add({ title: 'Товар сохранён', color: 'success' })
    if (result.product.sku !== props.product.sku) {
      await router.replace(`/products/${encodeURIComponent(result.product.sku)}`)
    }
    return
  }
  if (result && 'notInOpencart' in result) {
    notInOpencart.value = true
    return
  }
  if (result && 'takenBy' in result) {
    takenBy.value = result.takenBy
  }
  toast.add({
    title: 'Не получилось сохранить',
    description: result && 'field' in result ? cardProblemText(result.field) : undefined,
    color: 'error',
  })
}

async function removeProduct() {
  const confirmed = await confirm({
    title: `Удалить товар ${saved.value.sku} "${saved.value.title}"?`,
    description: 'Он пропадёт со всех сайтов, прошлые заказы останутся.',
    confirmLabel: 'Удалить',
    danger: true,
  })
  if (!confirmed) {
    return
  }
  const result = await productCard.remove(props.product.sku)
  if (result === 'failed') {
    toast.add({ title: 'Не получилось удалить, попробуйте ещё раз', color: 'error' })
    return
  }
  saved.value = cloneCard(draft.value)
  toast.add({ title: result === 'removed' ? 'Товар удалён' : 'Товар уже удалён', color: 'success' })
  await router.push('/products')
}

function remember(card: AdminCard) {
  if (!knownBrands.value.includes(card.brand)) {
    knownBrands.value = [...knownBrands.value, card.brand]
  }
  knownGroups.value = [...knownGroups.value, ...card.aromaGroups.filter(group => !knownGroups.value.includes(group))]
}

function cancel() {
  draft.value = cloneCard(saved.value)
  copyFrom.value = undefined
}

function showDiff(item: ProductDiffItem) {
  const target =
    document.querySelector<HTMLElement>(`[data-cell="${item.field}:${item.site}"]`) ??
    document.getElementById(`field-${item.field}`)
  if (!target) {
    return
  }
  target.scrollIntoView({
    behavior: 'smooth',
    block: target.offsetHeight > window.innerHeight / 2 ? 'start' : 'center',
  })
  target.classList.remove('admin-flash')
  void target.offsetWidth
  target.classList.add('admin-flash')
  setTimeout(() => target.classList.remove('admin-flash'), 1600)
}

defineExpose({ isDirty, canSave, save, cancel, commonTitle })
</script>

<template>
  <div class="product-editor">
    <section class="product-editor__sites">
      <ProductDiffSummary
        v-if="diffItems.length"
        :items="diffItems"
        @select="showDiff"
      />
      <h2 class="product-editor__heading">Название и цены</h2>
      <UFormField
        label="Название"
        required
        :error="titleMissing && showRequired ? 'Укажите название' : undefined"
      >
        <UInput
          v-model="draft.title"
          aria-label="Название"
          class="product-editor__title"
        />
      </UFormField>
      <div class="product-editor__top">
        <label class="product-editor__top-label">
          <input
            v-model="draft.isTop"
            type="checkbox"
            class="admin-check"
          />
          В топе
        </label>
        <UTooltip
          :text="priceFieldHints.isTop"
          :delay-duration="0"
          :ui="{ content: 'h-auto max-w-72 py-2 text-sm', text: 'whitespace-normal overflow-visible' }"
        >
          <UIcon
            name="i-lucide-circle-help"
            class="product-editor__top-hint"
            tabindex="0"
            aria-label="Что это, В топе"
          />
        </UTooltip>
      </div>
      <SiteMatrix
        :rows="rows"
        :sites="matrixSites"
        @site="handleSite"
      />
      <ul
        v-if="priceProblemTexts.length && showRequired"
        class="product-editor__errors"
      >
        <li
          v-for="text in priceProblemTexts"
          :key="text"
          class="product-editor__error"
        >
          {{ text }}
        </li>
      </ul>
    </section>

    <div class="product-editor__panel">
      <section
        v-if="!isNew"
        id="field-photo"
        class="product-editor__block"
      >
        <h3 class="product-editor__block-title">Фото</h3>
        <PhotoInput
          label="Общее"
          size="large"
          :path="draft.photo"
          :is-own="true"
          :show-reset="false"
          :is-uploading="uploadingPhoto === 'common'"
          @replace="file => replacePhoto(null, file)"
        />
        <div class="product-editor__photo-thumbs">
          <PhotoInput
            v-for="{ title, card } in siteCards"
            :key="card.site"
            :label="title"
            :path="card.photo ?? draft.photo"
            :is-own="card.photo !== null"
            :show-reset="card.photo !== null"
            :inherited-path="draft.photo"
            :is-uploading="uploadingPhoto === card.site"
            :data-cell="`photo:${card.site}`"
            @replace="file => replacePhoto(card.site, file)"
            @reset="resetSitePhoto(card.site)"
          />
        </div>
      </section>

      <section class="product-editor__block">
        <h3 class="product-editor__block-title">Раздел и бренд</h3>
        <UFormField
          v-if="isNew"
          label="Скопировать из товара"
        >
          <UInputMenu
            v-model="copyFrom"
            :items="copyItems"
            value-key="value"
            placeholder="Найти товар для копирования"
            aria-label="Скопировать из товара"
          />
        </UFormField>
        <UFormField
          label="Артикул"
          required
          :error="skuError"
        >
          <UInput
            v-model="draft.sku"
            placeholder="Артикул"
            aria-label="Артикул"
          />
          <template
            v-if="skuValue"
            #help
          >
            <StockCell
              :sku="skuValue"
              :stock="stock"
              :hidden="hiddenFromSites"
              row
            />
          </template>
        </UFormField>
        <UFormField
          label="Раздел"
          required
          :hint="draft.section === '' && showRequired ? 'Выберите раздел' : undefined"
        >
          <USelect
            v-model="draft.section"
            :items="sectionItems"
            placeholder="Раздел"
            aria-label="Раздел"
          />
        </UFormField>
        <UFormField
          label="Бренд"
          required
          :hint="draft.brand.trim() === '' && showRequired ? 'Выберите бренд' : undefined"
        >
          <BrandInput
            v-model="draft.brand"
            :brands="brands"
          />
        </UFormField>
      </section>

      <section class="product-editor__block">
        <h3 class="product-editor__block-title">Группы аромата</h3>
        <AromaGroupsInput
          v-model="draft.aromaGroups"
          :groups="knownGroups"
        />
      </section>

      <section
        v-if="options.collections.length"
        class="product-editor__block"
      >
        <h3 class="product-editor__block-title">Подборки</h3>
        <label
          v-for="collection in options.collections"
          :key="collection.slug"
          class="product-editor__collection"
        >
          <input
            v-model="draft.collections"
            type="checkbox"
            class="admin-check"
            :value="collection.slug"
          />
          {{ collection.title }}
        </label>
      </section>

      <section
        v-if="!isNew"
        class="product-editor__block danger"
      >
        <UButton
          label="Удалить товар"
          color="error"
          variant="ghost"
          icon="i-lucide-trash-2"
          @click="removeProduct"
        />
      </section>
    </div>

    <section class="product-editor__description">
      <h2 class="product-editor__heading">Описание</h2>
      <RichEditor
        v-model="draft.descriptionHtml"
        label="Описание"
      />
      <p class="product-editor__description-hint">
        Можно написать {масла} или {стойкость}: сайт подставит своё число из настроек
      </p>
    </section>
  </div>
</template>

<style scoped>
.product-editor {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-areas:
    'sites'
    'panel'
    'descr';
  gap: 24px;
}

@media (min-width: 1100px) {
  .product-editor {
    grid-template-columns: minmax(0, 2fr) minmax(320px, 1fr);
    grid-template-rows: auto 1fr;
    column-gap: 32px;
    row-gap: 24px;
    grid-template-areas:
      'sites panel'
      'descr panel';
  }
}

.product-editor__sites {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
  grid-area: sites;
}

.product-editor__description {
  align-self: start;
  display: flex;
  flex-direction: column;
  gap: 16px;
  grid-area: descr;
  padding-top: 24px;
  border-top: 1px solid var(--ui-border);
}

.product-editor__heading {
  font-size: 16px;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}

.product-editor__panel {
  display: flex;
  flex-direction: column;
  gap: 24px;
  grid-area: panel;
  padding: 20px;
  border-radius: calc(var(--ui-radius) * 3);
  background: var(--ui-bg-muted);
}

.product-editor__block {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.product-editor__block-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--ui-text-muted);
}

.product-editor__errors {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.product-editor__error {
  font-size: 13px;
  color: var(--ui-error);
}

.product-editor__photo-thumbs {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.product-editor__block.danger {
  padding-top: 16px;
  border-top: 1px solid var(--ui-border);
}

.product-editor__title {
  width: 100%;
}

.product-editor__top,
.product-editor__top-label,
.product-editor__collection {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 500;
}

.product-editor__top-hint {
  width: 14px;
  height: 14px;
  color: var(--ui-text-dimmed);
  cursor: help;
}

.product-editor__description-hint {
  margin: 0;
  font-size: 13px;
  color: var(--ui-text-muted);
}
</style>
