<script setup lang="ts">
import type { AdminOrderRow } from '@limans/contracts/admin-orders'

const props = defineProps<{ orders: AdminOrderRow[]; total: number; pageSize: number }>()
const page = defineModel<number>('page', { required: true })

const isNarrow = useIsNarrow()
const open = ref(new Set<number>())

watch(
  () => props.orders,
  () => {
    open.value = new Set()
  }
)

function toggle(id: number) {
  const next = new Set(open.value)
  if (!next.delete(id)) {
    next.add(id)
  }
  open.value = next
}
</script>

<template>
  <div class="orders-table">
    <UEmpty
      v-if="orders.length === 0"
      icon="i-lucide-inbox"
      title="Заказов не найдено"
    />
    <ul
      v-else-if="isNarrow"
      class="orders-table-cards"
    >
      <li
        v-for="order in orders"
        :key="order.id"
        class="orders-table-card"
        :class="{ failed: order.status === 'failed' }"
      >
        <button
          type="button"
          class="orders-table-card__main"
          :aria-expanded="open.has(order.id)"
          @click="toggle(order.id)"
        >
          <span class="orders-table-card__line">
            <span class="muted">{{ order.site.title }}</span>
            <span>{{ order.orderNumber ?? '-' }}</span>
            <span class="muted">{{ formatDateTime(order.createdAt) }}</span>
          </span>
          <span class="orders-table-card__line strong">{{ order.surname }} {{ order.name }}</span>
          <span class="orders-table-card__line">{{ formatPhone(order.phone) }}</span>
          <span class="orders-table-card__line muted">{{ order.city }}, {{ order.warehouse }}</span>
          <span class="orders-table-card__line">
            <SourceLabel :source="order.source" />
          </span>
          <span class="orders-table-card__line">
            <span>{{ order.total }} грн</span>
            <UBadge
              v-if="order.premiumSet"
              label="Набор"
              color="neutral"
              variant="subtle"
            />
            <UBadge
              v-if="order.fop"
              label="ФОП"
              color="neutral"
              variant="subtle"
            />
            <ForwardBadge :state="orderForwardState(order.opencart)" />
            <UIcon
              name="i-lucide-chevron-down"
              class="orders-table__chevron"
              :class="{ open: open.has(order.id) }"
            />
          </span>
        </button>
        <OrderDetails
          v-if="open.has(order.id)"
          :order="order"
        />
      </li>
    </ul>
    <div
      v-else
      class="orders-table__scroll"
    >
      <table class="orders-table__table">
        <thead>
          <tr>
            <th>Сайт</th>
            <th>Номер</th>
            <th>Дата</th>
            <th>Покупатель</th>
            <th>Телефон</th>
            <th>Доставка</th>
            <th>Откуда</th>
            <th class="num">Сумма</th>
            <th>Опенкарт</th>
            <th class="chevron-col"><span class="sr-only">Подробности</span></th>
          </tr>
        </thead>
        <tbody>
          <template
            v-for="order in orders"
            :key="order.id"
          >
            <tr
              class="orders-table__row"
              :class="{ open: open.has(order.id), failed: order.status === 'failed' }"
              @click="toggle(order.id)"
            >
              <td class="muted nowrap">{{ order.site.title }}</td>
              <td>{{ order.orderNumber ?? '-' }}</td>
              <td class="muted nowrap">{{ formatDateTime(order.createdAt) }}</td>
              <td class="strong">
                <div class="orders-table__buyer">
                  <span>{{ order.surname }} {{ order.name }}</span>
                  <OrderMarks
                    :premium-set="order.premiumSet"
                    :fop="order.fop"
                  />
                </div>
              </td>
              <td class="nowrap">{{ formatPhone(order.phone) }}</td>
              <td class="orders-table__place muted">{{ order.city }}, {{ order.warehouse }}</td>
              <td>
                <SourceLabel :source="order.source" />
              </td>
              <td class="num">{{ order.total }} грн</td>
              <td>
                <ForwardBadge :state="orderForwardState(order.opencart)" />
              </td>
              <td class="chevron-col">
                <button
                  type="button"
                  class="orders-table__toggle"
                  :aria-expanded="open.has(order.id)"
                  :aria-label="`Состав заказа ${order.orderNumber ?? order.id}`"
                  @click.stop="toggle(order.id)"
                >
                  <UIcon
                    name="i-lucide-chevron-down"
                    class="orders-table__chevron"
                    :class="{ open: open.has(order.id) }"
                  />
                </button>
              </td>
            </tr>
            <tr
              v-if="open.has(order.id)"
              class="orders-table__details"
            >
              <td colspan="10">
                <OrderDetails
                  :order="order"
                  class="orders-table__details-body"
                />
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
    <UPagination
      v-if="total > pageSize"
      v-model:page="page"
      :total="total"
      :items-per-page="pageSize"
      :sibling-count="isNarrow ? 1 : 2"
      class="orders-table__pagination"
    />
  </div>
