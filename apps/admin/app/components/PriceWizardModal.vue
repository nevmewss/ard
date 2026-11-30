<script setup lang="ts">
import type { AdminProductRow } from '@limans/contracts/admin-products'
import type { AdminSite } from '@limans/contracts/admin-journal'
import type { ListEdit } from '@limans/domain/admin-list-edit'
import { wizardPlan, type ShiftAction, type WizardNote, type WizardRow } from '@limans/domain/admin-price-wizard'

export type WizardApply = { edits: ListEdit[]; note: WizardNote; count: number; siteCount: number }

type FixedGroup = 'all100' | 'all10' | 'all5' | 'women' | 'men' | 'unisex'
// every other category (gels, 35 ml, sets, a new one from the Sections page) is a group of its own
type ProductGroup = 'selected' | FixedGroup | `section:${string}`

const props = defineProps<{
  products: AdminProductRow[]
  selectedSkus: string[]
  sites: AdminSite[]
  sectionMedians: Record<string, Record<string, number>>
  sectionTitles: Record<string, string>
  blocked: boolean
  isSaving: boolean
  serverProblems: string[]
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ apply: [payload: WizardApply]; change: [] }>()

const isNarrow = useIsNarrow()

const groupSections: Record<FixedGroup, string[]> = {
  all100: ['women', 'men', 'unisex'],
  all10: ['mini10'],
  all5: ['mini'],
  women: ['women'],
  men: ['men'],
  unisex: ['unisex'],
}

const groupLabels: Record<FixedGroup, string> = {
  all100: 'Все 100 мл',
  women: 'Жіночі 100 мл',
  men: 'Чоловічі 100 мл',
  unisex: 'Унісекс 100 мл',
  all10: 'Все 10 мл',
  all5: 'Все 5 мл',
}

const actionItems: { label: string; value: ShiftAction }[] = [
  { label: 'Дешевле на, грн', value: 'minus' },
  { label: 'Дороже на, грн', value: 'plus' },
  { label: 'Дешевле на, %', value: 'minusPercent' },
  { label: 'Дороже на, %', value: 'plusPercent' },
]

const checkedSites = ref<string[]>([])
const group = ref<ProductGroup>('all100')
const action = ref<ShiftAction>('minus')
const amountText = ref('')
const scrollTop = ref(0)

watch(open, isOpen => {
  if (!isOpen) {
    return
  }
  checkedSites.value = []
  group.value = props.selectedSkus.length ? 'selected' : 'all100'
  action.value = 'minus'
  amountText.value = ''
  scrollTop.value = 0
})

watch([checkedSites, group, action, amountText], () => emit('change'))

watch(amountText, value => {
  const digits = value.replace(/\D/g, '')
  if (digits !== value) {
    amountText.value = digits
  }
})

const amount = computed(() => Number(amountText.value || 0))

const siteTitles = computed(() => new Map(props.sites.map(item => [item.slug, item.title])))
const allSites = computed({
  get: () =>
    checkedSites.value.length === props.sites.length ? true : checkedSites.value.length ? 'indeterminate' : false,
  set: value => {
    checkedSites.value = value === true ? props.sites.map(item => item.slug) : []
  },
})

function toggleSite(slug: string, checked: boolean | 'indeterminate') {
  checkedSites.value = props.sites
    .map(item => item.slug)
    .filter(item => (item === slug ? checked === true : checkedSites.value.includes(item)))
}

const fixedSections = new Set(Object.values(groupSections).flat())
const otherSections = computed(() =>
  Object.keys(props.sectionTitles).filter(
    slug => !fixedSections.has(slug) && props.products.some(product => product.section === slug)
  )
)

function groupLabel(value: Exclude<ProductGroup, 'selected'>) {
  if (value.startsWith('section:')) {
    const slug = value.slice('section:'.length)
    return props.sectionTitles[slug] ?? slug
  }
  return groupLabels[value as FixedGroup]
}

function groupSlugs(value: Exclude<ProductGroup, 'selected'>) {
  return value.startsWith('section:') ? [value.slice('section:'.length)] : groupSections[value as FixedGroup]
}

