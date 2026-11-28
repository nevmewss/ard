<script setup lang="ts">
import type { AdminLeadsResponse } from '@limans/contracts/admin-orders'

const api = useAdminApi()
const { filters, search, page, query, exportQuery, noSites, hasFilters, resetFilters } = useOrdersFilters(
  Object.keys(leadKindLabels)
)

const { data } = await useAsyncData(
  'admin-leads',
  async (): Promise<AdminLeadsResponse | undefined> =>
    noSites.value ? undefined : api<AdminLeadsResponse>('/leads', { query: query.value }),
  {
    watch: [query],
  }
)
const result = computed(() =>
  !noSites.value && data.value && 'leads' in data.value ? data.value : { leads: [], total: 0, pageSize: 50 }
)
</script>

<template>
  <AdminPanel title="Заявки">
    <OrdersFilterBar
      v-model:search="search"
      :from="filters.values.value.from ?? ''"
      :to="filters.values.value.to ?? ''"
      :status="filters.values.value.status ?? ''"
      :kind="filters.values.value.kind ?? ''"
      with-kind
      placeholder="Телефон, от 4 цифр"
      :total="result.total"
      :has-filters="hasFilters"
      export-path="/leads/export"
      :export-query="exportQuery"
      @update="filters.update($event)"
      @reset="resetFilters"
    />
    <LeadsTable
      :page="page"
      :leads="result.leads"
      :total="result.total"
      :page-size="result.pageSize"
      @update:page="filters.update({ page: String($event) })"
    />
  </AdminPanel>
</template>
