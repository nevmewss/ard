<template>
  <HeaderBar>
    <div class="brand-header-top">
      <NuxtLink
        to="/"
        class="brand-header-top__brand"
        aria-label="Lux Parfum — на головну"
      >
        LUX-PARFUM
      </NuxtLink>
      <HeaderAddresses />
    </div>
    <div class="brand-header-actions">
      <SearchPicker
        kind="brand"
        pinned
      />
      <div class="brand-header-sale">
        <button
          type="button"
          class="brand-header-sale__button"
          @click="navigateTo('/catalog/super')"
        >
          СУПЕР ЗНИЖКА
        </button>
        <SuperSaleTimer />
      </div>
    </div>
    <SuperSaleTimer floating />
  </HeaderBar>
</template>

<style scoped>
.brand-header-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 10px;
  min-height: 78px;
  padding: 18px 0 10px;
}

.brand-header-top__brand {
  position: relative;
  display: inline-block;
  flex: none;
  color: #0c0c0c;
  font-size: 29px;
  font-weight: 950;
  letter-spacing: -0.045em;
  line-height: 1;
  text-decoration: none;
  text-shadow: 0 4px 18px rgba(17, 23, 40, 0.08);
}

.brand-header-top__brand::after {
  display: block;
  width: 42%;
  height: 4px;
  margin-top: 6px;
  background: linear-gradient(90deg, var(--color-accent), var(--color-secondary));
  border-radius: 99px;
  content: '';
}

.brand-header-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 14px;
  max-width: 760px;
  margin: 14px auto 0;
  padding: 10px 0 24px;
}

.brand-header-sale {
  display: grid;
  gap: 4px;
}

.brand-header-sale__button {
  position: relative;
  width: 100%;
  min-height: 50px;
  padding: 8px 7px;
  overflow: hidden;
  background: var(--color-accent);
  border: 1px solid transparent;
  border-radius: 7px;
  box-shadow: 0 10px 24px rgba(20, 25, 70, 0.18);
  color: #fff;
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.02em;
  cursor: pointer;
  transition:
    transform 0.18s ease,
    box-shadow 0.18s ease,
    filter 0.18s ease,
    background 0.18s ease;
}

.brand-header-sale__button::before {
  position: absolute;
  inset: 0;
  background: linear-gradient(115deg, transparent 20%, rgba(255, 255, 255, 0.22) 48%, transparent 72%);
  content: '';
  transform: translateX(-120%);
  transition: transform 0.55s ease;
}

.brand-header-sale__button:hover::before {
  transform: translateX(120%);
}

.brand-header-sale__button:hover,
.brand-header-sale__button:focus-visible,
.brand-header-sale__button:active {
  background: #b90f28;
  border-color: #b90f28;
  box-shadow: 0 14px 28px rgba(223, 23, 50, 0.3);
  filter: brightness(1.06);
  transform: translateY(-2px);
}

@media (min-width: 640px) {
  .brand-header-top {
    flex-wrap: nowrap;
    gap: 22px;
    min-height: 94px;
    padding: 22px 0 14px;
  }

  .brand-header-top__brand {
    font-size: clamp(28px, 5vw, 48px);
  }

  .brand-header-top__brand::after {
    height: 5px;
    margin-top: 8px;
  }

  .brand-header-actions {
    gap: 24px;
    padding-bottom: 28px;
  }

  .brand-header-sale__button {
    min-height: 56px;
    padding: 10px 12px;
    font-size: 14px;
  }
}
</style>
