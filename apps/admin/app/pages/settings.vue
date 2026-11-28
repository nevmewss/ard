<script setup lang="ts">
import type { AdminSettingChange, AdminSettingEntry } from '@limans/contracts/admin-settings'
import {
  ADDRESSES_MAX,
  DISCOUNT_MAX,
  FEE_MAX,
  HOURS_MAX,
  LABEL_MAX,
  MENU_FROM_KEYS,
  PERCENT_MAX,
  PIXEL_KEYS,
  SETTINGS,
  settingDefinition,
  settingProblem,
  type PixelKey,
  type SettingGroup,
  type SettingKind,
  type SettingKey,
  type SettingProblem,
  type SettingValue,
} from '@limans/domain/site-settings'
import type { ConfirmChange } from '~/components/ConfirmModal.vue'
import type { PixelRow } from '~/components/PixelsBlock.vue'
import type { MatrixMark, MatrixRow, MatrixSite, MatrixValue } from '~/components/SiteMatrix.vue'

type Draft = Record<string, { common: SettingValue | null; sites: Record<string, SettingValue | undefined> }>

const problemTexts: Record<SettingProblem, string> = {
  type: 'нужно целое число',
  not_positive: 'должно быть больше 0',
  too_large: 'слишком большое число',
  min_above_max: '"от" не может быть больше "до"',
  empty: 'не может быть пустым',
  too_long: 'слишком длинное',
  format: 'в тексте есть перенос строки или невидимый символ, наберите текст заново вручную',
  too_many: `не больше ${ADDRESSES_MAX} адресов`,
  duplicate: 'названия адресов не должны повторяться',
  checksum: 'ошибка в цифрах, проверьте их',
}

const phoneFormatText = 'номер с + и кодом страны, например +38 063 581 84 20'

const formatTexts: Partial<Record<SettingKind, string>> = {
  phone: phoneFormatText,
  optionalPhone: phoneFormatText,
  iban: 'IBAN - это UA и 27 цифр, например UA21 3223 1300 0002 6007 2335 6600 1',
  taxId: 'должно быть 8 цифр (ЄДРПОУ) или 10 цифр (ІПН)',
  cardNumber: 'номер карты - 16 цифр',
  metaPixels: 'номер Meta - 15 или 16 цифр',
  tiktokPixels: 'номер TikTok - 20 знаков, латинские буквы и цифры',
  gtmContainers: 'номер контейнера - GTM- и от 4 до 10 латинских букв и цифр',
}

const checksumTexts: Partial<Record<SettingKind, string>> = {
  iban: 'в IBAN ошибка, проверьте цифры',
  cardNumber: 'в номере карты ошибка, проверьте цифры',
}

const requisiteKinds: SettingKind[] = ['iban', 'taxId', 'cardNumber']

const normalizers: Partial<Record<SettingKind, (text: string) => string>> = {
  iban: text => text.replace(/\s/g, '').toUpperCase(),
  taxId: text => text.replace(/\s/g, ''),
  cardNumber: text => text.replace(/\s/g, ''),
}

const tooLargeLimits = { percent: PERCENT_MAX, hours: HOURS_MAX, fee: FEE_MAX, discount: DISCOUNT_MAX }

function problemText(key: SettingKey, problem: SettingProblem): string {
  const kind = SETTINGS.find(setting => setting.key === key)?.kind
  if (problem === 'too_long' && kind === 'label') {
    return `не больше ${LABEL_MAX} символов`
  }
  if (problem === 'too_large' && kind && kind in tooLargeLimits) {
    return `не больше ${tooLargeLimits[kind as keyof typeof tooLargeLimits]}`
  }
  if (!kind) {
    return problemTexts[problem]
  }
  if (problem === 'type' && requisiteKinds.includes(kind)) {
    return 'заполните поле'
  }
  if (problem === 'duplicate' && (kind === 'metaPixels' || kind === 'tiktokPixels' || kind === 'gtmContainers')) {
    return 'номер повторяется в списке'
  }
  if (problem === 'checksum') {
    return checksumTexts[kind] ?? problemTexts.checksum
  }
  return (problem === 'format' && formatTexts[kind]) || problemTexts[problem]
}

