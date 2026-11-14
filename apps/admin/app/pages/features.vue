<script setup lang="ts">
import type { AdminProductRow, AdminProductsResponse } from '@limans/contracts/admin-products'
import type { SuperSaleChange, SuperSaleProblem, SuperSaleProduct } from '@limans/contracts/admin-super-sale'
import { discountPercent } from '@limans/domain/old-price'
import { settingProblem, TIMER_MINUTES_MAX, type SettingProblem } from '@limans/domain/site-settings'

type Row = { sku: string; title: string; price: number; salePrice: number | null; active: boolean }
type Block = { timer: number | null; rows: Row[] }
type ServerProblem = { problem: SuperSaleProblem; salePrice: number | null }

const TIMER_KEY = 'sale.timerMinutes'

const tooltipUi = { content: 'h-auto max-w-72 py-2 text-sm', text: 'whitespace-normal overflow-visible' }

const saleProblemTexts: Record<SuperSaleProblem, string> = {
  unknown_product: 'Такого товара нет',
  type: 'Цена акции должна быть целым числом',
  not_positive: 'Цена акции должна быть больше 0',
  not_below_price: 'Цена акции должна быть ниже цены товара',
}

const timerProblemTexts: Partial<Record<SettingProblem, string>> = {
  type: 'нужно целое число',
  not_positive: 'должно быть больше 0',
  too_large: `не больше ${TIMER_MINUTES_MAX}`,
}

const api = useAdminApi()
const saleApi = useAdminSuperSale()
const settingsApi = useAdminSettings()
const tickerApi = useAdminTicker()
const noveltyApi = useAdminNovelty()
const tilesApi = useAdminCatalogTiles()
const store = useSitesStore()
const toast = useToast()
const isNarrow = useIsNarrow()

const { data } = await useAsyncData('admin-super-sale', async () => {
  const [settings, catalog, ticker, novelty, tiles] = await Promise.all([
    settingsApi.load(),
    api<AdminProductsResponse>('/products'),
    tickerApi.load(),
    noveltyApi.load(),
    tilesApi.load(),
  ])
  const withTimer = store.sites.filter(
    site => typeof settings.find(entry => entry.key === TIMER_KEY)?.sites[site.slug] === 'number'
  )
  const lists = await Promise.all(
    withTimer.map(async site => ({ slug: site.slug, products: await saleApi.load(site.slug) }))
  )
  return { lists, settings, catalog, ticker, novelty, tiles }
})

const catalog = computed<AdminProductRow[]>(() => {
  const response = data.value?.catalog
  return response && 'products' in response ? response.products : []
})

const noveltySites = computed(() =>
  (data.value?.novelty ?? []).flatMap(entry => {
    const site = store.sites.find(item => item.slug === entry.site)
    return site ? [{ site, products: entry.products }] : []
  })
)
const noveltyBlocks =
  useTemplateRef<{ isDirty: boolean; save: () => Promise<boolean>; discard: () => void }[]>('noveltyBlocks')

const tileSites = computed(() =>
  (data.value?.tiles ?? []).flatMap(entry => {
    const site = store.sites.find(item => item.slug === entry.site)
    return site ? [{ site, tiles: entry.tiles }] : []
  })
)
const tileBlocks =
  useTemplateRef<{ isDirty: boolean; isUploading: boolean; save: () => Promise<boolean>; discard: () => void }[]>(
    'tileBlocks'
  )

const tickerOn = reactive<Record<string, boolean>>(
  Object.fromEntries((data.value?.ticker ?? []).map(entry => [entry.site, entry.enabled]))
)
const tickerSaving = reactive<Record<string, boolean>>({})

const baseline = reactive<Record<string, { timer: number | null; products: SuperSaleProduct[] }>>({})
const draft = reactive<Record<string, Block>>({})
const serverProblems = reactive<Record<string, Record<string, ServerProblem>>>({})
const isSaving = ref(false)
const searchTerms = reactive<Record<string, string>>({})

function rowOf(product: SuperSaleProduct): Row {
  return { ...product }
}

