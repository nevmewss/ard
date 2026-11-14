<script setup lang="ts">
import logo from '~/assets/images/logo-limans.svg'
const { show: showCabinet, state: cabinet } = useCabinet()
const cart = useCartStore()
const route = useRoute()
const tiles = await useCatalogTiles()
const menuGroups = computed(() =>
  [
    { title: 'Бажаєте обрати парфуми на сезон?', items: tiles.value.seasons },
    { title: 'Бажаєте обрати на свій смак?', items: tiles.value.tastes },
  ].filter(group => group.items.length > 0)
)
const count = useCartCount()

const root = useTemplateRef('root')
const searchField = useTemplateRef<{ focus: () => void }>('searchField')
const isMenuOpen = ref(false)
const isSearchOpen = ref(false)
trackOpenWindow(computed(() => isMenuOpen.value || isSearchOpen.value))
const lift = ref(0)
let isSearchFocused = false
let scrollBeforeFocus: number | null = null
let observer: ResizeObserver | undefined

// iOS scrolls the page to a focused field even when the field sits in a fixed bar
function rememberScroll() {
  scrollBeforeFocus = window.scrollY
}

function restoreScroll() {
  if (scrollBeforeFocus === null) {
    return
  }
  const top = scrollBeforeFocus
  scrollBeforeFocus = null
  requestAnimationFrame(() => window.scrollTo({ top, behavior: 'instant' }))
}

// the iOS keyboard covers the fixed bar instead of shrinking the window
function applyLift() {
  const viewport = window.visualViewport
  const bottom = root.value!.getBoundingClientRect().bottom
  lift.value =
    viewport && isSearchFocused
      ? Math.max(0, Math.round(lift.value + bottom - (viewport.offsetTop + viewport.height)))
      : 0
}

// Safari moves the visible area over several frames after the keyboard opens
function planLift() {
  let frames = 0
  const step = () => {
    applyLift()
    frames += 1
    if (frames < 4) {
      requestAnimationFrame(step)
    }
  }
  requestAnimationFrame(step)
  setTimeout(applyLift, 400)
  setTimeout(applyLift, 1000)
}

function onFocus() {
  isSearchFocused = true
  restoreScroll()
  planLift()
}

function onBlur() {
  isSearchFocused = false
  planLift()
}

async function toggleSearch() {
  isSearchOpen.value = !isSearchOpen.value
  if (isSearchOpen.value) {
    isMenuOpen.value = false
    rememberScroll()
    await nextTick()
    searchField.value?.focus()
  }
}

function toggleMenu() {
  isMenuOpen.value = !isMenuOpen.value
  if (isMenuOpen.value) {
    isSearchOpen.value = false
  }
}

function closeMenu() {
  isMenuOpen.value = false
}

function openCart() {
  isMenuOpen.value = false
  cart.isOpen = true
}

function openCabinet() {
  isMenuOpen.value = false
  showCabinet()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    closeMenu()
  }
}

watch(isMenuOpen, opened => {
  document.documentElement.style.overflow = opened ? 'hidden' : ''
})
watch(() => route.fullPath, closeMenu)

onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    const height = Math.round(entry!.borderBoxSize[0]!.blockSize)
    document.documentElement.style.setProperty('--bottom-menu-height', `${height}px`)
  })
  observer.observe(root.value!)
  window.visualViewport?.addEventListener('resize', planLift)
  window.visualViewport?.addEventListener('scroll', planLift)
  window.addEventListener('resize', planLift)
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  window.visualViewport?.removeEventListener('resize', planLift)
  window.visualViewport?.removeEventListener('scroll', planLift)
  window.removeEventListener('resize', planLift)
  window.removeEventListener('keydown', onKeydown)
  document.documentElement.style.overflow = ''
})
</script>

