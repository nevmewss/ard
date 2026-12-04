<script setup lang="ts">
const { brand } = useAppConfig()
</script>

<template>
  <HeaderBar>
    <div class="team-header">
      <p class="team-header__logo">{{ brand.name }}</p>
      <p class="team-header__shipping">Відправка замовлень кожен день до 18:00</p>
      <HeaderReplace class="team-header__replace" />
    </div>
    <div class="brand-header-actions">
      <SearchPicker kind="note" />
      <SearchPicker kind="brand" />
      <PriceFilter class="brand-header-actions__price" />
    </div>
  </HeaderBar>
</template>

<style scoped>
/* the logo on the left, over the left edge of the buttons (on the PC they keep to 760px in the middle),
   black and bold (04.12, owner: "жирнее на 30-40%, чтобы был логотип") */
.team-header__logo {
  justify-self: center;
  width: 100%;
  max-width: 760px;
  margin: 4px 0 0;
  color: var(--ev-black);
  font-family: 'Jost', 'Helvetica Neue', Arial, sans-serif;
  font-size: clamp(30px, 9.2vw, 46px);
  font-weight: 700;
  letter-spacing: 0.22em;
  line-height: 1;
  text-align: left;
}

.team-header__shipping {
  margin: 0;
  color: var(--color-accent);
  font-size: 13px;
  font-weight: 600;
  text-align: center;
}

.team-header__replace {
  width: 100%;
}

@media (min-width: 640px) {
  .team-header__shipping {
    font-size: 15px;
  }
}
</style>
