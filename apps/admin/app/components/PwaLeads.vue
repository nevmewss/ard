<script setup lang="ts">
import type { AdminPwaLeadsResponse } from '@limans/contracts/admin-pwa'
import {
  PWA_ORDER_STATUS_IDS,
  PWA_ORDER_STATUS_LABELS,
  pwaPercent,
  type PwaOrderStatus,
} from '@limans/domain/pwa-stats'

const api = useAdminApi()
const sites = useSitesStore()

const filters = useUrlFilters({
  from: dateOnly,
  to: dateOnly,
  push: raw => (raw === 'granted' || raw === 'denied' || raw === 'none' ? raw : undefined),
  bought: raw => (raw === 'yes' || raw === 'no' ? raw : undefined),
  device: raw => (raw === 'iphone' || raw === 'android' || raw === 'computer' ? raw : undefined),
  q: raw => raw?.trim().slice(0, 64) || undefined,
  status: raw => (raw && Object.hasOwn(PWA_ORDER_STATUS_IDS, raw) ? raw : undefined),
  pushOrder: raw => (raw === 'yes' || raw === 'no' ? raw : undefined),
  removed: raw => (raw === 'yes' || raw === 'no' ? raw : undefined),
  page: raw => (raw && /^[1-9]\d*$/.test(raw) && raw !== '1' ? raw : undefined),
})

const page = computed(() => Number(filters.values.value.page ?? 1))

const searchInput = useUrlText(
  computed(() => filters.values.value.q),
  value => filters.update({ q: value, page: undefined })
)

const query = computed(() => ({
  sites: sites.selected.length === sites.sites.length ? undefined : sites.selected.join(','),
  from: filters.values.value.from,
  to: filters.values.value.to,
  push: filters.values.value.push,
  bought: filters.values.value.bought,
  device: filters.values.value.device,
  q: filters.values.value.q,
  status: filters.values.value.status,
  pushOrder: filters.values.value.pushOrder,
  removed: filters.values.value.removed,
  page: page.value,
}))

// "Все сайты" unticked and no site ticked: nothing to show, the server would read an empty list as all sites
// before the sites load the list is empty too, that is all sites
const noSites = computed(() => sites.loaded && sites.selected.length === 0)
const { data, status, error } = useAsyncData(
  'admin-pwa-leads',
  () => (noSites.value ? Promise.resolve(null) : api<AdminPwaLeadsResponse>('/pwa/leads', { query: query.value })),
  {
    watch: [query, noSites],
  }
)
const result = computed(() => (data.value && 'rows' in data.value ? data.value : null))

const hasFilters = computed(() =>
  Object.entries(filters.values.value).some(([key, value]) => key !== 'page' && value !== undefined)
)

const pushItems = [
  { label: 'Все уведомления', value: 'all' },
  { label: 'Разрешили', value: 'granted' },
  { label: 'Отклонили', value: 'denied' },
  { label: 'Не ответили', value: 'none' },
]
const boughtItems = [
  { label: 'Вся покупка', value: 'all' },
  { label: 'Купили', value: 'yes' },
  { label: 'Не купили', value: 'no' },
]

const deviceItems = [
  { label: 'Все устройства', value: 'all' },
  { label: 'iPhone', value: 'iphone' },
  { label: 'Android', value: 'android' },
  { label: 'Компьютер', value: 'computer' },
]

const statusItems = [
  { label: 'Все статусы', value: 'all' },
  ...(Object.keys(PWA_ORDER_STATUS_IDS) as PwaOrderStatus[]).map(status => ({
    label: PWA_ORDER_STATUS_LABELS[status],
    value: status,
  })),
]

const pushOrderItems = [
  { label: 'Push: все', value: 'all' },
  { label: 'Купили по пушу', value: 'yes' },
  { label: 'Не по пушу', value: 'no' },
]

const removedItems = [
  { label: 'Удаление: все', value: 'all' },
  { label: 'Удалили', value: 'yes' },
  { label: 'Не удалили', value: 'no' },
]

function pick(key: 'push' | 'bought' | 'device' | 'status' | 'pushOrder' | 'removed', value: string) {
  filters.update({ [key]: value === 'all' ? undefined : value, page: undefined })
}

function reset() {
  filters.update({
    from: undefined,
    to: undefined,
    push: undefined,
    bought: undefined,
    device: undefined,
    q: undefined,
    status: undefined,
    pushOrder: undefined,
    removed: undefined,
    page: undefined,
  })
}

