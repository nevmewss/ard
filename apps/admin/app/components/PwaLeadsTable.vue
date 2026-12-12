<script setup lang="ts">
import type { AdminPwaLeadPush, AdminPwaLeadRow } from '@limans/contracts/admin-pwa'
import { PWA_ORDER_STATUS_LABELS } from '@limans/domain/pwa-stats'

defineProps<{ rows: AdminPwaLeadRow[]; total: number; pageSize: number; filtered: boolean }>()
const page = defineModel<number>('page', { required: true })

const isNarrow = useIsNarrow()

const pushLabels: Record<AdminPwaLeadPush, string> = {
  granted: 'Разрешил уведомления',
  denied: 'Отклонил уведомления',
  none: 'Ещё не ответил на вопрос об уведомлениях',
}

const pushIcons: Record<AdminPwaLeadPush, string> = {
  granted: 'i-lucide-check',
  denied: 'i-lucide-x',
  none: 'i-lucide-minus',
}

const deviceLabels: Record<AdminPwaLeadRow['device'], string> = {
  iphone: 'iPhone',
  android: 'Android',
  computer: 'Компьютер',
}

const dateOf = (iso: string | null) => (iso ? formatKyivSeconds(iso) : '-')

// a status not asked from OpenCart yet stays empty, it fills in within 15 minutes
const statusOf = (row: AdminPwaLeadRow) => (row.order?.status ? PWA_ORDER_STATUS_LABELS[row.order.status] : '')
</script>

<template>
  <div class="pwa-leads-table">
    <UEmpty
      v-if="rows.length === 0"
      icon="i-lucide-smartphone"
      :title="filtered ? 'Под эти фильтры никто не подходит' : 'Установок за этот период нет'"
    />
    <ul
      v-else-if="isNarrow"
      class="pwa-leads-table-cards"
    >
      <li
        v-for="row in rows"
        :key="row.id"
        class="pwa-leads-table-card"
      >
        <span class="pwa-leads-table-card__line">
          <span class="muted">{{ row.site.title }}</span>
          <UTooltip
            :text="pushLabels[row.push]"
            :delay-duration="0"
          >
            <UIcon
              :name="pushIcons[row.push]"
              class="pwa-leads-table__push"
              :class="row.push"
              tabindex="0"
              :aria-label="pushLabels[row.push]"
            />
          </UTooltip>
        </span>
        <span class="pwa-leads-table-card__line pwa-leads-table-card__person">
          <span class="strong">{{ row.name ?? '-' }}</span>
          <span>{{ row.phone ? formatPhone(row.phone) : '-' }}</span>
        </span>
        <span
          v-if="row.order"
          class="pwa-leads-table-card__line"
        >
          <span class="strong">№ {{ row.order.number ?? '-' }}</span>
          <span>{{ row.order.total }} грн</span>
          <span class="muted">{{ statusOf(row) }}</span>
          <span
            v-if="row.order.push"
            class="pwa-leads-table__star"
            aria-label="Купил по пушу"
          >
            ★
          </span>
          <span v-if="row.order.gift">{{ row.order.gift }}</span>
        </span>
        <span class="muted">Устройство {{ deviceLabels[row.device] }}</span>
        <span class="muted">Установка {{ dateOf(row.installedAt) }}</span>
        <span class="muted">Регистрация {{ dateOf(row.registeredAt) }}</span>
        <span
          v-if="row.removedAt"
          class="pwa-leads-table__removed"
        >
          Удалил приложение {{ dateOf(row.removedAt) }}
        </span>
        <span class="pwa-leads-table-card__buy">
          Покупка
          <span
            class="pwa-leads-table__buy-text"
            :class="{ yes: row.bought }"
          >
            {{ row.bought ? 'Да' : 'Нет' }}
          </span>
        </span>
        <span
          class="pwa-leads-table__mark"
          :class="row.bought ? 'yes' : 'no'"
          aria-hidden="true"
        />
      </li>
    </ul>
    <div
      v-else
      class="pwa-leads-table__scroll"
    >
      <table class="pwa-leads-table__table">
        <thead>
          <tr>
            <th>№ заказа</th>
            <th>Сумма</th>
            <th>Статус</th>
            <th class="center pwa-leads-table__order-end">Push</th>
            <th>Сайт</th>
            <th>ФИО</th>
            <th>Телефон</th>
            <th>Устройство</th>
            <th>Дата установки</th>
            <th>Дата реги</th>
            <th class="center">
              <UTooltip
                text="Да - пуш вернулся без доставки: приложение удалено с телефона или в настройках отключены уведомления. Видно только у тех, кто разрешил уведомления. Наведите на Да, чтобы увидеть дату"
                :delay-duration="0"
              >
                <span
                  class="pwa-leads-table__hint"
                  tabindex="0"
                >
                  Удаление
                </span>
              </UTooltip>
            </th>
            <th class="center">Пуши</th>
            <th>Подарок</th>
            <th class="center">Покупка</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="row.id"
          >
            <td class="strong nowrap">{{ row.order?.number ?? '' }}</td>
            <td class="nowrap">{{ row.order ? `${row.order.total} грн` : '' }}</td>
            <td class="nowrap">{{ statusOf(row) }}</td>
            <td class="center pwa-leads-table__order-end">
              <span
                v-if="row.order?.push"
                class="pwa-leads-table__star"
                aria-label="Купил по пушу"
              >
                ★
              </span>
            </td>
            <td class="muted nowrap">{{ row.site.title }}</td>
            <td class="strong">{{ row.name ?? '-' }}</td>
            <td class="nowrap">{{ row.phone ? formatPhone(row.phone) : '-' }}</td>
            <td class="nowrap">{{ deviceLabels[row.device] }}</td>
            <td class="nowrap">{{ dateOf(row.installedAt) }}</td>
            <td class="nowrap">{{ dateOf(row.registeredAt) }}</td>
            <td class="center">
              <UTooltip
                v-if="row.removedAt"
                :text="`Видно с ${dateOf(row.removedAt)}`"
                :delay-duration="0"
              >
                <span
                  class="pwa-leads-table__removed"
                  tabindex="0"
                >
                  Да
                </span>
              </UTooltip>
              <span v-else>-</span>
            </td>
            <td class="center">
              <UTooltip
                :text="pushLabels[row.push]"
                :delay-duration="0"
              >
                <UIcon
                  :name="pushIcons[row.push]"
                  class="pwa-leads-table__push"
                  :class="row.push"
                  tabindex="0"
                  :aria-label="pushLabels[row.push]"
                />
              </UTooltip>
            </td>
            <td class="nowrap">{{ row.order?.gift ?? '' }}</td>
            <td class="pwa-leads-table__buy center">
              <span
                class="pwa-leads-table__buy-text"
                :class="{ yes: row.bought }"
              >
                {{ row.bought ? 'Да' : 'Нет' }}
              </span>
              <span
                class="pwa-leads-table__mark"
                :class="row.bought ? 'yes' : 'no'"
                aria-hidden="true"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <UPagination
      v-if="total > pageSize"
      v-model:page="page"
      :total="total"
      :items-per-page="pageSize"
      :sibling-count="isNarrow ? 1 : 2"
      class="pwa-leads-table__pagination"
    />
  </div>