const groupItems = computed(() => [
  ...(props.selectedSkus.length
    ? [{ label: `Выбранные в списке (${props.selectedSkus.length})`, value: 'selected' }]
    : []),
  ...Object.entries(groupLabels).map(([value, label]) => ({ label, value })),
  ...otherSections.value.map(slug => ({ label: groupLabel(`section:${slug}`), value: `section:${slug}` })),
])

const isPercent = computed(() => action.value === 'minusPercent' || action.value === 'plusPercent')

const titles = computed(() => new Map(props.products.map(product => [product.sku, product.title])))
const sectionOf = computed(() => new Map(props.products.map(product => [product.sku, product.section])))

type SiteRow = WizardRow & { site: string }

function warningText(row: SiteRow) {
  const section = sectionOf.value.get(row.sku)!
  return priceWarningText(props.sectionTitles[section] ?? section, row.after, props.sectionMedians[row.site]![section]!)
}

const targetProducts = computed(() => {
  if (group.value === 'selected') {
    const skus = new Set(props.selectedSkus)
    return props.products.filter(product => skus.has(product.sku))
  }
  const sections = groupSlugs(group.value)
  return props.products.filter(product => sections.includes(product.section))
})

const plan = computed(() => {
  const plans = checkedSites.value.map(site => {
    const one = wizardPlan(
      targetProducts.value,
      { site, action: action.value, amount: amount.value },
      props.sectionMedians[site] ?? {}
    )
    return { rows: one.rows.map((row): SiteRow => ({ ...row, site })), edits: one.edits }
  })
  const rows = plans.flatMap(item => item.rows)
  return {
    rows: [...rows.filter(row => row.problem), ...rows.filter(row => !row.problem)],
    edits: plans.flatMap(item => item.edits),
  }
})
const rows = computed(() => plan.value.rows)
const changedRows = computed(() => rows.value.filter(row => row.changed))

const previewRowHeight = computed(() => (isNarrow.value ? 52 : 32))
const previewMaxHeight = 320
const overscan = 8
const firstRow = computed(() => Math.max(0, Math.floor(scrollTop.value / previewRowHeight.value) - overscan))
const visibleRows = computed(() =>
  rows.value.slice(firstRow.value, firstRow.value + Math.ceil(previewMaxHeight / previewRowHeight.value) + overscan * 2)
)
const previewHeight = computed(
  () => `${Math.min(previewMaxHeight, Math.max(1, rows.value.length) * previewRowHeight.value)}px`
)

function onPreviewScroll(event: Event) {
  scrollTop.value = (event.target as HTMLElement).scrollTop
}

const brokenCount = computed(() => changedRows.value.filter(row => row.problem).length)
const warningCount = computed(() => changedRows.value.filter(row => row.warning && !row.problem).length)

function ofProducts(count: number) {
  return plural(count, 'товара', 'товаров', 'товаров')
}

const brokenAlert = computed(() => `У ${ofProducts(brokenCount.value)} цена выйдет 0 или меньше.`)

const hint = computed(() => {
  const first = changedRows.value[0]
  if (!checkedSites.value.length) {
    return 'Отметьте сайты'
  }
  if (!first || amount.value <= 0) {
    return 'Выберите действие и введите число'
  }
  const example = `Например, ${siteTitles.value.get(first.site)}, арт. ${first.sku}: цена ${first.before} → ${first.after}`
  return isPercent.value ? `${example}. Цены округляются до целой гривны.` : example
})

const summary = computed(() => {
  const count = (value: number) => plural(value, 'цена', 'цены', 'цен')
  const onSites = `на ${plural(checkedSites.value.length, 'сайте', 'сайтах', 'сайтах')}`
  if (!checkedSites.value.length) {
    return 'Сайты не выбраны'
  }
  if (amount.value <= 0) {
    return `В выборке ${count(rows.value.length)} ${onSites}`
  }
  const parts = [`Изменится ${count(changedRows.value.length)} ${onSites}`]
  if (warningCount.value) {
    parts.push(`из них ${warningCount.value} с необычной ценой`)
  }
  return parts.join(', ')
})

