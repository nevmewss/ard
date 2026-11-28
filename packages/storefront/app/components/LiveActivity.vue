<template>
  <div class="live-activity">
    <PageContainer>
      <div class="live-activity-row">
        <slot />
      </div>
    </PageContainer>
  </div>
</template>

<style scoped>
.live-activity {
  position: sticky;
  top: var(--sticky-top);
  z-index: 1;
  padding: 10px 0;
  background: var(--color-bg);
  border-bottom: 1px solid var(--color-line);
}

.live-activity-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
</style>
