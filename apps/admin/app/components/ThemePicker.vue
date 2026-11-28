<script setup lang="ts">
defineProps<{ collapsed?: boolean }>()

const theme = useThemeStore()

const styleTabs = [
  { label: 'Слива', value: 'plum' },
  { label: 'Графит', value: 'graphite' },
]
</script>

<template>
  <UColorModeButton
    v-if="collapsed"
    variant="outline"
  />
  <div
    v-else
    class="theme-picker"
  >
    <span
      id="theme-picker-label"
      class="theme-picker__label"
    >
      Тема
    </span>
    <div class="theme-picker-row">
      <UTabs
        v-model="theme.style"
        :items="styleTabs"
        :content="false"
        variant="pill"
        size="sm"
        aria-labelledby="theme-picker-label"
        :ui="{ list: 'w-full' }"
        class="theme-picker-row__tabs"
      />
      <UColorModeButton variant="outline" />
    </div>
  </div>
</template>

<style scoped>
.theme-picker {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.theme-picker-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.theme-picker-row__tabs {
  flex: 1;
}

.theme-picker__label {
  color: var(--ui-text-muted);
  font-size: 13px;
}
</style>
