<script setup lang="ts">
const props = defineProps<{ kind: 'set' | 'fop' }>()

const marks = {
  set: { sign: '★', text: 'В заказе парфюмерный набор' },
  fop: { sign: 'Ф', text: 'Оплата на ФОП' },
}

const mark = computed(() => marks[props.kind])
</script>

<template>
  <UTooltip
    :text="mark.text"
    :delay-duration="0"
  >
    <span
      class="order-mark"
      :class="kind"
      tabindex="0"
      :aria-label="mark.text"
    >
      {{ mark.sign }}
    </span>
  </UTooltip>
</template>

<style scoped>
.order-mark {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  line-height: 1;
  vertical-align: middle;
}

.order-mark.set {
  color: var(--admin-accent);
  font-size: 17px;
}

.order-mark.fop {
  width: 18px;
  height: 18px;
  border: 1px solid var(--ui-warning);
  border-radius: 4px;
  color: var(--ui-warning);
  font-size: 12px;
  font-weight: 700;
}
</style>
