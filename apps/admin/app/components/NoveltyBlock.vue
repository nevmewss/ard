<script setup lang="ts">
import type { AdminProductRow } from '@limans/contracts/admin-products'
import type { NoveltyProduct } from '@limans/contracts/admin-novelty'

const props = defineProps<{
  site: { slug: string; title: string }
  products: NoveltyProduct[]
  catalog: AdminProductRow[]
}>()

const noveltyApi = useAdminNovelty()
const toast = useToast()

const saved = ref<NoveltyProduct[]>([...props.products])
const rows = ref<NoveltyProduct[]>([...props.products])
const searchTerm = ref('')

const isDirty = computed(() => rows.value.map(row => row.sku).join() !== saved.value.map(row => row.sku).join())

const suggestions = computed(() =>
  props.catalog.flatMap(product =>
    product.sites.some(entry => entry.site === props.site.slug) && !rows.value.some(row => row.sku === product.sku)
      ? [{ label: `${product.sku} - ${product.title}`, value: product.sku }]
      : []
  )
)

function addRow(sku: string | null | undefined) {
  const product = props.catalog.find(entry => entry.sku === sku)
  searchTerm.value = ''
  if (product) {
    rows.value.push({ sku: product.sku, title: product.title })
  }
}

function removeRow(sku: string) {
  rows.value = rows.value.filter(row => row.sku !== sku)
}

async function save(): Promise<boolean> {
  const result = await noveltyApi.save(
    props.site.slug,
    rows.value.map(row => row.sku)
  )
  if (!result) {
    toast.add({ title: 'Не получилось сохранить новинки, попробуйте ещё раз', color: 'error' })
    return false
  }
  saved.value = [...result.products]
  rows.value = [...result.products]
  return true
}

function discard() {
  rows.value = [...saved.value]
}

defineExpose({ isDirty, save, discard })
</script>

<template>
  <section class="novelty-block">
    <div class="novelty-block__heading">
      <h2 class="novelty-block__title">
        Новинки
        <UBadge
          :label="site.title"
          color="neutral"
          variant="subtle"
        />
      </h2>
      <p class="novelty-block__description">
        Блок "Новинки" на главной странице сайта. Покажется, когда в списке есть хотя бы один товар, который виден на
        сайте. Цен здесь нет, товар продаётся по своей цене.
      </p>
    </div>
    <div class="novelty-block__add">
      <!-- the menu keeps the typed text in its own input after a pick, a new instance is the only way to empty it -->
      <UInputMenu
        :key="rows.length"
        :items="suggestions"
        :model-value="undefined"
        :search-term="searchTerm"
        value-key="value"
        placeholder="Артикул или название товара"
        icon="i-lucide-search"
        aria-label="Добавить товар в новинки"
        :ui="{ root: 'w-105 max-w-full' }"
        open-on-focus
        @update:search-term="term => (searchTerm = term)"
        @update:model-value="sku => addRow(sku)"
      >
        <template #empty>Такого товара нет</template>
      </UInputMenu>
    </div>
    <p
      v-if="rows.length === 0"
      class="novelty-block__empty"
    >
      В новинках пока нет товаров, блока на сайте нет
    </p>
    <ul
      v-else
      class="novelty-block__list"
    >
      <li
        v-for="row in rows"
        :key="row.sku"
        class="novelty-block__item"
      >
        <span class="novelty-block__sku">{{ row.sku }}</span>
        <span class="novelty-block__name">{{ row.title }}</span>
        <UTooltip
          text="Убрать из новинок"
          :delay-duration="0"
        >
          <UButton
            icon="i-lucide-trash-2"
            color="neutral"
            variant="ghost"
            size="xs"
            :aria-label="`Убрать из новинок, ${row.sku}`"
            @click="removeRow(row.sku)"
          />
        </UTooltip>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.novelty-block {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 24px 0;
  border-top: 1px solid var(--ui-border);
}

.novelty-block__heading {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.novelty-block__title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
}

.novelty-block__description,
.novelty-block__empty {
  color: var(--ui-text-muted);
  font-size: 13px;
}

.novelty-block__list {
  display: flex;
  flex-direction: column;
}

.novelty-block__item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: var(--admin-row-pad) 0;
  border-top: 1px solid var(--ui-border);
  font-size: 14px;
}

.novelty-block__sku {
  min-width: 56px;
  font-weight: 600;
}

.novelty-block__name {
  min-width: 0;
  flex: 1;
  overflow-wrap: anywhere;
}
</style>
