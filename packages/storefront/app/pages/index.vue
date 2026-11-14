<script setup lang="ts">
const { seo } = useSiteConfig()
const blocks = await useHomeCatalog()

const description = seo.descriptions.home || HOME_DESCRIPTION

useSeoMeta({ title: seo.title, ogTitle: seo.title, description, ogDescription: description })
</script>

<template>
  <div>
    <PageContainer>
      <BrandIntro />
    </PageContainer>
    <PageContainer
      id="catalog"
      class="home-page"
    >
      <section
        v-for="block in blocks"
        :key="block.title"
        class="home-page-block"
      >
        <div
          v-if="block.more"
          class="home-page-block-head"
        >
          <h2 class="home-page-block__title">{{ block.title }}</h2>
          <NuxtLink
            :to="block.more.to"
            class="home-page-block__more"
          >
            <span class="home-page-block__more-label">{{ block.more.label }}</span>
            <span class="home-page-block__more-hint">{{ block.more.hint }}</span>
          </NuxtLink>
        </div>
        <h2
          v-else
          class="home-page-block__title"
        >
          {{ block.title }}
        </h2>
        <ProductGrid :products="block.products" />
      </section>
    </PageContainer>
  </div>
</template>

<style scoped>
.home-page {
  scroll-margin-top: 12px;
  padding-top: 18px;
  padding-bottom: 22px;
}

.home-page-block + .home-page-block {
  margin-top: 50px;
}

.home-page-block-head {
  margin: 0 0 14px;
}

.home-page-block-head .home-page-block__title {
  margin: 0;
}

.home-page-block__title {
  margin: 0 0 14px;
  color: var(--color-text);
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-align: center;
  text-transform: uppercase;
}

.home-page-block__more {
  display: inline-flex;
  flex-direction: column;
  padding: 4px 10px;
  background: var(--color-action);
  border-radius: var(--radius-sm);
  color: var(--color-action-text);
  text-decoration: none;
}

.home-page-block__more-label {
  font-size: 14px;
  font-weight: 800;
  text-transform: uppercase;
}

.home-page-block__more-hint {
  font-size: 10px;
  text-transform: uppercase;
}

@media (min-width: 640px) {
  .home-page-block__title {
    font-size: 26px;
  }
}
</style>
