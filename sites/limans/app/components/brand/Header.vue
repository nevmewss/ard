<script setup lang="ts">
import logo from '~/assets/images/logo-limans.svg'

const { brand } = useAppConfig()
const { text } = useSettings()
const { show: showCabinet, state: cabinet } = useCabinet()
const sections = await useSiteSections()
const tiles = await useCatalogTiles()
const collections = computed(() => [
  ...tiles.value.seasons,
  ...tiles.value.tastes,
  ...tiles.value.rows.flat().filter(tile => tile.key === 'unusual' || tile.key === 'sets'),
])
const phones = computed(() => [text('contacts.phone1'), text('contacts.phone2')].filter(Boolean))
</script>

<template>
  <header class="site-header">
    <div class="site-header-top">
      <PageContainer>
        <div class="site-header-top-row">
          <button
            type="button"
            class="site-header-top__cabinet"
            @click="showCabinet"
          >
            Особистий кабінет
          </button>
          <div class="site-header-top-phones">
            <a
              v-for="phone in phones"
              :key="phone"
              :href="`tel:${phone.replace(/\s/g, '')}`"
              class="site-header-top-phones__link"
            >
              <svg
                class="site-header-top-phones__icon"
                viewBox="0 0 24 24"
                aria-hidden="true"
                focusable="false"
              >
                <path
                  d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"
                />
              </svg>
              {{ phone }}
            </a>
          </div>
        </div>
      </PageContainer>
    </div>
    <div class="site-header-mid">
      <PageContainer>
        <div class="site-header-mid-row">
          <NuxtLink
            to="/"
            class="site-header-logo"
          >
            <img
              class="site-header-logo__picture"
              :src="logo"
              width="164"
              height="31"
              :alt="brand.name"
            />
          </NuxtLink>
          <p class="site-header-hours">Відправка замовлень кожен день до 19:00</p>
          <SearchField class="site-header__search" />
          <button
            type="button"
            class="site-header-cart"
            aria-label="Особистий кабінет"
            @click="showCabinet"
          >
            <span class="site-header-cart__icon">
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                focusable="false"
              >
                <circle
                  cx="12"
                  cy="8"
                  r="4"
                />
                <path d="M4 21a8 8 0 0 1 16 0" />
              </svg>
            </span>
            <span
              v-if="cabinet.buyer"
              class="site-header-cart__buyer"
            >
              {{ cabinet.buyer.name }}
              <br />
              {{ cabinet.buyer.phone }}
            </span>
            <span
              v-else
              class="site-header-cart__buyer"
            >
              Кабінет
            </span>
          </button>
        </div>
        <nav
          class="site-header-menu"
          aria-label="Категорії парфумів"
        >
          <NuxtLink
            v-for="item in sections"
            :key="item.section"
            :to="item.to"
            class="site-header-menu__link"
            active-class="active"
          >
            {{ item.title }}
          </NuxtLink>
        </nav>
        <nav
          v-if="collections.length"
          class="site-header-menu collections"
          aria-label="Підбірки ароматів"
        >
          <NuxtLink
            v-for="item in collections"
            :key="item.key"
            :to="item.to"
            class="site-header-menu__link"
            active-class="active"
          >
            {{ item.label }}
          </NuxtLink>
        </nav>
      </PageContainer>
    </div>
    <div class="site-header-extra">
      <PageContainer>
        <HeaderNotices />
        <div class="brand-header-actions">
          <PriceFilter class="brand-header-actions__price" />
          <SearchPicker kind="note" />
          <GenderPicker />
        </div>
      </PageContainer>
    </div>
  </header>
</template>

<style scoped>
.site-header {
  background: var(--color-bg);
}

.site-header-top {
  display: none;
  background: var(--lm-dark);
  color: #fff;
  font-size: 13px;
}

.site-header-top-row {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 40px;
}

.site-header-top__cabinet {
  display: none;
  padding: 0;
  background: none;
  border: 0;
  color: inherit;
  font-family: inherit;
  font-size: inherit;
  cursor: pointer;
}

.site-header-top__cabinet:hover,
.site-header-top-phones__link:hover {
  color: #fff;
}

.site-header-top-phones {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 2px 18px;
}