<template>
  <div class="mobile-bar-wrap">
    <nav
      ref="root"
      class="mobile-bar"
      :style="lift ? { transform: `translate3d(0, -${lift}px, 0)` } : undefined"
      aria-label="Нижня панель"
    >
      <SearchField
        v-if="isSearchOpen"
        ref="searchField"
        class="mobile-bar__search"
        @press="rememberScroll"
        @focus="onFocus"
        @blur="onBlur"
      />
      <div class="mobile-bar-items">
        <button
          type="button"
          :class="['mobile-bar-item', { active: isMenuOpen }]"
          :aria-expanded="isMenuOpen"
          @click="toggleMenu"
        >
          <svg
            class="mobile-bar-item__icon"
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M3 6h18M3 12h18M3 18h18" />
          </svg>
          <span class="mobile-bar-item__catalog">КАТАЛОГ</span>
        </button>
        <button
          type="button"
          :class="['mobile-bar-item', { active: isSearchOpen }]"
          :aria-expanded="isSearchOpen"
          @click="toggleSearch"
        >
          <svg
            class="mobile-bar-item__icon"
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
          >
            <circle
              cx="11"
              cy="11"
              r="7"
            />
            <path d="m20 20-3.6-3.6" />
          </svg>
          <span>Пошук</span>
        </button>
        <button
          type="button"
          class="mobile-bar-item"
          @click="openCart"
        >
          <span class="mobile-bar-item__cart">
            <svg
              class="mobile-bar-item__icon"
              viewBox="0 0 24 24"
              aria-hidden="true"
              focusable="false"
            >
              <circle
                cx="9"
                cy="21"
                r="1"
              />
              <circle
                cx="20"
                cy="21"
                r="1"
              />
              <path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6" />
            </svg>
            <span
              v-if="count"
              class="mobile-bar-item__count"
            >
              {{ count }}
            </span>
          </span>
          <span>Кошик</span>
        </button>
        <button
          type="button"
          class="mobile-bar-item"
          aria-label="Особистий кабінет"
          @click="openCabinet"
        >
          <svg
            class="mobile-bar-item__icon"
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
          <span>Кабінет</span>
          <span
            v-if="cabinet.buyer?.game"
            class="mobile-bar-item__gift"
          >
            У ВАС Є ПОДАРУНОК
          </span>
          <span
            v-if="cabinet.buyer"
            class="mobile-bar-item__buyer"
          >
            {{ cabinet.buyer.name }}
            <br />
            {{ cabinet.buyer.phone }}
          </span>
        </button>
      </div>
    </nav>
    <div
      :class="['mobile-menu-overlay', { active: isMenuOpen }]"
      @click="closeMenu"
    />
    <aside
      :class="['mobile-menu', { active: isMenuOpen }]"
      aria-label="Меню"
      :aria-hidden="!isMenuOpen"
      :inert="!isMenuOpen"
    >
      <div class="mobile-menu-header">
        <img
          class="mobile-menu-header__logo"
          :src="logo"
          width="118"
          height="22"
          alt="LIMANS"
        />
        <div class="mobile-menu-header-row">
          <h3 class="mobile-menu-header__title">КАТАЛОГ</h3>
          <button
            type="button"
            class="mobile-menu-header__close"
            aria-label="Закрити меню"
            @click="closeMenu"
          >
            ×
          </button>
        </div>
      </div>
      <div
        v-for="(row, index) in tiles.rows"
        :key="index"
        class="mobile-menu-grid"
      >
        <NuxtLink
          v-for="item in row"
          :key="item.key"
          :to="item.to"
          :class="['mobile-menu-tile', { highlight: item.key === 'sets' }]"
          @click="closeMenu"
        >
          <img
            class="mobile-menu-tile__picture"
            :src="item.image"
            width="200"
            height="200"
            :alt="item.label"
          />
          <span class="mobile-menu-tile__text">
            <span class="mobile-menu-tile__label">{{ item.label }}</span>
            <span
              v-if="item.priceText"
              class="mobile-menu-tile__price"
            >
              {{ item.priceText }}
            </span>
          </span>
        </NuxtLink>
      </div>
      <div
        v-for="group in menuGroups"
        :key="group.title"
        class="mobile-menu-section"
      >
        <p class="mobile-menu-section__title">{{ group.title }}</p>
        <div class="mobile-menu-grid mobile-menu-grid--group">
          <NuxtLink
            v-for="item in group.items"
            :key="item.key"
            :to="item.to"
            class="mobile-menu-tile"
            @click="closeMenu"
          >
            <img
              class="mobile-menu-tile__picture"
              :src="item.image"
              width="200"
              height="200"
              :alt="item.label"
            />
            <span class="mobile-menu-tile__text">
              <span class="mobile-menu-tile__label">{{ item.label }}</span>
              <span
                v-if="item.priceText"
                class="mobile-menu-tile__price"
              >
                {{ item.priceText }}
              </span>
            </span>
          </NuxtLink>
        </div>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.mobile-bar {
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 60;
  padding-bottom: env(safe-area-inset-bottom, 0px);
  background: var(--color-bg);
  box-shadow: 0 -2px 10px rgba(0, 0, 0, 0.1);
}

.mobile-bar__search {
  position: absolute;
  right: 8px;
  bottom: calc(100% + 8px);
  left: 8px;
  max-width: 560px;
  margin: 0 auto;
}

