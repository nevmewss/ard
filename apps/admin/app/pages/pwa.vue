<script setup lang="ts">
const tabs = [
  { label: 'Шаблоны пушей', value: 'templates' },
  { label: 'Лиды', value: 'leads' },
  { label: 'Настройки', value: 'settings' },
]

const filters = useUrlFilters({
  tab: raw => (raw === 'leads' || raw === 'settings' ? raw : undefined),
})

const tab = computed(() => filters.values.value.tab ?? 'templates')
</script>

<template>
  <AdminPanel title="PWA">
    <div class="pwa-page">
      <UTabs
        :model-value="tab"
        :items="tabs"
        :content="false"
        variant="pill"
        size="sm"
        class="pwa-page__tabs"
        @update:model-value="value => filters.update({ tab: String(value) })"
      />
      <!-- the tabs stay mounted, so a half-edited setting survives a look at another tab -->
      <PwaTemplates v-show="tab === 'templates'" />
      <PwaLeads v-show="tab === 'leads'" />
      <PwaSettings v-show="tab === 'settings'" />
    </div>
  </AdminPanel>
</template>

<style scoped>
.pwa-page {
  min-width: 0;
}

.pwa-page__tabs {
  width: max-content;
  max-width: 100%;
  margin-bottom: 16px;
}
</style>