</template>

<style scoped>
@media (max-width: 1439px) {
  .pwa-leads-table__scroll {
    overflow-x: auto;
  }
}

.pwa-leads-table__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.pwa-leads-table__table thead th {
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

.pwa-leads-table__table th.center {
  text-align: center;
}

.pwa-leads-table__table td {
  padding: var(--admin-row-pad) 8px;
  border-bottom: 1px solid var(--ui-border);
  vertical-align: middle;
}

.pwa-leads-table__table td.center {
  text-align: center;
}

.pwa-leads-table__buy {
  position: relative;
}

.pwa-leads-table__mark {
  position: absolute;
  top: 0;
  right: 0;
  width: 12px;
  height: 12px;
}

.pwa-leads-table__mark.yes {
  background: var(--ui-success);
}

.pwa-leads-table__mark.no {
  background: var(--ui-error);
}

.pwa-leads-table__buy-text {
  font-weight: 500;
}

.pwa-leads-table__buy-text.yes {
  color: var(--ui-success);
}

.pwa-leads-table__order-end {
  border-right: 1px solid var(--ui-border);
}

.pwa-leads-table__star {
  color: #facc15;
  font-size: 20px;
  line-height: 1;
}

.pwa-leads-table__push {
  width: 20px;
  height: 20px;
  vertical-align: middle;
}

.pwa-leads-table__push.granted {
  color: var(--ui-success);
}

.pwa-leads-table__push.denied {
  color: var(--ui-error);
}

.pwa-leads-table__removed {
  color: var(--ui-error);
  font-weight: 600;
}

.pwa-leads-table__hint {
  border-bottom: 1px dashed currentColor;
  cursor: help;
}

.pwa-leads-table__push.none {
  color: var(--ui-text-dimmed);
}

@media (min-width: 1700px) {
  .pwa-leads-table__table {
    font-size: 14px;
  }

  .pwa-leads-table__table thead th,
  .pwa-leads-table__table td {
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

.pwa-leads-table-cards {
  display: flex;
  flex-direction: column;
}

.pwa-leads-table-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: var(--admin-row-pad) 4px;
  border-top: 1px solid var(--ui-border);
  font-size: 14px;
}

.pwa-leads-table-card:first-child {
  border-top: none;
}

.pwa-leads-table-card__line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
}

.pwa-leads-table-card__person {
  overflow-wrap: anywhere;
}

.pwa-leads-table-card__buy {
  display: flex;
  gap: 6px;
}

.pwa-leads-table__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