const canApply = computed(
  () => !props.blocked && !props.isSaving && amount.value > 0 && plan.value.edits.length > 0 && brokenCount.value === 0
)

function apply() {
  emit('apply', {
    edits: plan.value.edits,
    count: changedRows.value.length,
    siteCount: new Set(changedRows.value.map(row => row.site)).size,
    note: {
      action: action.value,
      amount: amount.value,
      group: group.value === 'selected' ? 'выбранные' : groupLabel(group.value).toLowerCase(),
      undo: false,
    },
  })
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Мастер цен"
    :fullscreen="isNarrow"
    :ui="{ content: 'sm:max-w-3xl' }"
  >
    <template #body>
      <div class="price-wizard">
        <div class="price-wizard__fields">
          <UFormField
            label="Сайты"
            class="price-wizard__sites-field"
          >
            <!-- UFormField hands one id to every checkbox inside, so a click on any label would toggle "Все сайты" -->
            <div class="price-wizard__sites">
              <UCheckbox
                id="price-wizard-all"
                v-model="allSites"
                label="Все сайты"
                class="price-wizard__all"
              />
              <UCheckbox
                v-for="item in props.sites"
                :id="`price-wizard-${item.slug}`"
                :key="item.slug"
                :model-value="checkedSites.includes(item.slug)"
                :label="item.title"
                @update:model-value="toggleSite(item.slug, $event)"
              />
            </div>
          </UFormField>
          <UFormField label="Товары">
            <USelect
              v-model="group"
              :items="groupItems"
              aria-label="Какие товары"
              :ui="{ base: 'w-full' }"
            />
          </UFormField>
          <UFormField label="Что сделать с ценой">
            <div class="price-wizard__action">
              <USelect
                v-model="action"
                :items="actionItems"
                aria-label="Действие"
                :ui="{ base: 'w-full' }"
              />
              <UInput
                v-model="amountText"
                inputmode="numeric"
                placeholder="0"
                aria-label="Число"
                :ui="{ root: 'w-full' }"
              />
            </div>
          </UFormField>
        </div>
        <p class="price-wizard__hint">{{ hint }}</p>
        <p
          v-if="props.blocked"
          class="price-wizard__alert"
        >
          В таблице есть несохранённые правки. Сначала сохраните или отмените их.
        </p>
        <p
          v-else-if="brokenCount"
          class="price-wizard__alert"
        >
          {{ brokenAlert }}
        </p>
        <ul
          v-if="serverProblems.length"
          class="price-wizard__alert"
        >
          <li>Цены не приняты. Исправьте их и попробуйте ещё раз</li>
          <li
            v-for="line in serverProblems"
            :key="line"
          >
            {{ line }}
          </li>
        </ul>
        <p class="price-wizard__summary">{{ summary }}</p>
        <div
          class="price-wizard__preview"
          :style="{ '--preview-row-height': `${previewRowHeight}px` }"
        >
          <div class="price-wizard__row head">
            <span>Артикул</span>
            <span>Сайт</span>
            <span>Название</span>
            <span class="price-wizard__num">Цена</span>
          </div>
          <div
            class="price-wizard__scroll"
            :style="{ height: previewHeight }"
            @scroll="onPreviewScroll"
          >
            <div
              class="price-wizard__rows"
              :style="{
                height: `${rows.length * previewRowHeight}px`,
                paddingTop: `${firstRow * previewRowHeight}px`,
              }"
            >
              <div
                v-for="row in visibleRows"
                :key="`${row.site}-${row.sku}`"
                class="price-wizard__row"
                :class="{ broken: row.problem, unchanged: !row.changed }"
              >
                <span class="price-wizard__sku">{{ row.sku }}</span>
                <span class="price-wizard__site">{{ siteTitles.get(row.site) }}</span>
                <span class="price-wizard__name">
                  <span
                    v-if="row.problem"
                    class="price-wizard__reason"
                  >
                    цена будет 0 или меньше
                  </span>
                  {{ titles.get(row.sku) }}
                </span>
                <span
                  v-if="isNarrow && row.warning && !row.problem"
                  class="price-wizard__note"
                >
                  необычная цена
                </span>
                <span class="price-wizard__num">
                  <UIcon
                    v-if="row.problem"
                    name="i-lucide-circle-x"
                    class="price-wizard__problem"
                  />
                  <UTooltip
                    v-else-if="row.warning"
                    :text="warningText(row)"
                    :delay-duration="0"
                    :ui="{ content: 'h-auto max-w-72 py-2 text-sm', text: 'whitespace-normal overflow-visible' }"
                  >
                    <UIcon
                      name="i-lucide-triangle-alert"
                      class="price-wizard__warning"
                    />
                  </UTooltip>
                  <template v-if="row.after !== row.before">
                    {{ row.before }} →
                    <b>{{ row.after }}</b>
                  </template>
                  <template v-else>{{ row.before }}</template>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>
    <template #footer>
      <UButton
        label="Применить"
        :disabled="!canApply"
        :loading="isSaving"
        @click="apply"
      />
      <UButton
        label="Отмена"
        color="neutral"
        variant="soft"
        @click="open = false"
      />
    </template>
  </UModal>
