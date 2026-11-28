<script setup lang="ts">
import type { TrafficSource } from '@limans/domain/traffic-source'

defineProps<{ source: TrafficSource }>()
</script>

<template>
  <UTooltip
    v-if="source.unknown"
    text="Новый источник, добавить в список"
    :delay-duration="0"
  >
    <span
      class="source-label unknown"
      tabindex="0"
    >
      {{ source.label }}
      <UIcon
        name="i-lucide-circle-help"
        class="source-label__icon"
      />
    </span>
  </UTooltip>
  <span
    v-else
    class="source-label"
  >
    {{ source.label }}
  </span>
</template>

<style scoped>
.source-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}

.source-label.unknown {
  color: var(--ui-warning);
}

.source-label__icon {
  width: 14px;
  height: 14px;
}
</style>
