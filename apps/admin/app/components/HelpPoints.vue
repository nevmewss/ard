<script setup lang="ts">
const props = defineProps<{ points: string[] }>()

const MARK = /\{mark:(set|fop)\}/

type Part = { text: string } | { mark: 'set' | 'fop' }

const items = computed(() =>
  props.points.map(point => ({
    point,
    parts: point
      .split(/(\{mark:(?:set|fop)\})/)
      .filter(Boolean)
      .map((piece): Part => {
        const mark = MARK.exec(piece)?.[1]
        return mark === 'set' || mark === 'fop' ? { mark } : { text: piece }
      }),
  }))
)
</script>

<template>
  <ul class="help-points">
    <li
      v-for="item in items"
      :key="item.point"
    >
      <template
        v-for="(part, index) in item.parts"
        :key="index"
      >
        <OrderMark
          v-if="'mark' in part"
          :kind="part.mark"
        />
        <template v-else>{{ part.text }}</template>
      </template>
    </li>
  </ul>
</template>

<style scoped>
.help-points {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-left: 20px;
  list-style: disc;
  color: var(--ui-text);
  font-size: 15px;
  line-height: 1.55;
}

.help-points li::marker {
  color: var(--admin-accent);
}
</style>
