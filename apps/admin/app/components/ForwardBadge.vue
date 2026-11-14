<script setup lang="ts">
defineProps<{ state: ForwardState }>()
</script>

<template>
  <UTooltip
    :text="state.hint"
    :delay-duration="0"
  >
    <UBadge
      :label="state.label"
      :color="state.color"
      variant="subtle"
    />
  </UTooltip>
</template>
