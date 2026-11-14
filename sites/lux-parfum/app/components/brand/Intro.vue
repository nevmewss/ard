<template>
  <section
    class="guarantee"
    aria-label="Переваги LUX-PARFUM"
  >
    <div class="guarantee__inner">
      <p class="guarantee__text">Якщо аромат вам не підійде, ми повернемо вам гроші.</p>
    </div>
  </section>
</template>

<style scoped>
.guarantee {
  margin-inline: calc(50% - 50vw);
  padding: 11px 0 13px;
  background: linear-gradient(135deg, #fff 0%, #fff7f8 100%);
  border-top: 1px solid #f1d9df;
  border-bottom: 1px solid #f1d9df;
}

.guarantee__inner {
  max-width: 1136px;
  margin: 0 auto;
  padding: 0 8px;
}

.guarantee__text {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 8px;
  padding: 9px 10px;
  background: #fff;
  border: 1px solid var(--color-accent);
  border-radius: 12px;
  box-shadow: 0 5px 18px rgba(223, 23, 50, 0.08);
  color: #111;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.35;
}

.guarantee__text::before {
  display: grid;
  flex: 0 0 23px;
  place-items: center;
  height: 23px;
  background: var(--color-accent);
  border-radius: 50%;
  color: #fff;
  font-size: 16px;
  content: '✓';
}

@media (min-width: 640px) {
  .guarantee {
    padding: 16px 0 18px;
  }

  .guarantee__inner {
    padding: 0 16px;
  }

  .guarantee__text {
    margin-bottom: 10px;
    padding: 11px 13px;
    font-size: 15px;
    line-height: inherit;
  }

  .guarantee__text::before {
    flex-basis: 26px;
    height: 26px;
  }
}
</style>
