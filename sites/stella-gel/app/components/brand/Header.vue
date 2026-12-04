<script setup lang="ts">
const { brand } = useAppConfig()
</script>

<template>
  <HeaderBar>
    <div class="team-header">
      <p class="team-header__logo">{{ brand.name }}</p>
      <p class="team-header__shipping">Відправка замовлень кожен день до 18:00</p>
      <HeaderAddresses class="team-header__stores" />
      <HeaderReplace class="team-header__replace" />
      <SampleLeads class="team-header__samples" />
    </div>
    <div class="brand-header-actions">
      <SearchPicker kind="note" />
      <SearchPicker kind="brand" />
      <PriceFilter class="brand-header-actions__price" />
    </div>
  </HeaderBar>
</template>

<style scoped>
.team-header__logo {
  margin: 4px 0 0;
  color: var(--color-text);
  font-family: 'Jost', 'Helvetica Neue', Arial, sans-serif;
  font-size: clamp(34px, 11vw, 56px);
  font-weight: 500;
  letter-spacing: 0.22em;
  line-height: 1;
  text-align: center;
  /* the letter spacing also follows the last letter, the indent puts the word back in the middle */
  text-indent: 0.22em;
}

.team-header__shipping {
  margin: 0;
  color: var(--color-accent);
  font-size: 14px;
  font-weight: 800;
  text-align: center;
}

.team-header__replace {
  justify-self: center;
  width: 100%;
  max-width: 320px;
}

@media (min-width: 640px) {
  .team-header__shipping {
    font-size: 16px;
  }
}
</style>
