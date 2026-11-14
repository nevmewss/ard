<template>
  <HeaderBar class="brand-header-bar">
    <div class="brand-header">
      <HeaderLogo class="brand-header__brand" />
      <HeaderDirector
        class="brand-header__message"
        caption=""
      />
    </div>
  </HeaderBar>
  <HeaderBar class="brand-header-bar brand-header-bar--actions">
    <p class="brand-header__hours">Відправка замовлень кожен день</p>
    <div class="brand-header-actions">
      <GenderPicker />
      <PriceFilter />
      <SearchPicker kind="brand" />
      <SearchPicker kind="note" />
    </div>
  </HeaderBar>
</template>

<style scoped>
.brand-header {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  gap: 12px;
}

.brand-header__message {
  margin-top: 6px;
}

.brand-header__hours {
  margin: 16px 0 0;
  font-size: 14px;
  font-weight: 600;
  text-align: center;
}

.brand-header-actions {
  position: relative;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  align-items: stretch;
  gap: 6px;
  max-width: 760px;
  margin: 16px auto 0;
}
</style>