.site-header-top-phones__link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 0;
  color: inherit;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
}

.site-header-top-phones__icon {
  flex: none;
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.site-header-mid {
  border-bottom: 1px solid var(--color-line-strong);
}

.site-header-mid-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 20px 0 16px;
}

.site-header-logo {
  flex: none;
  display: block;
}

.site-header-logo__picture {
  display: block;
  width: 180px;
  height: auto;
}

.site-header-hours {
  order: 3;
  flex: 1 0 100%;
  margin: 0;
  color: var(--color-red-text);
  font-size: 11px;
  line-height: 1.3;
  text-align: center;
}

.site-header-mid-row .site-header__search {
  display: none;
}

.site-header-cart {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: 55%;
  padding: 5px 8px;
  background: var(--lm-orange);
  border: 0;
  border-radius: 10px;
  color: #fff;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}

.site-header-cart__buyer {
  min-width: 0;
  overflow: hidden;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.25;
  text-overflow: ellipsis;
  text-transform: uppercase;
  white-space: nowrap;
}

.site-header-cart__icon {
  position: relative;
  flex: none;
  display: block;
  width: 24px;
  height: 24px;
}

.site-header-cart__icon svg {
  display: block;
  width: 24px;
  height: 24px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.site-header-menu {
  display: none;
}

.site-header-extra {
  padding: 14px 0 10px;
  background: var(--color-bg);
}

.brand-header-actions {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: start;
  gap: 10px 8px;
  max-width: 760px;
  margin: 24px auto 0;
  scroll-margin-top: 10px;
}

.brand-header-actions :deep(.search-picker__toggle),
.brand-header-actions :deep(.price-filter__toggle),
.brand-header-actions :deep(.gender-picker__toggle) {
  width: 100%;
  min-height: 39px;
  padding: 5px 4px;
  background: #000;
  border: 0;
  border-radius: 0;
  color: #fff;
  font-family: Arial, sans-serif;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: -0.2px;
  line-height: 1.15;
  text-transform: uppercase;
}

/* the three panels open over the whole row, a third of the row is too narrow for them */
.brand-header-actions :deep(.search-picker),
.brand-header-actions :deep(.price-filter),
.brand-header-actions :deep(.gender-picker) {
  position: static;
}

.brand-header-actions :deep(.search-picker-panel),
.brand-header-actions :deep(.price-filter-panel),
.brand-header-actions :deep(.gender-picker-panel) {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  left: 0;
  z-index: 51;
  max-width: none;
  margin: 0;
}

@media (min-width: 960px) {
  .site-header-top {
    display: block;
  }

  .site-header-top-row {
    justify-content: space-between;
  }

  .site-header-top__cabinet {
    display: block;
  }

  .site-header-top-phones {
    justify-content: flex-end;
  }

  .site-header-mid-row {
    flex-wrap: nowrap;
    gap: 28px;
    padding: 18px 0 14px;
  }

  .site-header-logo__picture {
    width: 210px;
  }

  .site-header-hours {
    order: 0;
    flex: 0 1 auto;
  }

  .site-header-mid-row .site-header__search {
    display: flex;
    flex: 1 1 auto;
    min-width: 0;
  }

  .site-header-cart {
    gap: 12px;
    max-width: none;
    min-width: 170px;
    min-height: 50px;
    padding: 8px 18px;
    border-radius: 6px;
    transition: background 0.2s ease;
  }

  .site-header-cart:hover {
    background: #333;
  }

  .site-header-menu {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 26px;
    padding: 0 0 12px;
  }

  .site-header-menu__link {
    padding: 6px 0;
    border-bottom: 2px solid transparent;
    color: var(--color-text);
    font-size: 15px;
    font-weight: 600;
    text-decoration: none;
    transition:
      color 0.15s ease,
      border-color 0.15s ease;
  }

  .site-header-menu.collections {
    margin-top: -8px;
  }

  .site-header-menu.collections .site-header-menu__link {
    font-weight: 800;
  }

  .site-header-menu__link:hover {
    color: var(--lm-orange);
  }

  .site-header-menu__link.active {
    border-bottom-color: var(--lm-orange);
  }

  .brand-header-actions {
    max-width: 560px;
    margin-right: 0;
  }
}
</style>
