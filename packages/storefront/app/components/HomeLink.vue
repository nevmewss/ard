<template>
  <NuxtLink
    to="/#catalog"
    class="home-link"
  >
    ← На головну
  </NuxtLink>
</template>

<style scoped>
.home-link {
  display: inline-block;
  margin: 0 0 12px;
  padding: 10px 0;
  color: var(--color-accent);
  font-size: 18px;
  font-weight: 800;
  text-decoration: none;
}

.home-link:hover {
  text-decoration: underline;
}
</style>