function resetBlock(slug: string) {
  const { timer, products } = baseline[slug]!
  draft[slug] = { timer, rows: products.map(rowOf) }
  serverProblems[slug] = {}
}

for (const { slug, products } of data.value?.lists ?? []) {
  if (products) {
    const timer = data.value?.settings.find(entry => entry.key === TIMER_KEY)?.sites[slug]
    baseline[slug] = { timer: typeof timer === 'number' ? timer : null, products }
    resetBlock(slug)
  }
}

const blocks = computed(() => store.sites.filter(site => site.slug in baseline))

const plainNote = computed(() => {
  const titles = store.sites
    .filter(site => store.selected.includes(site.slug))
    .filter(site => !(site.slug in baseline))
    .map(site => site.title)
  if (titles.length === 0) {
    return null
  }
  const names = new Intl.ListFormat('ru', { type: 'conjunction' }).format(titles)
  return `У ${names} супер скидки нет, настраивать здесь нечего.`
})

const tickerSites = computed(() => store.sites.filter(site => store.selected.includes(site.slug)))

function savedPrice(slug: string, sku: string): number | undefined {
  return baseline[slug]!.products.find(product => product.sku === sku)?.salePrice
}

function suggestionsOf(slug: string) {
  return catalog.value.flatMap(product => {
    const own = product.sites.find(entry => entry.site === slug)
    return own && !draft[slug]!.rows.some(row => row.sku === product.sku)
      ? [{ label: `${product.sku} - ${product.title}`, value: product.sku }]
      : []
  })
}

function addRow(slug: string, sku: string | null | undefined) {
  const product = catalog.value.find(entry => entry.sku === sku)
  const own = product?.sites.find(entry => entry.site === slug)
  searchTerms[slug] = ''
  if (product && own) {
    draft[slug]!.rows.push({ sku: product.sku, title: product.title, price: own.price, salePrice: null, active: true })
  }
}

function removeRow(slug: string, sku: string) {
  draft[slug]!.rows = draft[slug]!.rows.filter(row => row.sku !== sku)
}

function timerProblem(slug: string): string | null {
  const { timer } = draft[slug]!
  const problem = timer === null ? 'type' : settingProblem(TIMER_KEY, timer)
  return problem ? (timerProblemTexts[problem] ?? 'неверное значение') : null
}

function rowProblem(slug: string, row: Row): string | null {
  if (row.salePrice === null) {
    return 'Укажите цену по акции'
  }
  const saved = savedPrice(slug, row.sku)
  if (saved !== row.salePrice) {
    if (row.salePrice < 1) {
      return saleProblemTexts.not_positive
    }
    if (row.salePrice >= row.price) {
      return saleProblemTexts.not_below_price
    }
  }
  const server = serverProblems[slug]![row.sku]
  return server?.salePrice === row.salePrice ? saleProblemTexts[server.problem] : null
}

function problemLines(slug: string): string[] {
  const timer = timerProblem(slug)
  return [
    ...(timer ? [`Таймер: ${timer}`] : []),
    ...draft[slug]!.rows.flatMap(row => {
      const problem = rowProblem(slug, row)
      return problem ? [`Товар ${row.sku}. ${problem}`] : []
    }),
  ]
}

function inactiveNote(slug: string, row: Row): string | null {
  if (row.active || row.salePrice === null || savedPrice(slug, row.sku) !== row.salePrice) {
    return null
  }
  return 'Цена акции не ниже цены товара, акция по этому товару не действует'
}

function discountLabel(row: Row): string {
  const percent = row.salePrice === null ? null : discountPercent(row.salePrice, row.price)
  return percent === null ? '-' : `−${percent}%`
}

function changesOf(slug: string): SuperSaleChange[] {
  const rows = draft[slug]!.rows
  return [
    ...rows.flatMap(row =>
      row.salePrice !== null && savedPrice(slug, row.sku) !== row.salePrice
        ? [{ sku: row.sku, salePrice: row.salePrice }]
        : []
    ),
    ...baseline[slug]!.products.filter(product => !rows.some(row => row.sku === product.sku)).map(product => ({
      sku: product.sku,
      salePrice: null,
    })),
  ]
}