const groups: { key: SettingGroup; title: string; description: string }[] = [
  {
    key: 'cart',
    title: 'Корзина и оформление',
    description:
      'Цена набора у каждого сайта своя, название и текст набора, сборы за флакон, спрей и упаковку и скидка при оплате на ФОП одни на все сайты. Сбор за штуку умножается на число флаконов в заказе, упаковка берётся один раз на заказ, скидка считается от всей суммы заказа, включая сборы, и видна покупателю у галочки ФОП. Реквизиты ФОП видны покупателю в оформлении, когда он выбирает оплату на ФОП. Счёт и карта проверяются на опечатки',
  },
  {
    key: 'home',
    title: 'Главная',
    description: 'Счётчики "сейчас на сайте" и "сейчас оформляют", они видны под шапкой на всех страницах сайта',
  },
  {
    key: 'card',
    title: 'Карточка товара',
    description: 'Остатки, просмотры и заказы, которые видны в карточке товара',
  },
  {
    key: 'labels',
    title: 'Надписи на фото товару',
    description:
      'Четыре надписи на фото карточки товара. Каждую можно переписать как угодно, показать только в нужных разделах или убрать, пустое поле значит, что надписи нет. Метка {число} в "Об\'єм", "Стійкість" и "Масла" заменяется числом товара. Общее значение действует на всех сайтах, у сайта может быть своё',
  },
  {
    key: 'description',
    title: 'Описание товаров',
    description:
      'Эти числа видны в бейджах карточки товара и подставляются в описания вместо меток {масла} и {стойкость}',
  },
  {
    key: 'contacts',
    title: 'Контакты и подвал',
    description: 'Телефоны, часы работы и адреса в подвале и шапке сайта',
  },
]

const matrixKinds: Record<SettingKind, MatrixRow['kind']> = {
  range: 'range',
  phone: 'text',
  optionalPhone: 'text',
  text: 'text',
  addresses: 'addresses',
  money: 'number',
  percent: 'number',
  hours: 'number',
  minutes: 'number',
  fee: 'number',
  discount: 'number',
  setTitle: 'text',
  setText: 'text',
  iban: 'text',
  taxId: 'text',
  cardNumber: 'text',
  metaPixels: 'text',
  tiktokPixels: 'text',
  gtmContainers: 'text',
  label: 'text',
  sections: 'sections',
  composition: 'text',
}

const suffixes: Partial<Record<SettingKind, string>> = {
  money: ' грн',
  percent: ' %',
  hours: ' ч',
  fee: ' грн',
  discount: ' %',
}

const settingsApi = useAdminSettings()
const sitesStore = useSitesStore()
const { siteTitle } = useSites()
const session = useSessionStore()
const isBuyer = session.account?.isBuyer === true
const toast = useToast()
const confirm = useConfirm()

const { data: loaded, refresh } = await useAsyncData('admin-settings', () => settingsApi.load())
const baseline = ref<AdminSettingEntry[]>(loaded.value ?? [])
const draft = reactive<Draft>({})
const isSaving = ref(false)

