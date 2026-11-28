<script setup lang="ts">
import teamPhoto from '~/assets/images/team.webp'
</script>

<template>
  <HeaderBar>
    <div class="brand-header">
      <HeaderLogo class="brand-header__brand" />
      <HeaderAddresses class="brand-header__addresses" />
      <HeaderDirector
        class="brand-header__director"
        name="Наша команда"
        caption="Маєте пропозиції або скаргу? або не сподобався аромат? Залиште повідомлення Директору"
        portrait-alt="Команда магазину"
        :portrait="teamPhoto"
      />
    </div>
    <p class="brand-header__hours">Час роботи магазину 09:00–21:00</p>
    <div class="brand-header-actions">
      <SearchPicker kind="note" />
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
    'director addresses';
  align-items: start;
  gap: 4px;
}

.brand-header__brand {
  grid-area: brand;
}

.brand-header__addresses {
  grid-area: addresses;
}

.brand-header__director {
  grid-area: director;
  justify-self: start;
}

.brand-header__hours {
  margin: 12px 0 0;
  color: var(--color-text-muted);
  font-size: 12px;
  text-align: center;
}

.brand-header-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 10px 12px;
  max-width: 760px;
  margin: 14px auto 0;
}

@media (min-width: 640px) {
  .brand-header {
    grid-template-columns: minmax(0, 1fr) minmax(0, 260px);
    gap: 6px 24px;
  }
}
</style>
