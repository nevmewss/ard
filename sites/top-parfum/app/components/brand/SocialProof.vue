<template>
  <div class="search-strip">
    <div class="search-strip__container">
      <SearchField />
    </div>
  </div>
  <div class="live-strip">
    <LiveVisitors />
    <LiveOrder />
  </div>
</template>

<style scoped>
.search-strip {
  position: sticky;
  top: var(--sticky-top);
  z-index: 3;
  padding: 7px 0;
  background: rgba(255, 255, 255, 0.97);
  border-top: 2px solid #2441d8;
  border-bottom: 2px solid #e31937;
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.1);
  backdrop-filter: saturate(1.15) blur(6px);
}

.search-strip__container {
  max-width: var(--container-width);
  margin: 0 auto;
  padding: 0 8px;
}

.live-strip {
  position: sticky;
  top: calc(62px + var(--sticky-top));
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 7px;
  width: min(100%, var(--container-width));
  margin-left: max(0px, calc((100vw - var(--container-width)) / 2));
  padding: 10px 15px;
  background: var(--color-bg);
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
}

@media (min-width: 641px) {
  .search-strip {
    padding: 8px 0;
  }

  .live-strip {
    top: 64px;
  }
}
</style>
