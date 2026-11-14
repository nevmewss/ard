<script setup lang="ts">
defineProps<{ order: CabinetOrder }>()
</script>

<template>
  <div class="cabinet-order-body">
    <p
      v-if="order.ttn"
      class="cabinet-order-body__ttn"
    >
      Накладна {{ order.ttn }}
      <a
        class="cabinet-order-body__track"
        :href="`https://novaposhta.ua/tracking/?cargo_number=${encodeURIComponent(order.ttn)}`"
        target="_blank"
        rel="noopener"
      >
        Відстежити
      </a>
    </p>
    <ul class="cabinet-order-body-lines">
      <li
        v-for="line in order.lines"
        :key="line.sku"
        :class="['cabinet-order-body-line', { plain: !line.image }]"
      >
        <img
          v-if="line.image"
          class="cabinet-order-body-line__photo"
          :src="line.image"
          :alt="line.title"
        />
        <p class="cabinet-order-body-line__title">
          {{ line.title }}
          <small v-if="lineVolume(line)">{{ lineVolume(line) }}</small>
        </p>
        <p class="cabinet-order-body-line__qty">{{ line.quantity }} x {{ cabinetPrice(line.price) }}</p>
        <p class="cabinet-order-body-line__sum">{{ cabinetPrice(line.price * line.quantity) }}</p>
      </li>
    </ul>
    <CabinetExtras :extras="order.extras" />
    <p class="cabinet-order-body__total">
      <span>Разом</span>
      <strong>{{ cabinetPrice(order.total) }}</strong>
    </p>
  </div>
</template>

<style scoped>
.cabinet-order-body {
  display: grid;
  gap: 12px;
}

.cabinet-order-body__ttn {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 13px;
}

.cabinet-order-body__track {
  margin-left: 6px;
  color: var(--cx-accent, var(--color-accent));
  font-weight: 700;
}

.cabinet-order-body-lines {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.cabinet-order-body-line {
  display: grid;
  grid-template-columns: 52px minmax(0, 1fr) auto;
  align-items: center;
  gap: 2px 12px;
  font-size: 14px;
}

.cabinet-order-body-line.plain {
  grid-template-columns: minmax(0, 1fr) auto;
}

.cabinet-order-body-line.plain .cabinet-order-body-line__qty {
  grid-column: 1;
}

.cabinet-order-body-line.plain .cabinet-order-body-line__sum {
  grid-column: 2;
}

.cabinet-order-body-line__photo {
  grid-row: 1 / 3;
  width: 52px;
  height: 60px;
  background: var(--color-bg);
  border: 1px solid var(--color-line);
  border-radius: var(--radius-sm) !important;
  object-fit: contain;
}

.cabinet-order-body-line__title {
  margin: 0;
  font-weight: 700;
  line-height: 1.3;
}

.cabinet-order-body-line__title small {
  margin-left: 6px;
  color: var(--color-text-muted);
  font-weight: 400;
}

.cabinet-order-body-line__qty {
  grid-column: 2;
  margin: 0;
  color: var(--color-text-muted);
  font-size: 13px;
}

.cabinet-order-body-line__sum {
  grid-column: 3;
  grid-row: 1 / 3;
  margin: 0;
  font-weight: 800;
}

.cabinet-order-body__total {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin: 0 2px;
  color: var(--color-text-muted);
}

.cabinet-order-body__total strong {
  color: var(--color-text);
  font-size: 20px;
  font-weight: 800;
}
</style>
