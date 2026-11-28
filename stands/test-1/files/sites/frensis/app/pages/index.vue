<script setup lang="ts">
// The whole home page of the site: one product slider per section of the catalog, in the order of footer.catalog.
// The header and the footer are the shared ones, the look of the product card is in components/makeup/Card.vue.
const { seo, catalog, footer } = useSiteConfig()
const rows = await useCatalog('makeup-home', ({ products, hits }) => {
  const hitRank = new Map(hits.map((sku, index) => [sku, index]))
  return footer.catalog.map(({ section }) => {
    const raw = catalog.sectionTitles[section] ?? section
    const title = raw[0] + raw.slice(1).toLowerCase()
    const sectionProducts = products
      .filter(product => product.section === section)
      .toSorted((a, b) => (hitRank.get(a.sku) ?? hits.length) - (hitRank.get(b.sku) ?? hits.length))
    return {
      slug: section,
      title,
      type: title.replace(/\s*\d+\s*мл$/u, ''),
      products: sectionProducts.slice(0, 24),
    }
  })
})

const description = seo.descriptions.home || HOME_DESCRIPTION
useSeoMeta({ title: seo.title, ogTitle: seo.title, description, ogDescription: description })

const DOTS = 5
const tracks = ref<Record<string, HTMLElement | null>>({})
const pageOf = ref<Record<string, { page: number; count: number }>>({})

function measure(slug: string) {
  const track = tracks.value[slug]
  if (!track) {
    return
  }
  const count = Math.max(1, Math.round(track.scrollWidth / track.clientWidth))
  pageOf.value[slug] = { page: Math.min(count - 1, Math.round(track.scrollLeft / track.clientWidth)), count }
}

function slide(slug: string, direction: 1 | -1) {
  const track = tracks.value[slug]
  track?.scrollBy({ left: direction * track.clientWidth, behavior: 'smooth' })
}

function dotIsActive(slug: string, dot: number) {
  const state = pageOf.value[slug]
  if (!state) {
    return dot === 0
  }
  const shown = Math.min(DOTS, state.count)
  return Math.round((state.page / Math.max(1, state.count - 1)) * (shown - 1)) === dot
}

onMounted(() => {
  rows.value?.forEach(row => measure(row.slug))
  window.addEventListener('resize', measureAll)
})
onBeforeUnmount(() => window.removeEventListener('resize', measureAll))

function measureAll() {
  rows.value?.forEach(row => measure(row.slug))
}
</script>

<template>
  <PageContainer class="makeup-home">
    <section
      v-for="row in rows"
      :id="row.slug"
      :key="row.slug"
      class="makeup-row"
    >
      <div class="makeup-row-head">
        <h2 class="makeup-row-head__title">{{ row.title }}</h2>
        <div
          class="makeup-row-head-dots"
          aria-hidden="true"
        >
          <span
            v-for="dot in Math.min(DOTS, pageOf[row.slug]?.count ?? DOTS)"
            :key="dot"
            :class="['makeup-row-head-dots__dot', { active: dotIsActive(row.slug, dot - 1) }]"
          />
        </div>
        <div class="makeup-row-head-arrows">
          <button
            type="button"
            class="makeup-row-head-arrows__button"
            aria-label="Назад"
            @click="slide(row.slug, -1)"
          >
            <svg
              viewBox="0 0 28 14"
              width="28"
              height="14"
              aria-hidden="true"
              focusable="false"
              fill="none"
              stroke="currentColor"
              stroke-width="1.4"
            >
              <path d="M27 7H1m6-6L1 7l6 6" />
            </svg>
          </button>
          <button
            type="button"
            class="makeup-row-head-arrows__button"
            aria-label="Далі"
            @click="slide(row.slug, 1)"
          >
            <svg
              viewBox="0 0 28 14"
              width="28"
              height="14"
              aria-hidden="true"
              focusable="false"
              fill="none"
              stroke="currentColor"
              stroke-width="1.4"
            >
              <path d="M1 7h26m-6-6 6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>
      <div
        :ref="element => (tracks[row.slug] = element as HTMLElement | null)"
        class="makeup-row-track"
        @scroll.passive="measure(row.slug)"
      >
        <MakeupCard
          v-for="product in row.products"
          :key="product.sku"
          :product="product"
          :type="row.type"
          class="makeup-row-track__card"
        />
      </div>
    </section>
  </PageContainer>
</template>

<style scoped>
.makeup-home {
  padding-top: 32px;
  padding-bottom: 48px;
}

.makeup-row {
  scroll-margin-top: 12px;
}

.makeup-row + .makeup-row {
  margin-top: 56px;
}

.makeup-row-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.makeup-row-head__title {
  margin: 0;
  font-size: 18px;
  font-weight: 800;
  line-height: 1.2;
}

.makeup-row-head-dots {
  display: flex;
  gap: 10px;
}

.makeup-row-head-dots__dot {
  width: 6px;
  height: 6px;
  background: var(--color-line);
  border-radius: 50%;
}

.makeup-row-head-dots__dot.active {
  background: var(--color-text);
}

.makeup-row-head-arrows {
  display: none;
}

.makeup-row-track {
  display: flex;
  gap: 4px;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
}

.makeup-row-track::-webkit-scrollbar {
  display: none;
}

.makeup-row-track__card {
  flex: 0 0 calc((100% - 4px) / 2);
  scroll-snap-align: start;
}

@media (min-width: 960px) {
  .makeup-home {
    padding-top: 44px;
  }

  .makeup-row-head {
    position: relative;
    justify-content: flex-end;
    margin-bottom: 32px;
  }

  .makeup-row-head__title {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
    font-size: 22px;
  }

  .makeup-row-head-dots {
    display: none;
  }

  .makeup-row-head-arrows {
    display: flex;
    gap: 24px;
  }

  .makeup-row-head-arrows__button {
    padding: 4px 0;
    background: transparent;
    border: none;
    color: var(--color-text);
    cursor: pointer;
  }

  .makeup-row-track {
    gap: 16px;
  }

  .makeup-row-track__card {
    flex-basis: calc((100% - 3 * 16px) / 4);
  }
}
</style>
