<template>
  <header class="header-bar">
    <PageContainer>
      <slot />
    </PageContainer>
  </header>
</template>

<style scoped>
.header-bar {
  padding: 16px 0 8px;
  border-bottom: 1px solid var(--color-line);
  background: var(--color-bg);
}
</style>
