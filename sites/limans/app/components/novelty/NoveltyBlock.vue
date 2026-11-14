<script setup lang="ts">
const novelties = await useNovelties()
</script>

<template>
  <section
    v-if="novelties?.length"
    id="novelty"
    class="novelty-block"
  >
    <h2 class="novelty-block__title">Новинки</h2>
    <ProductGrid :products="novelties" />
  </section>
</template>

<style scoped>
.novelty-block {
  margin-top: 40px;
  scroll-margin-top: 12px;
}

.novelty-block__title {
  margin: 0 0 16px;
  color: #000;
  font-family: var(--font-display);
  font-size: 24px;
  font-weight: 800;
  line-height: 1.2;
  text-align: center;
  text-transform: uppercase;
}

@media (min-width: 640px) {
  .novelty-block__title {
    font-size: 28px;
    text-align: left;
  }
}
</style>