</template>

<style scoped>
.price-wizard {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.price-wizard__fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 16px;
}

.price-wizard__sites-field {
  grid-column: 1 / -1;
}

.price-wizard__sites {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px 12px;
  padding: 10px 12px;
  border: 1px solid var(--ui-border);
  border-radius: calc(var(--ui-radius) * 2);
}

.price-wizard__all {
  grid-column: 1 / -1;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--ui-border);
}

.price-wizard__site {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.price-wizard__action {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 110px;
  gap: 8px;
}

.price-wizard__hint {
  font-size: 14px;
  color: var(--ui-text-muted);
}

.price-wizard__alert {
  font-size: 14px;
  color: var(--ui-error);
}

.price-wizard__summary {
  font-size: 14px;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}

.price-wizard__preview {
  overflow: hidden;
  border: 1px solid var(--ui-border);
  border-radius: calc(var(--ui-radius) * 2);
  font-size: 13px;
}

.price-wizard__scroll {
  overflow-y: auto;
}

.price-wizard__rows {
  box-sizing: border-box;
}

.price-wizard__row {
  display: grid;
  grid-template-columns: 70px 120px minmax(0, 1fr) 110px;
  align-items: center;
  gap: 10px;
  height: var(--preview-row-height);
  padding: 0 10px;
  border-bottom: 1px solid var(--ui-border);
}

.price-wizard__row.head {
  background: var(--ui-bg-muted);
  font-weight: 600;
}

.price-wizard__row.broken {
  background: color-mix(in oklab, var(--ui-error) 8%, transparent);
  color: var(--ui-error);
}

.price-wizard__row.unchanged {
  color: var(--ui-text-dimmed);
}

.price-wizard__sku {
  color: var(--ui-text-dimmed);
  white-space: nowrap;
}

.price-wizard__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.price-wizard__num {
  text-align: right;
  white-space: nowrap;
}

.price-wizard__reason {
  margin-right: 6px;
  font-weight: 600;
}

.price-wizard__problem {
  width: 14px;
  height: 14px;
  margin-right: 4px;
  vertical-align: -2px;
  color: var(--ui-error);
}

.price-wizard__warning {
  width: 14px;
  height: 14px;
  margin-right: 4px;
  vertical-align: -2px;
  color: var(--ui-color-warning-600);
}

.price-wizard__note {
  color: var(--ui-color-warning-600);
  white-space: nowrap;
}

@media (max-width: 767px) {
  .price-wizard__fields {
    grid-template-columns: minmax(0, 1fr);
  }

  .price-wizard__sites {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .price-wizard__row.head {
    display: none;
  }

  .price-wizard__row {
    grid-template-columns: auto auto minmax(0, 1fr) auto;
    grid-template-areas:
      'name name name name'
      'sku site note num';
    gap: 2px 8px;
  }

  .price-wizard__name {
    grid-area: name;
  }

  .price-wizard__sku {
    grid-area: sku;
  }

  .price-wizard__site {
    grid-area: site;
  }

  .price-wizard__note {
    grid-area: note;
  }

  .price-wizard__num {
    grid-area: num;
  }
}
</style>