watch(
  () => sites.selected,
  () => filters.update({ page: undefined })
)

const tooltipUi = { content: 'h-auto max-w-72 py-2 text-sm', text: 'whitespace-normal overflow-visible' }

type NumberCard = {
  key: string
  label: string
  value: string
  note?: string
  hint?: string
  average?: string
  bold?: boolean
  heavy?: boolean
  red?: boolean
  star?: boolean
}

// the bar under the numbers (owner 08.12): the orders of the table under the filters, "3 847 грн", "73,5%", "0%"
const money = (value: number) => `${String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} грн`
const barShare = (value: number | null) => (value === null ? '0%' : `${String(value).replace('.', ',')}%`)
const tableBar = computed(() => {
  const table = result.value?.stats.table
  if (!table) {
    return []
  }
  const of = `доля от всех заказов в таблице (${table.orders}) под теми же фильтрами, кроме фильтра статуса`
  return [
    {
      key: 'sum',
      text: `Сумма заказов: ${money(table.sum)}`,
      hint: 'Заказы в строках таблицы под выбранными фильтрами, сумма - та, что сейчас в OpenCart',
    },
    {
      key: 'average',
      text: `Средний чек: ${table.averageCheck === null ? '-' : money(table.averageCheck)}`,
      hint: 'Сумма заказов, делённая на их число',
    },
    { key: 'done', text: `СЗ - ${barShare(table.shares.done)}`, hint: `Сделка завершена: ${of}` },
    { key: 'refunded', text: `ПВ - ${barShare(table.shares.refunded)}`, hint: `Полный возврат: ${of}` },
    { key: 'failed', text: `НЕ - ${barShare(table.shares.failed)}`, hint: `Неудавшийся: ${of}` },
  ]
})

const numbers = computed<NumberCard[]>(() => {
  const stats = result.value?.stats
  if (!stats) {
    return []
  }
  const { counts, shares, orders, removed, consented, days } = stats
  const receiving = consented - removed
  return [
    { key: 'pressed', label: 'Нажали "Установить"', value: String(counts.pressed) },
    {
      key: 'inapp',
      label: 'Нажали во встроенном браузере',
      value: String(counts.inapp),
      hint: 'TikTok, Instagram, Facebook. Человек мог потом нажать ещё раз в обычном браузере, тогда он попадёт и в "Нажали Установить"',
    },
    { key: 'installed', label: 'Установили', value: String(counts.installed) },
    { key: 'opened', label: 'Открыли приложение', value: String(counts.opened) },
    { key: 'registered', label: 'Зарегистрировались', value: String(counts.registered), heavy: true },
    {
      key: 'granted',
      label: 'Разрешили уведомления',
      value: formatShare(shares.granted),
      note: `${counts.granted} из ${counts.registered}`,
      hint: 'Доля от зарегистрировавшихся за период',
      heavy: true,
    },
    {
      key: 'bought',
      label: 'Купили',
      value: String(orders.bought),
      average: orders.averageCheck === null ? undefined : `${orders.averageCheck} грн`,
      hint: 'Заказы из приложения за период, без тестовых. Красным - средний чек этих заказов',
      bold: true,
    },
    {
      key: 'boughtPush',
      label: 'Купили Push',
      value: String(orders.boughtPush),
      hint: 'Заказы из приложения за период, в которых покупатель взял предложение из пуша',
      heavy: true,
      star: true,
    },
    {
      key: 'denied',
      label: 'Отклонили уведомления',
      value: formatShare(shares.denied),
      note: `${counts.denied} из ${counts.registered}`,
      hint: 'Доля от зарегистрировавшихся за период',
    },
    {
      key: 'removed',
      label: 'Удалили приложение',
      value: consented === 0 ? '0%' : formatShare(pwaPercent(removed, consented)),
      note: `${removed} из ${consented}`,
      hint: 'Доля от тех, кто разрешил уведомления за период. Удаление видно по пушу, который вернулся без доставки, и человек, который отключил уведомления в настройках телефона, тоже может сюда попасть',
      bold: true,
    },
    {
      key: 'receiving',
      label: 'Получают Push',
      value: String(receiving),
      average: formatShare(pwaPercent(receiving, counts.registered)),
      hint: 'Разрешили уведомления за период минус те из них, кто удалил приложение, - столько человек получат пуш. Процент - доля от зарегистрировавшихся за период',
      heavy: true,
      red: true,
    },
    {
      key: 'growth',
      label: 'Прирост Push',
      value: formatPerDay(receiving, days),
      hint: 'Сколько в среднем в день прибавляется тех, кто получает пуш: "Получают Push", делённое на дни периода. Без дат - с первого разрешения уведомлений до сегодня',
      heavy: true,
      red: true,
    },
  ]
})
</script>

