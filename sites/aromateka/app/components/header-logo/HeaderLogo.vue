<script setup lang="ts">
const { brand } = useAppConfig()
</script>

<template>
  <div class="header-brand">
    <img
      class="header-brand__logo"
      src="~/assets/images/aromateka-logo.webp"
      width="1000"
      height="308"
      :alt="brand.name"
    />
    <p class="header-brand__since">Працюємо з 2002 року</p>
  </div>
</template>

<style scoped>
.header-brand {
  min-width: 0;
}

.header-brand__logo {
  display: block;
  width: 100%;
  max-width: 300px;
  height: auto;
}

.header-brand__since {
  margin: 6px 0 0;
  color: var(--color-text);
  font-size: 12px;
  font-weight: 600;
}

@media (min-width: 640px) {
  .header-brand__since {
    font-size: 14px;
  }
}
</style>
