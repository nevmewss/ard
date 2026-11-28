<script setup lang="ts">
const { seo } = useSiteConfig()
const route = useRoute()

useSeoMeta({ ogType: 'website', ogImage: seo.image })
useGtm()

onNuxtReady(() => {
  loadCatalog()
  startStockPolling()
  startCart()
  startGame()
  startCertificate()
  if (!route.path.startsWith('/c/')) {
    startPixels()
  }
})
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
