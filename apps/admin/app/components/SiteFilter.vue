<script setup lang="ts">
import { sitesHelpTopic } from '~/lib/help'

defineOptions({ inheritAttrs: false })
defineProps<{ wide?: boolean }>()

const store = useSitesStore()
const isOpen = ref(false)
const isHelpOpen = ref(false)

// owner 09.12: a "Все сайты" item on top, ticked when every site is shown; unticked it shows nothing,
// then sites are ticked one by one
const ALL = '__all'
const items = computed(() => [
  { label: 'Все сайты', value: ALL },
  ...store.sites.map(site => ({ label: site.title, value: site.slug })),
])
const isAll = computed(() => store.sites.length > 0 && store.selected.length === store.sites.length)

const summary = computed(() => {
  const count = store.selected.length
  if (isAll.value) {
    return 'Все сайты'
  }
  if (count === 0) {
    return 'Сайты не выбраны'
  }
  if (count <= 2) {
    return store.sites
      .filter(site => store.selected.includes(site.slug))
      .map(site => site.title)
      .join(', ')
  }
  return `${count} из ${store.sites.length} сайтов`
})

const ticked = computed(() => (isAll.value ? [ALL] : store.selected))

function onSelect(value: string[]) {
  // "Все сайты" ticked shows every site; from "all", unticking it shows nothing and ticking a site shows only that site
  store.selected =
    !isAll.value && value.includes(ALL) ? store.sites.map(site => site.slug) : value.filter(slug => slug !== ALL)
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
    :model-value="ticked"
    :items="items"
    :search-input="false"
    value-key="value"
    multiple
    placeholder="Все сайты"
    aria-label="Сайты"
    icon="i-lucide-globe"
    class="site-filter"
    :ui="wide ? { base: 'w-full' } : undefined"
    @update:model-value="onSelect"
  >
    <template #default>
      {{ summary }}
    </template>
    <template #content-bottom>
      <p class="site-filter__hint">
        "Все сайты" - видно все. Снимите эту галочку и отметьте нужные сайты. Это только вид: прячет колонки и записи
        других сайтов, ничего не меняет. Общее видно всегда.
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