<template>
  <div class="pwa-leads">
    <div class="pwa-leads__filters">
      <UInput
        :model-value="filters.values.value.from ?? ''"
        type="date"
        aria-label="Дата от"
        class="pwa-leads__date"
        @update:model-value="filters.update({ from: String($event), page: undefined })"
      />
      <UInput
        :model-value="filters.values.value.to ?? ''"
        type="date"
        aria-label="Дата до"
        class="pwa-leads__date"
        @update:model-value="filters.update({ to: String($event), page: undefined })"
      />
      <USelect
        :model-value="filters.values.value.device ?? 'all'"
        :items="deviceItems"
        aria-label="Устройство"
        class="pwa-leads__select"
        @update:model-value="pick('device', $event)"
      />
      <USelect
        :model-value="filters.values.value.push ?? 'all'"
        :items="pushItems"
        aria-label="Уведомления"
        class="pwa-leads__select"
        @update:model-value="pick('push', $event)"
      />
      <USelect
        :model-value="filters.values.value.bought ?? 'all'"
        :items="boughtItems"
        aria-label="Покупка"
        class="pwa-leads__select"
        @update:model-value="pick('bought', $event)"
      />
      <UInput
        v-model="searchInput"
        icon="i-lucide-search"
        placeholder="№ заказа, телефон или имя"
        aria-label="Поиск лида по номеру заказа, телефону или имени"
        class="pwa-leads__search"
      />
      <USelect
        :model-value="filters.values.value.status ?? 'all'"
        :items="statusItems"
        aria-label="Статус заказа в OpenCart"
        class="pwa-leads__select"
        @update:model-value="pick('status', $event)"
      />
      <USelect
        :model-value="filters.values.value.pushOrder ?? 'all'"
        :items="pushOrderItems"
        aria-label="Купили по пушу"
        class="pwa-leads__select"
        @update:model-value="pick('pushOrder', $event)"
      />
      <USelect
        :model-value="filters.values.value.removed ?? 'all'"
        :items="removedItems"
        aria-label="Удалили приложение"
        class="pwa-leads__select"
        @update:model-value="pick('removed', $event)"
      />
      <SiteFilter />
      <UButton
        v-if="hasFilters"
        label="Сбросить фильтры"
        icon="i-lucide-x"
        color="neutral"
        variant="ghost"
        @click="reset"
      />
    </div>

    <p
      v-if="noSites"
      class="pwa-leads__note"
    >
      Сайты не выбраны. Отметьте "Все сайты" или нужные сайты в фильтре выше.
    </p>
    <p
      v-else-if="!result && status === 'pending'"
      class="pwa-leads__note"
    >
      Загрузка...
    </p>
    <p
      v-else-if="!result && error"
      class="pwa-leads__note"
    >
      Не удалось загрузить. Обновите страницу.
    </p>
    <template v-else-if="result">
      <p class="pwa-leads__note">
        Числа за выбранные даты, сайты и устройство, каждое по дню своего события: нажатие, установка, открытие,
        регистрация. Удалили приложение - из тех, кто разрешил уведомления в эти дни. Человек, который нажал в
        понедельник, а установил в среду, попадает в нажатия понедельника и в установки среды. Установили - столько же,
        сколько строк в таблице. Купили - заказы из приложения по дню заказа, один человек с двумя заказами даёт два. С
        фильтром "Купили" или "Купили по пушу" таблица показывает тех, кто купил в эти даты, когда бы ни установил.
        Фильтры "Уведомления", "Покупка", поиск, статус, Push и "Удаление" двигают только таблицу, фильтры "Устройство"
        и сайты двигают и числа.
      </p>
      <dl class="pwa-leads__numbers">
        <div
          v-for="number in numbers"
          :key="number.key"
          class="pwa-leads-number"
          :class="{ bold: number.bold, heavy: number.heavy, red: number.red }"
        >
          <span
            v-if="number.star"
            class="pwa-leads-number__star"
            aria-hidden="true"
          >
            ★
          </span>
          <dt class="pwa-leads-number__label">
            {{ number.label }}
            <UTooltip
              v-if="number.hint"
              :text="number.hint"
              :delay-duration="0"
              :ui="tooltipUi"
            >
              <UIcon
                name="i-lucide-circle-help"
                class="pwa-leads-number__hint"
                tabindex="0"
                :aria-label="`Что это, ${number.label}`"
              />
            </UTooltip>
          </dt>
          <dd
            class="pwa-leads-number__value"
            :data-key="number.key"
          >
            {{ number.value }}
            <span
              v-if="number.average"
              class="pwa-leads-number__average"
            >
              {{ number.average }}
            </span>
            <span
              v-if="number.note"
              class="pwa-leads-number__note"
            >
              {{ number.note }}
            </span>
          </dd>
        </div>
      </dl>
      <div class="pwa-leads-bar">
        <UTooltip
          v-for="cell in tableBar"
          :key="cell.key"
          :text="cell.hint"
          :delay-duration="0"
          :ui="tooltipUi"
        >
          <span
            class="pwa-leads-bar__cell"
            :data-key="cell.key"
            tabindex="0"
          >
            {{ cell.text }}
          </span>
        </UTooltip>
      </div>
      <PwaLeadsTable
        :page="page"
        :rows="result.rows"
        :total="result.total"
        :page-size="result.pageSize"
        :filtered="
          filters.values.value.push !== undefined ||
          filters.values.value.bought !== undefined ||
          filters.values.value.device !== undefined ||
          filters.values.value.q !== undefined ||
          filters.values.value.status !== undefined ||
          filters.values.value.pushOrder !== undefined ||
          filters.values.value.removed !== undefined
        "
        @update:page="filters.update({ page: String($event) })"
      />
    </template>
  </div>
