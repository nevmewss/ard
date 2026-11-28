<script setup lang="ts">
import type { AdminAccountsListResponse } from '@limans/contracts/admin-accounts'
import type { JournalResponse } from '@limans/contracts/admin-journal'

const api = useAdminApi()
const sites = useSitesStore()

const { data: accountsData } = await useAsyncData('admin-journal-people', () =>
  api<AdminAccountsListResponse>('/accounts')
)
const logins = computed(() =>
  accountsData.value && 'accounts' in accountsData.value
    ? accountsData.value.accounts.map(account => account.login)
    : []
)

function dateOnly(raw: string | undefined) {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return undefined
  }
  const date = new Date(`${raw}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === raw ? raw : undefined
}

const filters = useUrlFilters({
  sku: raw => raw?.trim() || undefined,
  person: raw => (raw && (!logins.value.length || logins.value.includes(raw)) ? raw : undefined),
  from: dateOnly,
  to: dateOnly,
  noSite: raw => (raw === '0' ? raw : undefined),
  page: raw => (raw && /^[1-9]\d*$/.test(raw) && raw !== '1' ? raw : undefined),
})

const sku = computed(() => filters.values.value.sku ?? '')
const skuInput = useUrlText(
  computed(() => filters.values.value.sku),
  value => filters.update({ sku: value, page: undefined })
)
const person = computed(() => filters.values.value.person ?? null)
const dateFrom = computed(() => filters.values.value.from ?? '')
const dateTo = computed(() => filters.values.value.to ?? '')
const includeNoSite = computed(() => filters.values.value.noSite === undefined)
const page = computed(() => Number(filters.values.value.page ?? 1))

const query = computed(() => ({
  page: page.value,
  sku: sku.value || undefined,
  sites: sites.selected.length === sites.sites.length ? undefined : sites.selected.join(','),
  noSite: includeNoSite.value ? undefined : '0',
  from: dateFrom.value || undefined,
  to: dateTo.value || undefined,
  tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
  person: person.value ?? undefined,
}))

watch(
  () => sites.selected,
  () => filters.update({ page: undefined })
)

const { data } = await useAsyncData('admin-journal', () => api<JournalResponse>('/journal', { query: query.value }), {
  watch: [query],
})
const journal = computed(() =>
  data.value && 'entries' in data.value ? data.value : { entries: [], total: 0, pageSize: 50 }
)

const hasFilters = computed(() =>
  Object.entries(filters.values.value).some(([key, value]) => key !== 'page' && value !== undefined)
)

function resetFilters() {
  skuInput.value = ''
  filters.update({
    sku: undefined,
    person: undefined,
    from: undefined,
    to: undefined,
    noSite: undefined,
    page: undefined,
  })
}

const personItems = computed(() => [
  { label: 'Все', value: null },
  ...(accountsData.value && 'accounts' in accountsData.value ? accountsData.value.accounts : []).map(account => ({
    label: account.name,
    value: account.login,
  })),
])
</script>

<template>
  <AdminPanel title="Журнал">
    <div class="journal-page">
      <div class="journal-page-filters">
        <UInput
          v-model="skuInput"
          icon="i-lucide-search"
          placeholder="Артикул"
          aria-label="Поиск по артикулу"
          class="journal-page-filters__sku"
        />
        <USelectMenu
          :model-value="person"
          :items="personItems"
          value-key="value"
          placeholder="Человек"
          aria-label="Фильтр по человеку"
          class="journal-page-filters__person"
          @update:model-value="filters.update({ person: $event ?? undefined, page: undefined })"
        />
        <UInput
          :model-value="dateFrom"
          type="date"
          aria-label="Дата от"
          class="journal-page-filters__date"
          @update:model-value="filters.update({ from: String($event), page: undefined })"
        />
        <UInput
          :model-value="dateTo"
          type="date"
          aria-label="Дата до"
          class="journal-page-filters__date"
          @update:model-value="filters.update({ to: String($event), page: undefined })"
        />
        <UCheckbox
          :model-value="includeNoSite"
          label="Показывать записи без сайта"
          class="journal-page-filters__no-site"
          @update:model-value="filters.update({ noSite: $event === false ? '0' : undefined, page: undefined })"
        />
        <UButton
          v-if="hasFilters"
          label="Сбросить фильтры"
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          @click="resetFilters"
        />
      </div>
      <JournalTable
        :page="page"
        :entries="journal.entries"
        :total="journal.total"
        :page-size="journal.pageSize"
        :sku="sku"
        @update:page="filters.update({ page: String($event) })"
      />
    </div>
  </AdminPanel>
</template>

<style scoped>
.journal-page-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.journal-page-filters__sku {
  width: 160px;
}

.journal-page-filters__person {
  width: 220px;
}

.journal-page-filters__date {
  width: 180px;
}

@media (max-width: 767px) {
  .journal-page-filters__sku {
    width: 100%;
  }

  .journal-page-filters :deep(.journal-page-filters__person) {
    flex: 1 1 100%;
    width: 100%;
  }

  .journal-page-filters__date {
    width: calc(50% - 0.375rem);
  }

  .journal-page-filters__no-site {
    flex-basis: 100%;
  }
}
</style>