function isBlockDirty(slug: string): boolean {
  return (
    changesOf(slug).length > 0 ||
    draft[slug]!.timer !== baseline[slug]!.timer ||
    draft[slug]!.rows.some(row => row.salePrice === null)
  )
}

const isDirty = computed(
  () =>
    blocks.value.some(site => isBlockDirty(site.slug)) ||
    (noveltyBlocks.value ?? []).some(block => block.isDirty) ||
    (tileBlocks.value ?? []).some(block => block.isDirty)
)
const canSave = computed(
  () =>
    !isSaving.value &&
    !(tileBlocks.value ?? []).some(block => block.isUploading) &&
    blocks.value.every(site => problemLines(site.slug).length === 0)
)

async function setTicker(slug: string, enabled: boolean) {
  tickerSaving[slug] = true
  const saved = await tickerApi.save(slug, enabled)
  tickerSaving[slug] = false
  if (saved) {
    tickerOn[slug] = enabled
  } else {
    toast.add({ title: 'Не получилось сохранить, попробуйте ещё раз', color: 'error' })
  }
}

function isShown(slug: string) {
  return store.selected.includes(slug)
}

function showSite(slug: string) {
  store.selected = [...store.selected, slug]
}

async function saveBlock(slug: string): Promise<boolean> {
  const list = changesOf(slug)
  if (list.length > 0) {
    const saved = await saleApi.save(slug, list)
    if (!saved) {
      toast.add({ title: 'Не получилось сохранить, попробуйте ещё раз', color: 'error' })
      return false
    }
    if ('problems' in saved) {
      serverProblems[slug] = Object.fromEntries(
        saved.problems.map(({ sku, problem }) => [
          sku,
          { problem, salePrice: draft[slug]!.rows.find(row => row.sku === sku)?.salePrice ?? null },
        ])
      )
      toast.add({
        title: 'Список супер скидки не сохранён, ни одно изменение не записано. Исправьте товары с красной пометкой',
        color: 'error',
      })
      return false
    }
    baseline[slug]!.products = saved.products
    draft[slug]!.rows = saved.products.map(rowOf)
  }
  const { timer } = draft[slug]!
  if (timer !== baseline[slug]!.timer) {
    const result = await settingsApi.save([{ key: TIMER_KEY, site: slug, value: timer }])
    if (typeof result === 'string') {
      toast.add({
        title: result === 'invalid' ? 'Таймер не сохранён, проверьте число минут' : 'Не получилось сохранить таймер',
        color: 'error',
      })
      return false
    }
    baseline[slug]!.timer = timer
  }
  serverProblems[slug] = {}
  return true
}

async function saveAll() {
  isSaving.value = true
  let saved = true
  for (const site of blocks.value) {
    if (isBlockDirty(site.slug) && !(await saveBlock(site.slug))) {
      saved = false
      break
    }
  }
  for (const block of [...(noveltyBlocks.value ?? []), ...(tileBlocks.value ?? [])]) {
    if (saved && block.isDirty && !(await block.save())) {
      saved = false
    }
  }
  isSaving.value = false
  if (saved) {
    toast.add({ title: 'Сохранено', color: 'success' })
  }
}

function discardAll() {
  for (const site of blocks.value) {
    resetBlock(site.slug)
  }
  for (const block of [...(noveltyBlocks.value ?? []), ...(tileBlocks.value ?? [])]) {
    block.discard()
  }
}

useUnsavedGuard(() => isDirty.value, 'Изменения в особенностях сайтов пропадут.')
</script>

