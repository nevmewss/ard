<script setup lang="ts">
import type { AdminPwaLeadsResponse } from '@limans/contracts/admin-pwa'

const api = useAdminApi()
const sites = useSitesStore()

const filters = useUrlFilters({
  from: dateOnly,
  to: dateOnly,
  push: raw => (raw === 'granted' || raw === 'denied' || raw === 'none' ? raw : undefined),
  bought: raw => (raw === 'yes' || raw === 'no' ? raw : undefined),
  device: raw => (raw === 'iphone' || raw === 'android' || raw === 'computer' ? raw : undefined),
  page: raw => (raw && /^[1-9]\d*$/.test(raw) && raw !== '1' ? raw : undefined),
})

const page = computed(() => Number(filters.values.value.page ?? 1))

const query = computed(() => ({
  sites: sites.selected.length === sites.sites.length ? undefined : sites.selected.join(','),
  from: filters.values.value.from,
  to: filters.values.value.to,
  push: filters.values.value.push,
  bought: filters.values.value.bought,
  device: filters.values.value.device,
  page: page.value,
}))

const { data } = useAsyncData(
  'admin-pwa-leads',
  () => api<AdminPwaLeadsResponse>('/pwa/leads', { query: query.value }),
  {
    watch: [query],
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

function pick(key: 'push' | 'bought' | 'device', value: string) {
  filters.update({ [key]: value === 'all' ? undefined : value, page: undefined })
}

function reset() {
  filters.update({
    from: undefined,
    to: undefined,
    push: undefined,
    bought: undefined,
    device: undefined,
    page: undefined,
  })
}

watch(
  () => sites.selected,
  () => filters.update({ page: undefined })
)

const tooltipUi = { content: 'h-auto max-w-72 py-2 text-sm', text: 'whitespace-normal overflow-visible' }

type NumberCard = { key: string; label: string; value: string; note?: string; hint?: string }

const numbers = computed<NumberCard[]>(() => {
  const stats = result.value?.stats
  if (!stats) {
    return []
  }
  const { counts, shares } = stats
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
    { key: 'registered', label: 'Зарегистрировались', value: String(counts.registered) },
    {
      key: 'granted',
      label: 'Разрешили уведомления',
      value: formatShare(shares.granted),
      note: `${counts.granted} из ${counts.registered}`,
      hint: 'Доля от зарегистрировавшихся за период',
    },
    {
      key: 'denied',
      label: 'Отклонили уведомления',
      value: formatShare(shares.denied),
      note: `${counts.denied} из ${counts.registered}`,
      hint: 'Доля от зарегистрировавшихся за период',
    },
    {
      key: 'unanswered',
      label: 'Не ответили на вопрос об уведомлениях',
      value: formatShare(shares.unanswered),
      note: `${counts.unanswered} из ${counts.registered}`,
      hint: 'Доля от зарегистрировавшихся за период',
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
      <UButton
        v-if="hasFilters"
        label="Сбросить фильтры"
        icon="i-lucide-x"
        color="neutral"
        variant="ghost"
        @click="reset"
      />
    </div>

    <template v-if="result">
      <p class="pwa-leads__note">
        Числа за выбранные даты, сайты и устройство, каждое по дню своего события: нажатие, установка, открытие,
        регистрация. Человек, который нажал в понедельник, а установил в среду, попадает в нажатия понедельника и в
        установки среды. Установили - столько же, сколько строк в таблице. Фильтры "Уведомления" и "Покупка" двигают
        только таблицу, фильтр "Устройство" двигает и числа.
      </p>
      <dl class="pwa-leads__numbers">
        <div
          v-for="number in numbers"
          :key="number.key"
          class="pwa-leads-number"
        >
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
              v-if="number.note"
              class="pwa-leads-number__note"
            >
              {{ number.note }}
            </span>
          </dd>
        </div>
      </dl>
      <PwaLeadsTable
        :page="page"
        :rows="result.rows"
        :total="result.total"
        :page-size="result.pageSize"
        :filtered="
          filters.values.value.push !== undefined ||
          filters.values.value.bought !== undefined ||
          filters.values.value.device !== undefined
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
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 4px;
  padding: 12px;
  border: 1px solid var(--ui-border);
  border-radius: 8px;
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

@media (max-width: 767px) {
  .pwa-leads__select {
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