</template>

<style scoped>
.pwa-leads__filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.pwa-leads__date {
  width: 180px;
}

.pwa-leads__select {
  width: 190px;
}

.pwa-leads__search {
  width: 240px;
}

.pwa-leads__note {
  max-width: 760px;
  margin-bottom: 12px;
  color: var(--ui-text-muted);
  font-size: 13px;
}

.pwa-leads__numbers {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 12px;
  margin-bottom: 20px;
}

.pwa-leads-number {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 4px;
  padding: 12px;
  border: 1px solid var(--ui-border);
  border-radius: 8px;
}

.pwa-leads-number.bold {
  border: 3px solid var(--ui-text-highlighted);
}

.pwa-leads-number.heavy {
  border: 6px solid var(--ui-text-highlighted);
}

.pwa-leads-number.red .pwa-leads-number__value {
  color: var(--ui-error);
}

.pwa-leads-number__star {
  position: absolute;
  top: 6px;
  right: 10px;
  color: #facc15;
  font-size: 22px;
  line-height: 1;
}

.pwa-leads-number__average {
  margin-left: 8px;
  color: var(--ui-error);
}

.pwa-leads-number__label {
  color: var(--ui-text-muted);
  font-size: 12px;
}

.pwa-leads-number__hint {
  width: 13px;
  height: 13px;
  margin-left: 2px;
  vertical-align: -2px;
  color: var(--ui-text-dimmed);
  cursor: help;
}

.pwa-leads-number__value {
  font-size: 22px;
  font-weight: 600;
}

.pwa-leads-number__note {
  margin-left: 4px;
  color: var(--ui-text-muted);
  font-size: 13px;
  font-weight: 400;
}

.pwa-leads-bar {
  display: flex;
  flex-wrap: wrap;
  margin-bottom: 20px;
  border: 3px solid var(--ui-text-highlighted);
  border-radius: 8px;
}

.pwa-leads-bar__cell {
  flex: 1 1 auto;
  padding: 10px 16px;
  border-right: 2px solid var(--ui-text-highlighted);
  font-size: 16px;
  font-weight: 800;
  white-space: nowrap;
  text-align: center;
  cursor: help;
}

.pwa-leads-bar__cell:last-child {
  border-right: 0;
}

@media (max-width: 767px) {
  .pwa-leads__select,
  .pwa-leads__search {
    flex: 1 1 100%;
    width: 100%;
  }

  .pwa-leads__date {
    width: calc(50% - 0.375rem);
  }

  .pwa-leads__numbers {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
