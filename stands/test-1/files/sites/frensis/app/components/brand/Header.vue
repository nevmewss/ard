<script setup lang="ts">
const { brand, footer } = useSiteConfig()
const cart = useCartStore()
const search = useSearchStore()
const { totals } = useCart()
const isMenuOpen = ref(false)
const isSearchOpen = ref(false)

const links = computed(() =>
  footer.catalog.map(link => ({ ...link, label: link.title[0] + link.title.slice(1).toLowerCase() }))
)

function toggleSearch() {
  isSearchOpen.value = !isSearchOpen.value
  if (!isSearchOpen.value) {
    search.reset()
  }
}
</script>

<template>
  <header class="makeup-header">
    <p class="makeup-header__strip">Відправка замовлень день в день</p>
    <PageContainer class="makeup-header-bar">
      <div class="makeup-header-bar-side">
        <button
          type="button"
          class="makeup-header-bar-side__button makeup-header-bar-side__button--burger"
          :aria-expanded="isMenuOpen"
          aria-label="Меню"
          @click="isMenuOpen = !isMenuOpen"
        >
          <svg
            viewBox="0 0 28 22"
            width="28"
            height="22"
            aria-hidden="true"
            focusable="false"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
          >
            <path d="M1 3h26M1 11h18M1 19h10" />
          </svg>
        </button>
        <button
          type="button"
          class="makeup-header-bar-side__button"
          aria-label="Пошук"
          :aria-expanded="isSearchOpen"
          @click="toggleSearch"
        >
          <svg
            viewBox="0 0 24 24"
            width="26"
            height="26"
            aria-hidden="true"
            focusable="false"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
          >
            <circle
              cx="10.5"
              cy="10.5"
              r="7"
            />
            <path d="m16 16 5.5 5.5" />
          </svg>
        </button>
      </div>
      <NuxtLink
        to="/"
        class="makeup-header-bar__logo"
        :aria-label="brand.name"
      >
        <span class="makeup-header-bar__name">{{ brand.name }}</span>
        <span class="makeup-header-bar__tagline">PERFUME FOR EVERYONE</span>
      </NuxtLink>
      <div class="makeup-header-bar-side makeup-header-bar-side--end">
        <button
          type="button"
          class="makeup-header-bar-side__button makeup-header-bar-side__button--cart"
          aria-label="Відкрити кошик"
          @click="cart.isOpen = true"
        >
          <svg
            viewBox="0 0 24 24"
            width="28"
            height="28"
            aria-hidden="true"
            focusable="false"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linejoin="round"
          >
            <path d="M5.5 8.5h13l-1 11.2a1 1 0 0 1-1 .8h-9a1 1 0 0 1-1-.8z" />
            <path
              d="M9 8.5V7a3 3 0 0 1 6 0v1.5"
              stroke-linecap="round"
            />
          </svg>
          <span
            v-if="totals.units"
            class="makeup-header-bar-side__count"
          >
            {{ totals.units }}
          </span>
        </button>
      </div>
    </PageContainer>
    <PageContainer
      v-if="isSearchOpen"
      class="makeup-header-search"
    >
      <SearchField />
    </PageContainer>
    <PageContainer :class="['makeup-header-menu', { open: isMenuOpen }]">
      <nav
        class="makeup-header-menu-list"
        aria-label="Розділи"
      >
        <NuxtLink
          v-for="link in links"
          :key="link.section"
          :to="{ path: '/', hash: `#${link.section}` }"
          class="makeup-header-menu-list__link"
          @click="isMenuOpen = false"
        >
          {{ link.label }}
        </NuxtLink>
      </nav>
    </PageContainer>
  </header>
</template>

<style scoped>
.makeup-header {
  border-bottom: 1px solid var(--color-line);
  background: var(--color-bg);
}

.makeup-header__strip {
  margin: 0;
  padding: 6px 16px;
  border-bottom: 1px solid var(--color-line);
  color: var(--color-text-muted);
  font-size: 12px;
  line-height: 1.2;
  text-align: center;
}

.makeup-header-bar {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  padding-top: 14px;
  padding-bottom: 14px;
}

.makeup-header-bar-side {
  display: flex;
  align-items: center;
  gap: 18px;
}

.makeup-header-bar-side--end {
  justify-content: flex-end;
}

.makeup-header-bar-side__button {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px;
  background: transparent;
  border: none;
  color: var(--color-text);
  cursor: pointer;
}

.makeup-header-bar-side__button:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.makeup-header-bar-side__count {
  position: absolute;
  top: -2px;
  right: -4px;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  background: var(--color-accent);
  border-radius: 9px;
  color: var(--color-inverse-text);
  font-size: 11px;
  font-weight: 700;
  line-height: 18px;
  text-align: center;
}

.makeup-header-bar__logo {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  color: var(--color-text);
  text-decoration: none;
}

.makeup-header-bar__name {
  font-size: 30px;
  font-weight: 800;
  letter-spacing: 0.04em;
  line-height: 1;
}

.makeup-header-bar__tagline {
  font-size: 8px;
  font-weight: 500;
  letter-spacing: 0.16em;
}

.makeup-header-search {
  padding-bottom: 14px;
}

.makeup-header-menu {
  display: none;
  padding-bottom: 14px;
}

.makeup-header-menu.open {
  display: block;
}

.makeup-header-menu-list {
  display: flex;
  flex-direction: column;
}

.makeup-header-menu-list__link {
  padding: 12px 0;
  border-top: 1px solid var(--color-line);
  color: var(--color-text);
  font-size: 16px;
  font-weight: 700;
  text-decoration: none;
}

@media (min-width: 960px) {
  .makeup-header__strip {
    padding: 16px 48px;
    font-size: 13px;
    text-align: left;
  }

  .makeup-header-bar {
    padding-top: 10px;
    padding-bottom: 10px;
  }

  .makeup-header-bar__name {
    font-size: 40px;
  }

  .makeup-header-bar-side__button--burger {
    display: none;
  }

  .makeup-header-menu,
  .makeup-header-menu.open {
    display: block;
    padding-bottom: 0;
  }

  .makeup-header-menu-list {
    flex-direction: row;
    justify-content: space-between;
  }

  .makeup-header-menu-list__link {
    padding: 14px 0;
    border-top: none;
    font-size: 15px;
  }
}
</style>