<template>
  <AdminPanel title="Настройки особенностей сайтов">
    <div class="features-page">
      <section
        v-for="site in blocks"
        :key="site.slug"
        class="features-page__section"
      >
        <div class="features-page__heading">
          <h2 class="features-page__title">
            Супер скидка
            <UBadge
              :label="site.title"
              color="neutral"
              variant="subtle"
            />
          </h2>
          <p class="features-page__description">
            Товары по сниженной цене, пока у покупателя идёт таймер. Когда таймер закончился, цена снова полная.
          </p>
        </div>

        <div
          v-if="!isShown(site.slug)"
          class="features-page__hidden"
        >
          <span>{{ site.title }} скрыт в выборе сайтов справа сверху, поэтому блок свёрнут.</span>
          <span
            v-if="isBlockDirty(site.slug)"
            class="features-page__unsaved"
          >
            Здесь есть несохранённые изменения.
          </span>
          <UButton
            :label="`Показать ${site.title}`"
            color="neutral"
            variant="outline"
            size="xs"
            @click="showSite(site.slug)"
          />
        </div>

        <template v-else>
          <div class="features-page__row">
            <span class="features-page__label">
              Таймер, минут
              <UTooltip
                text="Сколько минут идёт скидка у покупателя с первого захода на сайт. Потом цена возвращается к полной."
                :delay-duration="0"
                :ui="tooltipUi"
              >
                <UIcon
                  name="i-lucide-circle-help"
                  class="features-page__hint"
                  tabindex="0"
                  aria-label="Что это, таймер"
                />
              </UTooltip>
            </span>
            <MatrixValueInput
              v-model="draft[site.slug]!.timer"
              kind="number"
              label="Таймер, минут"
              :error="timerProblem(site.slug) !== null"
            />
          </div>
          <div class="features-page__add">
            <!-- the menu keeps the typed text in its own input after a pick, a new instance is the only way to empty it -->
            <UInputMenu
              :key="draft[site.slug]!.rows.length"
              :items="suggestionsOf(site.slug)"
              :model-value="undefined"
              :search-term="searchTerms[site.slug] ?? ''"
              value-key="value"
              placeholder="Артикул или название товара"
              icon="i-lucide-search"
              aria-label="Добавить товар в акцию"
              :ui="{ root: 'w-105 max-w-full' }"
              open-on-focus
              @update:search-term="term => (searchTerms[site.slug] = term)"
              @update:model-value="sku => addRow(site.slug, sku)"
            >
              <template #empty>Такого товара нет</template>
            </UInputMenu>
          </div>
          <p
            v-if="draft[site.slug]!.rows.length === 0"
            class="features-page__empty"
          >
            В акции пока нет товаров
          </p>
          <div
            v-else-if="isNarrow"
            class="sale-cards"
          >
            <p class="sale-cards__hint">
              Цена по акции - цена, по которой покупатель берёт товар, пока идёт таймер, она должна быть ниже цены
              сайта. Скидка считается сама, это на сколько процентов цена по акции ниже цены сайта.
            </p>
            <div
              v-for="row in draft[site.slug]!.rows"
              :key="row.sku"
              class="sale-card"
            >
              <div class="sale-card__name">
                <span class="sale-list__sku">{{ row.sku }}</span>
                {{ row.title }}
                <span
                  v-if="inactiveNote(site.slug, row)"
                  class="sale-list__note"
                >
                  {{ inactiveNote(site.slug, row) }}.
                  <NuxtLink
                    :to="`/products/${row.sku}`"
                    class="sale-list__link"
                  >
                    Открыть в "Товарах"
                  </NuxtLink>
                </span>
              </div>
              <div class="sale-card__row">
                <span>Цена сайта {{ row.price }} грн</span>
                <span>Скидка {{ discountLabel(row) }}</span>
              </div>
              <div class="sale-card__row">
                <MatrixValueInput
                  v-model="row.salePrice"
                  kind="number"
                  :label="`Цена по акции, ${row.sku}`"
                  :error="rowProblem(site.slug, row) !== null"
                />
                <UButton
                  label="Убрать из акции"
                  icon="i-lucide-trash-2"
                  color="neutral"
                  variant="ghost"
                  size="xs"
                  :aria-label="`Убрать из акции, ${row.sku}`"
                  @click="removeRow(site.slug, row.sku)"
                />
              </div>
              <p
                v-if="rowProblem(site.slug, row)"
                class="sale-card__error"
              >
                {{ rowProblem(site.slug, row) }}
              </p>
            </div>
          </div>
          <div
            v-else
            class="sale-list"
          >
            <table class="sale-list__table">
              <thead>
                <tr>
                  <th class="sale-list__head">Артикул</th>
                  <th class="sale-list__head">Название</th>
                  <th class="sale-list__head">Цена сайта</th>
                  <th class="sale-list__head">
                    Цена по акции
                    <UTooltip
                      text="Цена, по которой покупатель берёт товар, пока идёт таймер. Она должна быть ниже цены сайта."
                      :delay-duration="0"
                      :ui="tooltipUi"
                    >
                      <UIcon
                        name="i-lucide-circle-help"
                        class="features-page__hint"
                        tabindex="0"
                        aria-label="Что это, цена по акции"
                      />
                    </UTooltip>
                  </th>
                  <th class="sale-list__head">
                    Скидка
                    <UTooltip
                      text="Считается сама. Показывает, на сколько процентов цена по акции ниже цены сайта."
                      :delay-duration="0"
                      :ui="tooltipUi"
                    >
                      <UIcon
                        name="i-lucide-circle-help"
                        class="features-page__hint"
                        tabindex="0"
                        aria-label="Что это, скидка"
                      />
                    </UTooltip>
                  </th>
                  <th class="sale-list__head" />
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in draft[site.slug]!.rows"
                  :key="row.sku"
                >
                  <td class="sale-list__cell sale-list__sku">{{ row.sku }}</td>
                  <td class="sale-list__cell sale-list__name">
                    {{ row.title }}
                    <span
                      v-if="inactiveNote(site.slug, row)"
                      class="sale-list__note"
                    >
                      {{ inactiveNote(site.slug, row) }}.
                      <NuxtLink
                        :to="`/products/${row.sku}`"
                        class="sale-list__link"
                      >
                        Открыть в "Товарах"
                      </NuxtLink>
                    </span>
                  </td>
                  <td class="sale-list__cell sale-list__price">{{ row.price }} грн</td>
                  <td class="sale-list__cell">
                    <div class="sale-list__edit">
                      <MatrixValueInput
                        v-model="row.salePrice"
                        kind="number"
                        :label="`Цена по акции, ${row.sku}`"
                        :error="rowProblem(site.slug, row) !== null"
                      />
                      <UTooltip
                        v-if="rowProblem(site.slug, row)"
                        :text="rowProblem(site.slug, row)!"
                        :delay-duration="0"
                        :ui="tooltipUi"
                      >
                        <span class="sale-list__mark">
                          <UIcon name="i-lucide-triangle-alert" />
                        </span>
                      </UTooltip>
                    </div>
                  </td>
                  <td class="sale-list__cell sale-list__discount">{{ discountLabel(row) }}</td>
                  <td class="sale-list__cell">
                    <UTooltip
                      text="Убрать из акции"
                      :delay-duration="0"
                    >
                      <UButton
                        icon="i-lucide-trash-2"
                        color="neutral"
                        variant="ghost"
                        size="xs"
                        :aria-label="`Убрать из акции, ${row.sku}`"
                        @click="removeRow(site.slug, row.sku)"
                      />
                    </UTooltip>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <ul
          v-if="isShown(site.slug) && problemLines(site.slug).length"
          class="features-page__errors"
        >
          <li
            v-for="line in problemLines(site.slug)"
            :key="line"
            class="features-page__error"
          >
            {{ line }}
          </li>
        </ul>
      </section>
      <NoveltyBlock
        v-for="entry in noveltySites"
        v-show="isShown(entry.site.slug)"
        :key="`novelty-${entry.site.slug}`"
        ref="noveltyBlocks"
        :site="entry.site"
        :products="entry.products"
        :catalog="catalog"
      />
      <CatalogTilesBlock
        v-for="entry in tileSites"
        v-show="isShown(entry.site.slug)"
        :key="`tiles-${entry.site.slug}`"
        ref="tileBlocks"
        :site="entry.site"
        :tiles="entry.tiles"
      />
      <p
        v-if="plainNote"
        class="features-page__section features-page__empty"
      >
        {{ plainNote }}
      </p>
      <section
        v-for="site in tickerSites"
        :key="`ticker-${site.slug}`"
        class="features-page__section"
      >
        <div class="features-page__heading">
          <h2 class="features-page__title">
            Лента "ТОП розділу"
            <UBadge
              :label="site.title"
              color="neutral"
              variant="subtle"
            />
          </h2>
          <p class="features-page__description">
            Лента товаров над карточками на странице раздела. Товары отмечаются в "Товарах", вкладка "В ленте".
            Выключили - ленты на сайте нет, отметки остаются.
          </p>
        </div>
        <USwitch
          :model-value="tickerOn[site.slug]"
          :disabled="tickerSaving[site.slug]"
          :label="tickerOn[site.slug] ? 'Лента включена' : 'Лента выключена'"
          :aria-label="`Лента ТОП розділу, ${site.title}`"
          @update:model-value="enabled => setTicker(site.slug, enabled)"
        />
      </section>
    </div>

    <SaveBar
      v-if="isDirty"
      message="Несохранённые изменения в особенностях сайтов"
      :can-save="canSave"
      @save="saveAll"
      @discard="discardAll"
    />
  </AdminPanel>
