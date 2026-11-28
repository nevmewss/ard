<script setup lang="ts">
const { footer } = useAppConfig()
const catalogStore = useCatalogStore()
const configLinks = useSiteConfig().footer.catalog
// a site whose sections are switched in the admin lists only the switched on ones, a new section by its tile text
const catalogLinks = computed(() => {
  const menu = catalogStore.catalog?.menu
  if (!menu) {
    return configLinks
  }
  return menu.map(item => ({
    section: item.section,
    title: configLinks.find(link => link.section === item.section)?.title ?? `${item.title} ${item.volume}`.trim(),
  }))
})
const { text } = useSettings()
const phones = computed(() => [text('contacts.phone1'), text('contacts.phone2')].filter(Boolean))
const openInfo = ref<{ title: string; slug: string } | null>(null)
let opener: HTMLElement | null = null

function showInfo(info: { title: string; slug: string }, event: MouseEvent) {
  opener = event.currentTarget as HTMLElement
  openInfo.value = info
}

function closeInfo() {
  openInfo.value = null
  opener?.focus({ preventScroll: true })
}
</script>

<template>
  <footer class="site-footer">
    <PageContainer>
      <div class="site-footer-box">
        <div class="site-footer-columns">
          <div class="site-footer-column">
            <h4 class="site-footer-column__heading">Каталог</h4>
            <ul class="site-footer-list">
              <li
                v-for="link in catalogLinks"
                :key="link.section"
                class="site-footer-list-item"
              >
                <NuxtLink
                  :to="`/catalog/${link.section}#catalog`"
                  class="site-footer-list-item__link"
                >
                  {{ link.title }}
                </NuxtLink>
              </li>
            </ul>
          </div>
          <div class="site-footer-column">
            <h4 class="site-footer-column__heading">Контакти</h4>
            <ul class="site-footer-list">
              <li
                v-for="(phone, index) in phones"
                :key="index"
                class="site-footer-list-item"
              >
                <a
                  :href="`tel:${phone.replace(/\s/g, '')}`"
                  class="site-footer-list-item__link"
                >
                  {{ phone }}
                </a>
              </li>
              <li class="site-footer-list__hours">{{ text('contacts.hours') }}</li>
            </ul>
          </div>
          <div class="site-footer-column">
            <h4 class="site-footer-column__heading">Загальна інформація</h4>
            <ul class="site-footer-list">
              <li
                v-for="info in footer.info"
                :key="info.slug"
                class="site-footer-list-item"
              >
                <button
                  type="button"
                  class="site-footer-list-item__link"
                  @click="showInfo(info, $event)"
                >
                  {{ info.title }}
                </button>
              </li>
            </ul>
          </div>
        </div>
        <PwaInstallFooter />
        <FooterQuestion />
      </div>
      <p class="site-footer__copyright">{{ footer.copyright }}</p>
    </PageContainer>
    <InfoWindow
      v-if="openInfo"
      :title="openInfo.title"
      :slug="openInfo.slug"
      @close="closeInfo"
    />
  </footer>
</template>

<style scoped>
.site-footer {
  padding: 32px 0 calc(var(--bottom-menu-height, 150px) + 16px);
  background: var(--color-inverse-bg);
  color: var(--color-inverse-text);
}

.site-footer-box {
  padding: 20px 18px;
  border: 2px solid var(--color-accent);
  border-radius: var(--radius-lg);
}

.site-footer__copyright {
  margin: 22px 0 0;
  color: color-mix(in srgb, var(--color-inverse-text) 50%, var(--color-inverse-bg));
  font-size: 12px;
  letter-spacing: 0.04em;
  text-align: center;
}

.site-footer-columns {
  display: grid;
  grid-template-columns: 1fr;
  gap: 55px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--color-inverse-line);
}

.site-footer-column__heading {
  margin: 0 0 14px;
  color: var(--color-inverse-text);
  font-size: 18px;
  font-weight: 900;
  line-height: 1.15;
  letter-spacing: 0.07em;
  text-transform: uppercase;
}

.site-footer-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.site-footer-list-item__link {
  padding: 0;
  background: none;
  border: 0;
  color: var(--color-inverse-text);
  font-family: inherit;
  font-size: 15px;
  font-weight: 650;
  line-height: inherit;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  transition: opacity 0.15s ease;
}

.site-footer-list-item__link:hover,
.site-footer-list-item__link:focus-visible {
  opacity: 0.75;
  outline: none;
}

.site-footer-list-item__link:focus-visible {
  border-radius: 2px;
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.site-footer-list__hours {
  color: var(--color-inverse-muted);
  font-size: 12px;
}

@media (min-width: 640px) {
  .site-footer-columns {
    grid-template-columns: repeat(3, 1fr);
    gap: 28px;
  }
}

@media (min-width: 720px) {
  .site-footer-box {
    padding: 28px 26px;
  }
}

@media (min-width: 960px) {
  .site-footer {
    padding: 40px 0 calc(var(--bottom-menu-height, 160px) + 16px);
  }

  .site-footer-columns {
    gap: 40px;
  }
}
</style>
