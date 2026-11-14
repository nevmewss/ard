<script setup lang="ts">
const search = useSearchStore()
const isSearching = computed(() => Boolean(search.query.trim() || search.brand || search.note || search.price))
const settings = useSettingsStore()
const pushOffer = usePushOfferStore()
const debug = import.meta.dev || useCookie<boolean>('debug').value === true
const { scrollTop, certificate } = useSiteConfig()

onMounted(() => {
  restoreBuyer()
  refreshGift()
})
</script>

<template>
  <div>
    <PushOfferBanner
      v-if="pushOffer.pending"
      variant="pending"
    />
    <BrandHeader />
    <div class="layout-sticky">
      <BrandSocialProof v-if="settings.settings" />
      <PwaInstallBar />
    </div>
    <main>
      <SearchResults v-if="isSearching" />
      <div v-show="!isSearching">
        <slot />
      </div>
    </main>
    <SiteFooter />
    <BrandBottomMenu />
    <CartButton />
    <ScrollTopButton
      v-if="scrollTop"
      :label="scrollTop.label"
      :target="scrollTop.target"
    />
    <CartModal />
    <CertificatePopup v-if="certificate" />
    <PwaInstallPopup />
    <OrderThanks />
    <OrderFailure />
    <CabinetRoot />
    <PwaInstallHint />
    <PushGiftWindow />
    <PushWheelWindow v-if="pushOffer.popup === 'wheel'" />
    <PwaRegister />
    <PwaConsent />
    <LazyDebugPanel v-if="debug" />
  </div>
</template>

<style scoped>
/* most sites stick their counters to the top of the screen, the install strip travels with them (aromateka overrides this) */
.layout-sticky {
  position: sticky;
  top: 0;
  z-index: 50;
}
</style>