.mobile-bar-items {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
  max-width: 560px;
  margin: 0 auto;
  padding: 5px 4px;
}

.mobile-bar-item {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 56px;
  padding: 6px 2px;
  background: none;
  border: 1px solid #555;
  color: #666;
  font-family: inherit;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.1;
  text-decoration: none;
  cursor: pointer;
  transition: color 0.2s ease;
}

.mobile-bar-item:hover,
.mobile-bar-item.active {
  color: var(--color-text);
}

.mobile-bar-item__catalog {
  color: #000;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.02em;
}

.mobile-bar-item__icon {
  display: block;
  width: 24px;
  height: 24px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.mobile-bar-item__cart {
  position: relative;
  display: block;
}

.mobile-bar-item__count {
  position: absolute;
  top: -6px;
  right: -9px;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  background: var(--lm-orange);
  border: 2px solid #fff;
  border-radius: 999px;
  color: #fff;
  font-size: 9px;
  font-weight: 700;
  line-height: 1;
  box-sizing: content-box;
}

.mobile-bar-item__gift {
  margin-top: -2px;
  color: #000;
  font-size: 7.5px;
  font-weight: 700;
  letter-spacing: -0.2px;
  white-space: nowrap;
  animation: mobile-bar-gift-blink 1.4s ease-in-out infinite;
}

.mobile-bar-item__buyer {
  max-width: 100%;
  overflow: hidden;
  color: #333;
  font-size: 8px;
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@keyframes mobile-bar-gift-blink {
  50% {
    opacity: 0.35;
  }
}

@media (prefers-reduced-motion: reduce) {
  .mobile-bar-item__gift {
    animation: none;
  }
}

.mobile-menu-overlay {
  position: fixed;
  inset: 0;
  z-index: 79;
  background: var(--color-backdrop);
  opacity: 0;
  visibility: hidden;
  transition:
    opacity 0.3s ease,
    visibility 0.3s;
}

.mobile-menu-overlay.active {
  opacity: 1;
  visibility: visible;
}

.mobile-menu {
  position: fixed;
  top: 0;
  bottom: 0;
  left: 0;
  z-index: 80;
  width: min(100%, 440px);
  overflow-y: auto;
  padding-bottom: env(safe-area-inset-bottom, 0px);
  background: var(--color-bg);
  transform: translateX(-100%);
  visibility: hidden;
  transition:
    transform 0.3s ease,
    visibility 0.3s;
}

.mobile-menu.active {
  transform: translateX(0);
  visibility: visible;
}

.mobile-menu-header {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 18px 14px 12px;
  background: var(--color-bg);
  border-bottom: 1px solid var(--color-line);
}

.mobile-menu-header__logo {
  display: block;
  width: 118px;
  height: auto;
}

.mobile-menu-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 36px;
}

.mobile-menu-header__title {
  margin: 0;
  color: var(--color-red-text);
  font-size: 22px;
  font-weight: 800;
}

.mobile-menu-header__close {
  width: 37px;
  height: 37px;
  padding: 0 0 3px;
  background: var(--color-bg-soft);
  border: 0;
  border-radius: 50%;
  color: var(--color-text);
  font-family: inherit;
  font-size: 26px;
  line-height: 1;
  cursor: pointer;
}

.mobile-menu-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 9px;
  padding: 14px 14px 0;
}

.mobile-menu-grid + .mobile-menu-grid {
  padding: 9px 14px 14px;
}

.mobile-menu-grid--group {
  grid-template-columns: repeat(auto-fill, 72px);
  padding: 0;
}

.mobile-menu-tile {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  border-radius: 6px;
  color: #000;
  text-decoration: none;
}

.mobile-menu-tile.highlight {
  border: 2px solid var(--color-red-text);
  box-shadow: 0 0 10px color-mix(in srgb, var(--color-red-text) 40%, transparent);
  color: var(--color-red-text);
}

.mobile-menu-tile__picture {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 1;
  object-fit: cover;
}

.mobile-menu-tile__text {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 40px;
  padding: 4px 2px;
  border-top: 1px solid var(--color-line);
  text-align: center;
}

.mobile-menu-tile__label {
  font-size: 12px;
  line-height: 1.2;
}

.mobile-menu-tile__price {
  color: var(--color-red-text);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.2;
}

.mobile-menu-section {
  padding: 12px 14px 10px;
  border-top: 1px solid var(--color-line);
}

.mobile-menu-section__title {
  margin: 0 0 10px;
  color: #222;
  font-size: 15px;
}

@media (min-width: 960px) {
  .mobile-bar-wrap {
    display: none;
  }
}
</style>