</template>

<style scoped>
@media (max-width: 1439px) {
  .orders-table__scroll {
    overflow-x: auto;
  }
}

.orders-table__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.orders-table__table thead th {
  position: sticky;
  top: calc(-1 * var(--admin-body-pad));
  z-index: 2;
  padding: 10px 8px;
  background: var(--ui-bg);
  box-shadow: inset 0 -1px 0 var(--ui-border);
  color: var(--ui-text-muted);
  font-size: 12px;
  font-weight: 500;
  text-align: left;
  white-space: nowrap;
}

.orders-table__table td {
  padding: var(--admin-row-pad) 8px;
  border-bottom: 1px solid var(--ui-border);
  vertical-align: middle;
}

.orders-table__table .num {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.orders-table__table .chevron-col {
  width: 40px;
  padding-left: 0;
}

.orders-table__place {
  min-width: 150px;
}

.orders-table__buyer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  min-width: 140px;
  overflow-wrap: anywhere;
}

.orders-table__table :deep(.source-label.unknown) {
  white-space: normal;
}

@media (min-width: 1700px) {
  .orders-table__table {
    font-size: 14px;
  }

  .orders-table__table thead th,
  .orders-table__table td {
    padding-right: 12px;
    padding-left: 12px;
  }
}

.muted {
  color: var(--ui-text-muted);
}

.strong {
  font-weight: 600;
}

.nowrap {
  white-space: nowrap;
}

.orders-table__row {
  cursor: pointer;
}

.orders-table__row:hover > td,
.orders-table__row.open > td {
  background: var(--ui-bg-elevated);
}

.orders-table__row.failed > td {
  background: color-mix(in oklch, var(--ui-error) 8%, transparent);
}

.orders-table__row.open > td {
  border-bottom-color: transparent;
}

.orders-table__details > td {
  padding: 4px 12px 20px;
  background: var(--ui-bg-elevated);
}

/* an auto table sizes its columns by the widest content of a spanning cell, so opening the ad marks moved every column */
.orders-table__details-body {
  contain: inline-size;
}

.orders-table__toggle {
  display: flex;
  padding: 4px;
  border-radius: var(--ui-radius);
  cursor: pointer;
}

.orders-table__toggle:focus-visible {
  outline: 2px solid var(--admin-accent);
}

.orders-table__chevron {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  color: var(--ui-text-muted);
  transition: transform 0.15s;
}

.orders-table__chevron.open {
  transform: rotate(180deg);
}

.orders-table-cards {
  display: flex;
  flex-direction: column;
}

.orders-table-card {
  border-top: 1px solid var(--ui-border);
}

.orders-table-card:first-child {
  border-top: none;
}

.orders-table-card.failed {
  background: color-mix(in oklch, var(--ui-error) 8%, transparent);
}

.orders-table-card__main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  padding: var(--admin-row-pad) 4px;
  font-size: 14px;
  text-align: left;
  cursor: pointer;
}

.orders-table-card__line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
}

.orders-table-card__line:last-child .orders-table__chevron {
  margin-left: auto;
}

.orders-table__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
