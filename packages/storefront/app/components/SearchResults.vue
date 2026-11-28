<script setup lang="ts">
import { searchProducts } from '@limans/domain/search'

const search = useSearchStore()
const catalog = useCatalogStore()

const picked = computed(() => {
  const all = catalog.shownProducts

  if (search.brand) {
    return all.filter(product => product.brand === search.brand)
  }

  if (search.note) {
    return all.filter(product => product.aromaGroups.includes(search.note))
  }

  return search.price && !search.query.trim() ? all : searchProducts(all, search.query)
})

const products = computed(() => {
  const { price } = search
  return price ? picked.value.filter(product => product.price >= price.from && product.price <= price.to) : picked.value
})

const title = computed(() => {
  if (search.brand) {
    return `АРОМАТИ БРЕНДУ: ${search.brand.toUpperCase()}`
  }
  if (search.note) {
    return `${search.note.toUpperCase()} АРОМАТИ`
  }
  return search.price && !search.query.trim()
    ? `АРОМАТИ ВІД ${search.price.from} ДО ${search.price.to} ГРН`
    : 'РЕЗУЛЬТАТИ ПОШУКУ'
})

const root = useTemplateRef('root')

function reveal() {
  // the price slider sits above the results, scrolling would take it from under the finger
  if (!search.query && !search.brand && !search.note) {
    return
  }
  root.value?.scrollIntoView({ block: 'start', behavior: search.query ? 'instant' : 'smooth' })
}

onMounted(reveal)
watch(() => [search.query, search.brand, search.note], reveal, { flush: 'post' })
</script>

<template>
  <div
    ref="root"
    :class="['search-results', { typing: search.query }]"
  >
    <PageContainer class="search-results-box">
      <HomeLink />
      <h1 class="search-results-box__title">{{ title }}</h1>
      <ProductGrid
        v-if="products.length"
        :products="products"
      />
      <p
        v-else
        class="search-results-box__empty"
      >
        {{
          search.price
            ? 'Нічого не знайдено. Спробуйте змінити ціну.'
            : 'Нічого не знайдено. Спробуйте іншу назву або ноти.'
        }}
      </p>
    </PageContainer>
  </div>
</template>

<style scoped>
.search-results {
  scroll-margin-top: 12px;
}

.search-results.typing {
  min-height: calc(100lvh - 160px);
}

.search-results-box {
  padding-top: 18px;
  padding-bottom: 22px;
}

.search-results-box__title {
  margin: 6px 0 14px;
  color: var(--color-text);
  font-size: 18px;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-align: center;
  text-transform: uppercase;
}

.search-results-box__empty {
  margin: 0;
  padding: 36px 8px;
  border: 1px dashed var(--color-line-strong);
  border-radius: var(--radius);
  color: var(--color-text-muted);
  font-size: 14px;
  text-align: center;
}

@media (min-width: 640px) {
  .search-results-box__title {
    font-size: 22px;
  }
}
</style>
