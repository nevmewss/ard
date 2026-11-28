<script setup lang="ts">
const products = await useCatalog('super-sale', ({ products }) =>
  products.filter(product => product.salePrice !== undefined)
)

const { brand } = useSiteConfig()
const title = `СУПЕР ЗНИЖКА | ${brand.name}`
useSeoMeta({ title, ogTitle: title })
</script>

<template>
  <PageContainer class="super-sale-page">
    <HomeLink />
    <h1 class="super-sale-page__title">СУПЕР ЗНИЖКА</h1>
    <ProductGrid :products="products ?? []" />
  </PageContainer>
</template>

<style scoped>
.super-sale-page {
  padding-top: 18px;
  padding-bottom: 22px;
}

.super-sale-page__title {
  margin: 6px 0 14px;
  color: var(--color-text);
  font-size: 18px;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-align: center;
  text-transform: uppercase;
}

@media (min-width: 640px) {
  .super-sale-page__title {
    font-size: 22px;
  }
}
</style>
