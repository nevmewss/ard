<script setup lang="ts">
import { sitesHelpTopic } from '~/lib/help'

defineOptions({ inheritAttrs: false })
defineProps<{ wide?: boolean }>()

const store = useSitesStore()
const isOpen = ref(false)
const isHelpOpen = ref(false)

const items = computed(() => store.sites.map(site => ({ label: site.title, value: site.slug })))

const summary = computed(() => {
  const count = store.selected.length
  if (count === store.sites.length) {
    return 'Все сайты'
  }
  if (count <= 2) {
    return store.sites
      .filter(site => store.selected.includes(site.slug))
      .map(site => site.title)
      .join(', ')
  }
  return `${count} из ${store.sites.length} сайтов`
})

function onSelect(value: string[]) {
  if (value.length) {
    store.selected = value
  }
}

function openHelp() {
  isOpen.value = false
  isHelpOpen.value = true
}
</script>

<template>
  <USelectMenu
    v-bind="$attrs"
    v-model:open="isOpen"
    :model-value="store.selected"
    :items="items"
    :search-input="false"
    value-key="value"
    multiple
    placeholder="Сайты не выбраны"
    aria-label="Сайты"
    icon="i-lucide-globe"
    class="site-filter"
    :ui="wide ? { base: 'w-full' } : undefined"
    @update:model-value="onSelect"
  >
    <template
      v-if="store.selected.length > 0"
      #default
    >
      {{ summary }}
    </template>
    <template #content-bottom>
      <p class="site-filter__hint">
        Это только вид: прячет колонки и записи других сайтов, ничего не меняет. Общее видно всегда. Хотя бы один сайт
        выбран всегда.
        <button
          type="button"
          class="site-filter__more"
          @click="openHelp"
        >
          Подробнее
        </button>
      </p>
    </template>
  </USelectMenu>
  <HelpTopicModal
    v-model:open="isHelpOpen"
    :title="sitesHelpTopic.title"
    :points="sitesHelpTopic.points"
  />
</template>

<style scoped>
.site-filter {
  width: 220px;
}

.site-filter__hint {
  padding: 8px 12px;
  border-top: 1px solid var(--ui-border);
  color: var(--ui-text-muted);
  font-size: 13px;
  line-height: 1.4;
}

.site-filter__more {
  color: var(--admin-accent);
  text-decoration: underline;
  cursor: pointer;
}
</style>
