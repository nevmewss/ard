<script setup lang="ts">
import type { AdminOrdersResponse } from '@limans/contracts/admin-orders'

const api = useAdminApi()
const { filters, search, page, query, exportQuery, noSites, hasFilters, resetFilters } = useOrdersFilters()

const { data } = await useAsyncData(
  'admin-orders',
  async (): Promise<AdminOrdersResponse | undefined> =>
    noSites.value ? undefined : api<AdminOrdersResponse>('/orders', { query: query.value }),
  {
    watch: [query],
  }
)
const result = computed(() =>
  !noSites.value && data.value && 'orders' in data.value ? data.value : { orders: [], total: 0, pageSize: 50 }
)
</script>

<template>
  <AdminPanel title="Заказы">
    <OrdersFilterBar
      v-model:search="search"
      :from="filters.values.value.from ?? ''"
      :to="filters.values.value.to ?? ''"
      :status="filters.values.value.status ?? ''"
      placeholder="Номер заказа или телефон, от 4 цифр"
      :total="result.total"
      :has-filters="hasFilters"
      export-path="/orders/export"
      :export-query="exportQuery"
      @update="filters.update($event)"
      @reset="resetFilters"
    />
    <OrdersTable
      :page="page"
      :orders="result.orders"
      :total="result.total"
      :page-size="result.pageSize"
      @update:page="filters.update({ page: String($event) })"
    />
  </AdminPanel>
</template>
