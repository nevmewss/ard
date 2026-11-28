<script setup lang="ts">
import { useFilter } from '@nuxt/ui/runtime/composables/useFilter.js'
import { similarTitle } from '@limans/domain/similar-title'

interface SimilarItem {
  label: string
  value: string
  icon: string
  class: string
  ui: { itemLeadingIcon: string }
}

const props = defineProps<{ brands: string[] }>()
const model = defineModel<string>({ required: true })

const search = ref(model.value)
const menuKey = ref(0)
watch(model, value => {
  search.value = value
})

const { filter } = useFilter()
// The warning row replaces the list only when the menu's own filter would leave it empty, so it uses that same filter
const similarBrand = computed(() =>
  filter(props.brands, search.value, []).length ? null : similarTitle(search.value, props.brands)
)
const unsavedSimilar = computed(() => similarTitle(model.value, props.brands))

const items = computed<(string | SimilarItem)[]>(() =>
  similarBrand.value
    ? [
        {
          label: similarBrand.value,
          value: similarBrand.value,
          icon: 'i-lucide-triangle-alert',
          class: 'items-center before:bg-warning/10 data-highlighted:not-data-disabled:before:bg-warning/20',
          ui: { itemLeadingIcon: 'text-warning group-data-highlighted:not-group-data-disabled:text-warning' },
        },
      ]
    : props.brands
)

function isSimilarItem(item: string | SimilarItem): item is SimilarItem {
  return typeof item === 'object'
}

function pick(value: string) {
  model.value = value
  search.value = value
  menuKey.value++
}
</script>

<template>
  <div class="brand-input">
    <UInputMenu
      :key="menuKey"
      v-model="model"
      v-model:search-term="search"
      :items="items"
      value-key="value"
      :ignore-filter="!!similarBrand"
      :create-item="similarBrand ? { when: 'always', position: 'bottom' } : true"
      placeholder="Бренд"
      aria-label="Бренд"
      @create="pick"
    >
      <template #item-label="{ item }">
        <template v-if="isSimilarItem(item)">
          Похоже на
          <strong>{{ item.label }}</strong>
        </template>
        <template v-else>{{ item }}</template>
      </template>
      <template #item-trailing="{ item }">
        <span
          v-if="isSimilarItem(item)"
          class="brand-input__pick"
        >
          Выбрать
        </span>
      </template>
      <template #create-item-label="{ item }">Добавить бренд "{{ item }}"</template>
    </UInputMenu>
    <div
      v-if="unsavedSimilar"
      class="brand-input__reminder"
    >
      <UIcon
        name="i-lucide-triangle-alert"
        class="brand-input__reminder-icon"
      />
      <span class="brand-input__reminder-text">
        Новый бренд. Похоже на
        <strong>{{ unsavedSimilar }}</strong>
      </span>
      <UButton
        label="Выбрать"
        color="warning"
        size="xs"
        @click="pick(unsavedSimilar)"
      />
    </div>
  </div>
</template>

<style scoped>
.brand-input {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.brand-input__pick {
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--ui-warning);
  color: var(--ui-text-inverted);
  font-size: 12px;
  font-weight: 600;
}

.brand-input__reminder {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 6px;
  background: color-mix(in oklab, var(--ui-warning) 10%, transparent);
  font-size: 13px;
}

.brand-input__reminder-icon {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  color: var(--ui-warning);
}

.brand-input__reminder-text {
  flex: 1;
}
</style>