</template>

<style scoped>
.features-page {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.features-page__section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 24px 0;
}

.features-page__section:first-child {
  padding-top: 0;
}

.features-page__section + .features-page__section {
  border-top: 1px solid var(--ui-border);
}

.features-page__heading {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.features-page__title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
}

.features-page__description {
  color: var(--ui-text-muted);
  font-size: 13px;
}

.features-page__hidden {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  font-size: 13px;
}

.features-page__unsaved {
  color: var(--ui-warning);
}

.features-page__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
}

.features-page__label {
  min-width: 180px;
  font-size: 14px;
  font-weight: 500;
}

.features-page__hint {
  width: 14px;
  height: 14px;
  margin-left: 4px;
  vertical-align: -2px;
  color: var(--ui-text-dimmed);
  cursor: help;
}

.features-page__empty {
  color: var(--ui-text-muted);
  font-size: 13px;
}

.features-page__errors {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.features-page__error {
  color: var(--ui-error);
  font-size: 13px;
}

.sale-list {
  overflow-x: auto;
}

.sale-list__table {
  border-collapse: collapse;
}

.sale-list__head {
  padding: 6px 10px;
  color: var(--ui-text-muted);
  font-size: 13px;
  font-weight: 500;
  text-align: left;
  white-space: nowrap;
}

.sale-list__cell {
  padding: var(--admin-row-pad) 10px;
  border-top: 1px solid var(--ui-border);
  font-size: 14px;
}

.sale-list__sku {
  font-weight: 600;
}

.sale-list__name {
  min-width: 240px;
}

.sale-list__price,
.sale-list__discount {
  color: var(--ui-text-muted);
  white-space: nowrap;
}

.sale-list__edit {
  display: flex;
  align-items: center;
  gap: 6px;
}

.sale-list__mark {
  display: inline-flex;
  color: var(--ui-error);
}

.sale-list__note {
  display: block;
  margin-top: 2px;
  color: var(--ui-warning);
  font-size: 13px;
}

.sale-list__link {
  text-decoration: underline;
}

.sale-cards {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sale-cards__hint {
  color: var(--ui-text-muted);
  font-size: 13px;
}

.sale-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--ui-border);
  border-radius: calc(var(--ui-radius) * 2);
  font-size: 14px;
}

.sale-card__name {
  overflow-wrap: anywhere;
}

.sale-card__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 12px;
  color: var(--ui-text-muted);
}

.sale-card__error {
  color: var(--ui-error);
  font-size: 13px;
}
</style>
