<script setup lang="ts">
import type { AdminLeadRow } from '@limans/contracts/admin-orders'

defineProps<{ leads: AdminLeadRow[]; total: number; pageSize: number }>()
const page = defineModel<number>('page', { required: true })

const isNarrow = useIsNarrow()
</script>

<template>
  <div class="leads-table">
    <UEmpty
      v-if="leads.length === 0"
      icon="i-lucide-inbox"
      title="Заявок не найдено"
    />
    <ul
      v-else-if="isNarrow"
      class="leads-table-cards"
    >
      <li
        v-for="lead in leads"
        :key="lead.id"
        class="leads-table-card"
        :class="{ failed: lead.status === 'failed' }"
      >
        <span class="leads-table-card__line">
          <span class="muted">{{ lead.site.title }}</span>
          <span class="muted">{{ formatDateTime(lead.createdAt) }}</span>
        </span>
        <span class="leads-table-card__line leads-table-card__person">
          <span class="strong">{{ lead.name ?? '-' }}</span>
          <span>{{ lead.phone ? formatPhone(lead.phone) : '-' }}</span>
        </span>
        <span class="leads-table-card__line">
          <span>{{ leadKindLabels[lead.kind] }}</span>
          <SourceLabel :source="lead.source" />
        </span>
        <span class="leads-table-card__message">{{ lead.message }}</span>
        <ForwardBadge :state="leadForwardState(lead.status)" />
      </li>
    </ul>
    <div
      v-else
      class="leads-table__scroll"
    >
      <table class="leads-table__table">
        <thead>
          <tr>
            <th>Сайт</th>
            <th>Дата</th>
            <th>Тип заявки</th>
            <th>Имя</th>
            <th>Телефон</th>
            <th>Сообщение</th>
            <th>Откуда</th>
            <th>Телеграм</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="lead in leads"
            :key="lead.id"
            :class="{ failed: lead.status === 'failed' }"
          >
            <td class="muted nowrap">{{ lead.site.title }}</td>
            <td class="muted nowrap">{{ formatDateTime(lead.createdAt) }}</td>
            <td class="nowrap">{{ leadKindLabels[lead.kind] }}</td>
            <td class="strong nowrap">{{ lead.name ?? '-' }}</td>
            <td class="nowrap">{{ lead.phone ? formatPhone(lead.phone) : '-' }}</td>
            <td class="leads-table__message">{{ lead.message }}</td>
            <td>
              <SourceLabel :source="lead.source" />
            </td>
            <td>
              <ForwardBadge :state="leadForwardState(lead.status)" />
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
      class="leads-table__pagination"
    />
  </div>
</template>

<style scoped>
@media (max-width: 1439px) {
  .leads-table__scroll {
    overflow-x: auto;
  }
}

.leads-table__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.leads-table__table thead th {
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

.leads-table__table td {
  padding: var(--admin-row-pad) 8px;
  border-bottom: 1px solid var(--ui-border);
  vertical-align: middle;
}

.leads-table__table tr.failed > td,
.leads-table-card.failed {
  background: color-mix(in oklch, var(--ui-error) 8%, transparent);
}

.leads-table__message {
  min-width: 220px;
  overflow-wrap: anywhere;
}

.leads-table__table :deep(.source-label.unknown) {
  white-space: normal;
}

@media (min-width: 1700px) {
  .leads-table__table {
    font-size: 14px;
  }

  .leads-table__table thead th,
  .leads-table__table td {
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

.leads-table-cards {
  display: flex;
  flex-direction: column;
}

.leads-table-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: var(--admin-row-pad) 4px;
  border-top: 1px solid var(--ui-border);
  font-size: 14px;
}

.leads-table-card:first-child {
  border-top: none;
}

.leads-table-card__line {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
}

.leads-table-card__message {
  overflow-wrap: anywhere;
}

.leads-table__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

@media (max-width: 767px) {
  .leads-table-card__person {
    overflow-wrap: anywhere;
  }
}
</style>
