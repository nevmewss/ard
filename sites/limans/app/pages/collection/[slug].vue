<script setup lang="ts">
const slug = String(useRoute().params.slug)
const collection = await useCatalog(`collection-${slug}`, ({ collections, products }) => {
  const found = collections?.find(item => item.slug === slug)
  return found
    ? { title: found.title, products: products.filter(product => product.collections?.includes(slug)) }
    : null
})

if (!collection.value) {
  throw createError({ status: 404, statusText: 'Page not found', fatal: true })
}

const { brand } = useSiteConfig()
const title = `${collection.value.title} | ${brand.name}`
useSeoMeta({ title, ogTitle: title })
</script>

<template>
  <PageContainer
    v-if="collection"
    id="catalog"
    class="collection-page"
  >
    <HomeLink />
    <h1 class="collection-page__title">{{ collection.title }}</h1>
    <ProductGrid :products="collection.products" />
  </PageContainer>
</template>

<style scoped>
.collection-page {
  scroll-margin-top: 12px;
  padding-top: 18px;
  padding-bottom: 22px;
}

.collection-page__title {
  margin: 6px 0 16px;
  color: var(--color-text);
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 600;
  line-height: 1.2;
}

@media (min-width: 640px) {
  .collection-page__title {
    font-size: 26px;
  }
}
</style>
