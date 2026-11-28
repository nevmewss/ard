<template>
  <div class="live-strip">
    <div class="live-strip__inner">
      <ReviewPlate />
      <div class="live-strip__counters">
        <LiveVisitors />
        <LiveCheckouts />
      </div>
    </div>
  </div>
</template>

<style scoped>
.live-strip {
  position: sticky;
  top: var(--sticky-top);
  z-index: 50;
  min-height: 60px;
  background: rgba(255, 255, 255, 0.96);
  border-top: 8px solid var(--color-accent);
  border-bottom: 1px solid #f0f0f0;
  box-shadow: 0 10px 28px rgba(17, 23, 40, 0.12);
  backdrop-filter: blur(14px);
}

.live-strip__inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: min(var(--container-width), 100%);
  min-height: 52px;
  margin: auto;
  padding: 6px 8px;
}

.live-strip__counters {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}

@media (min-width: 640px) {
  .live-strip {
    min-height: 70px;
    border-top-width: 9px;
  }

  .live-strip__inner {
    min-height: 61px;
    padding: 8px 18px;
  }
}
</style>
