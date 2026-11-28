<script setup lang="ts">
import type { AdminOrderRow } from '@limans/contracts/admin-orders'

const props = defineProps<{ order: AdminOrderRow }>()

const marksOpen = ref(false)

const lines = computed(() => props.order.lines.map(line => ({ ...line, ...splitLineTitle(line.title) })))
const goods = computed(() => props.order.lines.reduce((sum, line) => sum + line.price * line.quantity, 0))
const fees = computed(() => props.order.bottle + props.order.spray + props.order.packing)
const marks = computed(() => Object.entries(props.order.attribution).filter(([, value]) => value))

const kindTags = { prize: 'Приз', certificate: 'Сертификат', premium_set: 'Набор' } as const
</script>

<template>
  <div class="order-details">
    <section class="order-details__part">
      <h3 class="order-details__title">Состав</h3>
      <table class="order-details-lines">
        <thead>
          <tr>
            <th>Артикул</th>
            <th>Товар</th>
            <th class="num">Кол.</th>
            <th class="num">Цена</th>
            <th class="num">Сумма</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(line, index) in lines"
            :key="index"
          >
            <td class="order-details-lines__sku">
              <span
                v-if="line.kind !== 'product'"
                class="order-details__tag"
              >
                {{ kindTags[line.kind] }}
              </span>
              <template v-else>{{ line.sku }}</template>
            </td>
            <td>
              {{ line.name }}
              <span
                v-if="line.similar"
                class="order-details-lines__similar"
              >
                схожий на {{ line.similar }}
              </span>
            </td>
            <td class="num">{{ line.quantity }}</td>
            <td class="num">
              <span
                v-if="line.sale"
                class="order-details-lines__sale"
              >
                акция
              </span>
              {{ line.price }}
            </td>
            <td class="num">{{ line.price * line.quantity }}</td>
          </tr>
        </tbody>
      </table>
      <table class="order-details-sum">
        <tbody>
          <tr>
            <td class="label">Товары</td>
            <td class="num">{{ goods }} грн</td>
          </tr>
          <tr>
            <td class="label">Сборы: флакон, спрей, упаковка</td>
            <td class="num">{{ fees }} грн</td>
          </tr>
          <tr v-if="order.fopDiscount > 0">
            <td class="label">Скидка за оплату на ФОП</td>
            <td class="num">-{{ order.fopDiscount }} грн</td>
          </tr>
          <tr class="total">
            <td>Итого</td>
            <td class="num">{{ order.total }} грн</td>
          </tr>
        </tbody>
      </table>
    </section>
    <section class="order-details__part">
      <h3 class="order-details__title">Доставка и оплата</h3>
      <dl class="order-details-pairs">
        <dt>Получатель</dt>
        <dd>{{ order.surname }} {{ order.name }}</dd>
        <dt>Телефон</dt>
        <dd>{{ formatPhone(order.phone) }}</dd>
        <dt>Область</dt>
        <dd>{{ order.area || '-' }}</dd>
        <dt>Город</dt>
        <dd>{{ order.city }}</dd>
        <dt>Отделение</dt>
        <dd>{{ order.warehouse }}</dd>
        <dt>Оплата</dt>
        <dd>{{ order.fop ? 'На ФОП' : 'При получении' }}</dd>
        <template v-if="order.comment">
          <dt>Комментарий</dt>
          <dd>{{ order.comment }}</dd>
        </template>
        <dt>Откуда</dt>
        <dd>
          <SourceLabel :source="order.source" />
          <button
            v-if="marks.length"
            type="button"
            class="order-details__marks-toggle"
            :aria-expanded="marksOpen"
            @click="marksOpen = !marksOpen"
          >
            · метки
          </button>
        </dd>
      </dl>
      <dl
        v-if="marksOpen"
        class="order-details-marks"
      >
        <template
          v-for="[key, value] in marks"
          :key="key"
        >
          <dt>{{ key }}</dt>
          <dd>{{ value }}</dd>
        </template>
      </dl>
    </section>
  </div>
</template>

<style scoped>
.order-details {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
  gap: 40px;
  padding: 16px 20px 18px;
  border: 1px solid var(--ui-border);
  border-radius: calc(var(--ui-radius) * 3);
  background: var(--ui-bg);
  font-size: 14px;
  text-align: left;
  cursor: default;
}

@media (max-width: 1023px) {
  .order-details {
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
  }
}

.order-details__title {
  margin-bottom: 10px;
  color: var(--ui-text-muted);
  font-size: 13px;
  font-weight: 600;
}

.order-details-lines,
.order-details-sum {
  width: 100%;
  border-collapse: collapse;
}

.order-details-lines th {
  padding: 0 8px 8px 0;
  color: var(--ui-text-muted);
  font-size: 12px;
  font-weight: 500;
  text-align: left;
}

.order-details-lines td {
  padding: 8px 8px 8px 0;
  border-top: 1px solid var(--ui-border);
  vertical-align: top;
}

.num {
  padding-right: 0;
  padding-left: 16px;
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.order-details-lines th.num,
.order-details-lines td.num {
  padding-right: 0;
  padding-left: 16px;
  text-align: right;
}

.order-details-lines__sku {
  width: 72px;
  color: var(--ui-text-muted);
  font-variant-numeric: tabular-nums;
}

.order-details-lines__similar {
  display: block;
  margin-top: 2px;
  color: var(--ui-text-muted);
  font-size: 13px;
}

.order-details-lines__sale {
  margin-right: 4px;
  color: var(--ui-text-muted);
  font-size: 13px;
}

.order-details__tag {
  display: inline-block;
  padding: 1px 7px;
  border-radius: var(--ui-radius);
  background: color-mix(in oklch, var(--admin-accent) 12%, transparent);
  color: var(--admin-accent);
  font-size: 11px;
  font-weight: 600;
}

.order-details-sum td {
  padding: 3px 0;
}

.order-details-sum tr:first-child td {
  padding-top: 10px;
  border-top: 1px solid var(--ui-border);
}

.order-details-sum .label {
  color: var(--ui-text-muted);
}

.order-details-sum .total td {
  padding-top: 8px;
  font-size: 15px;
  font-weight: 700;
}

.order-details-pairs,
.order-details-marks {
  display: grid;
  grid-template-columns: 110px minmax(0, 1fr);
  gap: 9px 16px;
}

.order-details-pairs dt,
.order-details-marks dt {
  color: var(--ui-text-muted);
}

.order-details-pairs dd,
.order-details-marks dd {
  overflow-wrap: anywhere;
}

.order-details-marks {
  margin-top: 8px;
  gap: 4px 16px;
  font-size: 13px;
}

.order-details-marks dt {
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 12px;
}

.order-details__marks-toggle {
  margin-left: 4px;
  color: var(--admin-accent);
  font-weight: 500;
  cursor: pointer;
}

@media (max-width: 767px) {
  .order-details {
    gap: 20px;
    padding: 12px;
  }

  .order-details-lines td {
    overflow-wrap: anywhere;
  }

  .order-details-lines td.num,
  .order-details-lines th.num {
    padding-left: 8px;
  }

  .order-details-pairs {
    grid-template-columns: 90px minmax(0, 1fr);
    gap: 8px 12px;
  }
}
</style>