function sameValue(a: unknown, b: unknown): boolean {
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    return a === b
  }
  const keys = Object.keys(a)
  return (
    Array.isArray(a) === Array.isArray(b) &&
    keys.length === Object.keys(b).length &&
    keys.every(key => sameValue((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
  )
}

function groupByFour(text: string): string {
  return text.replace(/\s/g, '').replace(/(.{4})(?=.)/g, '$1 ')
}

function resetDraft() {
  for (const entry of baseline.value) {
    draft[entry.key] = { common: entry.common, sites: { ...entry.sites } }
  }
}
resetDraft()

const matrixSites = computed<MatrixSite[]>(() =>
  sitesStore.sites
    .filter(site => sitesStore.selected.includes(site.slug))
    .map(site => ({ slug: site.slug, title: site.title }))
)

const problems = computed(() =>
  SETTINGS.flatMap(({ key, label, group, scope: place }) => {
    const cells = [
      ...(place === 'site' ? [] : [{ scope: 'common', value: draft[key]?.common }]),
      ...(place === 'common'
        ? []
        : sitesStore.sites.map(site => ({ scope: site.slug, value: draft[key]?.sites[site.slug] }))),
    ]
    return cells.flatMap(({ scope, value }) => {
      const problem = value === undefined ? null : settingProblem(key, value)
      return problem ? [{ key, label, group, scope, problem }] : []
    })
  })
)

const menuSites = computed(() =>
  matrixSites.value.filter(site => menuKeys.some(key => draft[key]?.sites[site.slug] !== undefined))
)

const pixelSites = computed<MatrixSite[]>(() => sitesStore.sites.map(site => ({ slug: site.slug, title: site.title })))

const pixelRows = computed<PixelRow[]>(() =>
  PIXEL_KEYS.filter(key => draft[key]).map(key => {
    const setting = settingDefinition(key)
    return {
      key,
      label: setting.label,
      hint: setting.hint,
      sites: draft[key]!.sites as Record<string, string[] | undefined>,
    }
  })
)

function onPixels(key: PixelKey, site: string, ids: string[]) {
  draft[key]!.sites[site] = ids
}

function problemLine(item: { key: SettingKey; label: string; scope: string; problem: SettingProblem }): string {
  const text = problemText(item.key, item.problem)
  return item.problem === 'checksum'
    ? `${siteTitle(item.scope)} - ${text}`
    : `${siteTitle(item.scope)} - ${item.label}: ${text}`
}

function marks(key: SettingKey): Record<string, MatrixMark> {
  return Object.fromEntries(
    problems.value
      .filter(item => item.key === key)
      .map(item => [item.scope, { level: 'error' as const, text: problemText(item.key, item.problem) }])
  )
}

const setTextKeys: SettingKey[] = ['cart.setTitle', 'cart.setText']

const menuKeys: SettingKey[] = Object.values(MENU_FROM_KEYS)

function rowsOf(group: SettingGroup, isMenu = false): MatrixRow[] {
  return SETTINGS.filter(
    setting =>
      setting.group === group &&
      !setTextKeys.includes(setting.key) &&
      menuKeys.includes(setting.key) === isMenu &&
      draft[setting.key]
  ).map(setting => ({
    key: setting.key,
    label: setting.label,
    hint: setting.hint,
    kind: matrixKinds[setting.kind],
    suffix: suffixes[setting.kind],
    normalize: normalizers[setting.kind],
    wide: setting.key.startsWith('cart.fop') || setting.kind === 'composition',
    isSiteOnly: setting.scope === 'site',
    isCommonOnly: setting.scope === 'common',
    display: setting.kind === 'cardNumber' ? groupByFour : undefined,
    common: draft[setting.key]!.common as MatrixValue,
    sites: draft[setting.key]!.sites as Record<string, MatrixValue | undefined>,
    marks: marks(setting.key),
  }))
}

function changes(): AdminSettingChange[] {
  return baseline.value.flatMap(entry => {
    const current = draft[entry.key]!
    const result: AdminSettingChange[] = []
    const { scope } = settingDefinition(entry.key)
    if (scope !== 'site' && !sameValue(current.common, entry.common)) {
      result.push({ key: entry.key, site: null, value: current.common })
    }
    for (const site of scope === 'common' ? [] : sitesStore.sites) {
      const own = current.sites[site.slug]
      if (own === undefined && entry.sites[site.slug] !== undefined && scope === 'both') {
        result.push({ key: entry.key, site: site.slug, value: null })
      } else if (own !== undefined && !sameValue(own, entry.sites[site.slug])) {
        result.push({ key: entry.key, site: site.slug, value: own })
      }
    }
    return result
  })
}

const isDirty = computed(() => changes().length > 0)
useUnsavedGuard(() => isDirty.value, 'Правки в настройках пропадут.')

function onCommon(key: string, value: MatrixValue) {
  draft[key]!.common = value as SettingValue
}

function onSite(key: string, site: string, value: MatrixValue | undefined) {
  draft[key]!.sites[site] = value as SettingValue | undefined
}

const spreadOpen = ref(false)
const setTextOpen = ref(false)
const spreadTargets = computed(() =>
  sitesStore.sites.flatMap(site => {
    const before = draft['cart.setPrice']?.sites[site.slug] as number | undefined
    return sitesStore.selected.includes(site.slug) && typeof before === 'number'
      ? [{ slug: site.slug, title: site.title, before }]
      : []
  })
)

function applySpread(prices: Record<string, number>) {
  const cell = draft['cart.setPrice']!
  for (const [slug, price] of Object.entries(prices)) {
    cell.sites[slug] = price
  }
  spreadOpen.value = false
}

function applySetText(value: { title: string; text: string }) {
  draft['cart.setTitle']!.common = value.title
  draft['cart.setText']!.common = value.text
  setTextOpen.value = false
}

const accountTitles: Partial<Record<SettingKey, string>> = { 'cart.fopIban': 'IBAN', 'cart.fopCard': 'Номер карты' }

function requisiteText(value: SettingValue): string {
  return value === '' ? 'пусто' : groupByFour(String(value))
}

function accountChanges(list: AdminSettingChange[]): ConfirmChange[] {
  return list
    .filter(change => change.key in accountTitles)
    .map(change => {
      const entry = baseline.value.find(item => item.key === change.key)!
      const current = draft[change.key]!
      const before = change.site === null ? entry.common : (entry.sites[change.site] ?? entry.common)
      const after = change.value ?? current.common
      const where = change.site === null ? 'Общее' : siteTitle(change.site)
      return {
        title: `${accountTitles[change.key as SettingKey]}, ${where}`,
        before: requisiteText(before as SettingValue),
        after: requisiteText(after as SettingValue),
      }
    })
}

async function saveAll() {
  const list = changes()
  const accounts = accountChanges(list)
  if (
    accounts.length > 0 &&
    !(await confirm({
      title: 'Сменить реквизиты для оплаты?',
      description: 'Покупатели начнут платить на новые реквизиты сразу после сохранения.',
      changes: accounts,
      confirmLabel: 'Сменить реквизиты',
      danger: true,
    }))
  ) {
    return
  }
  isSaving.value = true
  const result = await settingsApi.save(list)
  isSaving.value = false
  if (typeof result === 'string') {
    toast.add({
      title: result === 'invalid' ? 'Исправьте поля с красной пометкой' : 'Не получилось сохранить, попробуйте ещё раз',
      color: 'error',
    })
    return
  }
  baseline.value = result.settings
  resetDraft()
  toast.add({ title: 'Сохранено', color: 'success' })
}

async function discardAll() {
  await refresh()
  baseline.value = loaded.value ?? []
  resetDraft()
}
</script>

<template>
  <AdminPanel title="Настройки">
    <div class="settings-page">
      <template v-if="!isBuyer">
        <section
          v-for="group in groups"
          :key="group.key"
          class="settings-page__section"
        >
          <div class="settings-page__head">
            <div class="settings-page__heading">
              <h2 class="settings-page__title">{{ group.title }}</h2>
              <p class="settings-page__description">{{ group.description }}</p>
            </div>
            <div
              v-if="group.key === 'cart'"
              class="settings-page__actions"
            >
              <UButton
                label="Раскидать цену набора по сайтам"
                icon="i-lucide-dices"
                color="neutral"
                variant="outline"
                size="sm"
                @click="spreadOpen = true"
              />
              <UButton
                label="Изменить название и текст набора"
                icon="i-lucide-square-pen"
                color="neutral"
                variant="outline"
                size="sm"
                @click="setTextOpen = true"
              />
            </div>
          </div>
          <div
            v-if="group.key === 'cart'"
            class="settings-page__set"
          >
            <p>Название набора - {{ draft['cart.setTitle']?.common }}</p>
            <p>Текст у галочки - {{ draft['cart.setText']?.common }}</p>
          </div>
          <SiteMatrix
            :rows="rowsOf(group.key)"
            :sites="matrixSites"
            @common="onCommon"
            @site="onSite"
          />
          <template v-if="group.key === 'labels' && menuSites.length">
            <div class="settings-page__heading">
              <h3 class="settings-page__subtitle">Нижнє меню</h3>
              <p class="settings-page__description">
                Строка "Від ... грн" на плитках нижнего меню у каждого сайта своя. Пустое поле значит, что строки на
                плитке нет. Плитки limans правятся на странице "Особенности", в блоке "Плитки каталога"
              </p>
            </div>
            <SiteMatrix
              :rows="rowsOf(group.key, true)"
              :sites="menuSites"
              @common="onCommon"
              @site="onSite"
            />
          </template>
          <ul
            v-if="problems.some(item => item.group === group.key)"
            class="settings-page__errors"
          >
            <li
              v-for="item in problems.filter(entry => entry.group === group.key)"
              :key="`${item.key}:${item.scope}`"
              class="settings-page__error"
            >
              {{ problemLine(item) }}
            </li>
          </ul>
        </section>
      </template>
      <section
        v-if="(session.account?.isOwner || isBuyer) && pixelRows.length"
        class="settings-page__section"
      >
        <div class="settings-page__heading">
          <h2 class="settings-page__title">Пиксели</h2>
          <p class="settings-page__description">
            Номера рекламных пикселей Meta и TikTok и контейнеров Google Tag Manager у каждого сайта, каждый номер в
            своём поле. Новые номера доходят до сайта не позже чем через минуту
          </p>
        </div>
        <PixelsBlock
          :rows="pixelRows"
          :sites="pixelSites"
          :describe="problemText"
          @change="onPixels"
        />
      </section>
    </div>

    <PriceSpreadModal
      v-if="!isBuyer"
      :open="spreadOpen"
      :targets="spreadTargets"
      @close="spreadOpen = false"
      @apply="applySpread"
    />

    <SetTextModal
      v-if="!isBuyer"
      :open="setTextOpen"
      :title="draft['cart.setTitle']?.common as string"
      :text="draft['cart.setText']?.common as string"
      @close="setTextOpen = false"
      @apply="applySetText"
    />

    <SaveBar
      v-if="isDirty"
      message="Несохранённые изменения в настройках"
      :can-save="problems.length === 0 && !isSaving"
      @save="saveAll"
      @discard="discardAll"
    />
  </AdminPanel>
</template>

<style scoped>
.settings-page {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.settings-page__section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 24px 0;
}

.settings-page__section:first-child {
  padding-top: 0;
}

.settings-page__section + .settings-page__section {
  border-top: 1px solid var(--ui-border);
}

.settings-page__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.settings-page__set {
  display: flex;
  flex-direction: column;
  gap: 2px;
  color: var(--ui-text-muted);
  font-size: 13px;
}

.settings-page__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.settings-page__heading {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.settings-page__title {
  font-size: 16px;
  font-weight: 600;
}

.settings-page__subtitle {
  font-size: 14px;
  font-weight: 600;
}

.settings-page__description {
  color: var(--ui-text-muted);
  font-size: 13px;
}

.settings-page__errors {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.settings-page__error {
  font-size: 13px;
  color: var(--ui-error);
}
</style>
