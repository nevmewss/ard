<script setup lang="ts">
const { brand } = useAppConfig()
</script>

<template>
  <HeaderBar>
    <span class="brand-header__name">{{ brand.name }}</span>
  </HeaderBar>
</template>

<style scoped>
.brand-header__name {
  font-weight: 700;
}
</style>
