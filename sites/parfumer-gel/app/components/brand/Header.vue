<script setup lang="ts">
import logo from '~/assets/images/logo.png'

const { brand } = useAppConfig()
</script>

<template>
  <HeaderBar>
    <div class="brand-header">
      <div class="brand-header-brand">
        <img
          class="brand-header-brand__logo"
          :src="logo"
          width="900"
          height="132"
          :alt="brand.name"
        />
        <p class="brand-header-brand__since">Працюємо з 2009 року</p>
      </div>
      <HeaderAddresses class="brand-header__addresses" />
      <HeaderReplace class="brand-header__replace" />
    </div>
    <p class="brand-header__shipping">Відправка замовлень кожен день до 18:00</p>
    <div class="brand-header-actions">
      <SearchPicker kind="brand" />
    </div>
  </HeaderBar>
</template>

<style scoped>
.brand-header {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 136px);
  grid-template-areas:
    'brand addresses'
    'replace addresses';
  align-items: start;
  gap: 4px;
}

.brand-header-brand {
  grid-area: brand;
  min-width: 0;
  container-type: inline-size;
}

.brand-header-brand__logo {
  display: block;
  width: min(190px, 100%);
  height: auto;
}

.brand-header-brand__since {
  margin: 3px 0 0;
  color: var(--color-text);
  font-size: 12px;
  font-weight: 600;
}

.brand-header__addresses {
  grid-area: addresses;
}

.brand-header__replace {
  grid-area: replace;
  align-self: start;
  margin-top: 8px;
  max-width: 240px;
}

.brand-header__shipping {
  margin: 12px 0 0;
  color: var(--color-accent);
  font-size: 14px;
  font-weight: 800;
  text-align: center;
}

.brand-header-actions {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  max-width: 240px;
  margin: 14px auto 0;
}

@media (min-width: 640px) {
  .brand-header {
    grid-template-columns: minmax(0, 1fr) minmax(0, 260px);
    gap: 6px 24px;
  }

  .brand-header-brand__logo {
    width: min(300px, 100%);
  }

  .brand-header-brand__since {
    font-size: 14px;
  }

  .brand-header__replace {
    max-width: 320px;
  }

  .brand-header__shipping {
    font-size: 16px;
  }

  .brand-header-actions {
    max-width: 320px;
  }
}
</style>
