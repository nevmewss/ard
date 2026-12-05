<script setup lang="ts">
import type { Gender } from '@limans/contracts/catalog'

const slug = String(useRoute().params.slug)
const section = await useSectionCatalog(slug)

if (!section.value) {
  throw createError({ status: 404, statusText: 'Page not found', fatal: true })
}

const { brand, seo } = useSiteConfig()
const title = `${section.value.title} | ${brand.name}`
const description = seo.descriptions[slug] || undefined
useSeoMeta({ title, ogTitle: title, description, ogDescription: description })

const sectionProducts = computed(() => section.value?.products ?? [])
const tickerProducts = computed(() => sectionProducts.value.filter(product => product.inTicker))
const note = ref('')
const notes = computed(() =>
  [...new Set(sectionProducts.value.flatMap(product => product.aromaGroups))].sort((a, b) => a.localeCompare(b, 'uk'))
)
const GENDERS: readonly string[] = ['women', 'men', 'unisex'] satisfies Gender[]
// a sample takes the gender of its bottle; a bottle in a combined section ("Парфуми 100 мл") - of its own section
const genderOf = (product: { gender?: Gender; section: string }) =>
  product.gender ?? (GENDERS.includes(product.section) ? (product.section as Gender) : undefined)
const withGender =
  slug === 'mini' || slug === 'mini10' || (section.value?.parts ?? []).some(part => GENDERS.includes(part))
const genders = ref<Gender[]>([])
const products = computed(() => {
  const byGender = genders.value.length > 0 && genders.value.length < 3
  return sectionProducts.value.filter(product => {
    const gender = genderOf(product)
    return (
      (!note.value || product.aromaGroups.includes(note.value)) &&
      (!byGender || (gender !== undefined && genders.value.includes(gender)))
    )
  })
})
</script>

<template>
  <PageContainer
    v-if="section"
    id="catalog"
    class="section-page"
  >
    <SectionNoteFilter
      v-model="note"
      v-model:genders="genders"
      :notes="notes"
      :with-gender="withGender"
    />
    <HomeLink />
    <h1 class="section-page__title">{{ section.title }}</h1>
    <SectionTicker
      v-if="tickerProducts.length"
      :products="tickerProducts"
    />
    <ProductGrid :products="products" />
  </PageContainer>
</template>

<style scoped>
.section-page {
  scroll-margin-top: 12px;
  padding-top: 18px;
  padding-bottom: 22px;
}

.section-page__title {
  margin: 6px 0 14px;
  color: var(--color-text);
  font-size: 18px;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-align: center;
  text-transform: uppercase;
}

@media (min-width: 640px) {
  .section-page__title {
    font-size: 22px;
  }
}
</style>
