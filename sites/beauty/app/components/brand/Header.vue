<script setup lang="ts">
import logo from '~/assets/images/logo.webp'
</script>

<template>
  <HeaderBar>
    <div class="brand-header">
      <HeaderBrand
        :logo="logo"
        :logo-width="408"
        :logo-height="300"
      />
      <HeaderAddresses />
    </div>
    <LiveChat />
    <div class="brand-header-actions">
      <SearchPicker kind="note" />
      <SearchPicker kind="brand" />
    </div>
  </HeaderBar>
</template>

<style scoped>
.brand-header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 136px);
  align-items: start;
  gap: 4px 12px;
}

.brand-header-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 12px;
  max-width: 760px;
  margin: 28px auto 0;
}

@media (min-width: 640px) {
  .brand-header {
    grid-template-columns: minmax(0, 1fr) minmax(0, 260px);
    gap: 6px 24px;
  }
}
</style>
