<script setup lang="ts">
import { MENU_FROM_KEYS } from '@limans/domain/site-settings'

const { bottomMenu, search } = useSiteConfig()
const { text } = useSettings()
const { show: showCabinet, state: cabinet } = useCabinet()
const catalogMenu = await useCatalog('bottom-menu-sections', ({ sections, menu }) => ({
  slugs: sections.map(section => section.slug),
  menu,
}))
const markers = ['women', 'men', 'unisex'] as const
const sections = computed(() => {
  // a site whose sections are switched in the admin takes its tiles from the catalog, in the order of the admin
  const menu = catalogMenu.value?.menu
  if (menu) {
    return menu.map(item => ({
      section: item.section,
      title: item.title,
      volume: item.volume,
      marker: markers.find(marker => marker === item.section),
      from: item.note,
    }))
  }
  return bottomMenu.sections
    .filter(item => catalogMenu.value?.slugs.includes(item.section))
    .map(item => {
      const key = MENU_FROM_KEYS[item.section]
      return { ...item, from: key ? text(key) : '' }
    })
})

const root = useTemplateRef('root')
const panelField = useTemplateRef('panelField')
const isPanelOpen = ref(false)
const lift = ref(0)
let isSearchFocused = false
let scrollBeforeFocus: number | null = null
let observer: ResizeObserver | undefined

// iOS scrolls the page to a focused field even when the field sits in a fixed menu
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

// the iOS keyboard covers the fixed menu instead of shrinking the window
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

async function togglePanel() {
  isPanelOpen.value = !isPanelOpen.value
  if (isPanelOpen.value) {
    rememberScroll()
    await nextTick()
    panelField.value?.focus()
  }
}

onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    const height = Math.round(entry!.borderBoxSize[0]!.blockSize)
    document.documentElement.style.setProperty('--bottom-menu-height', `${height}px`)
  })
  observer.observe(root.value!)
  window.visualViewport?.addEventListener('resize', planLift)
  window.visualViewport?.addEventListener('scroll', planLift)
  window.addEventListener('resize', planLift)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  window.visualViewport?.removeEventListener('resize', planLift)
  window.visualViewport?.removeEventListener('scroll', planLift)
  window.removeEventListener('resize', planLift)
})
</script>

<template>
  <nav
    ref="root"
    class="bottom-menu"
    :style="lift ? { transform: `translate3d(0, -${lift}px, 0)` } : undefined"
    :aria-label="search.place === 'site' ? 'Категорії парфумів' : 'Пошук і категорії парфумів'"
  >
    <SearchField
      v-if="search.place === 'bottomMenu'"
      class="bottom-menu__search"
      @press="rememberScroll"
      @focus="onFocus"
      @blur="onBlur"
    />
    <SearchField
      v-if="isPanelOpen"
      ref="panelField"
      class="bottom-menu__panel"
      @press="rememberScroll"
      @focus="onFocus"
      @blur="onBlur"
    />
    <div class="bottom-menu-sections">
      <NuxtLink
        v-for="item in sections"
        :key="item.section"
        :to="`/catalog/${item.section}#catalog`"
        :class="['bottom-menu-sections-link', item.marker]"
        active-class="active"
      >
        <span class="bottom-menu-sections-link__line">{{ item.title }}</span>
        <span class="bottom-menu-sections-link__line">{{ item.volume }}</span>
        <span
          v-if="item.from"
          class="bottom-menu-sections-link__from"
        >
          {{ item.from }}
        </span>
      </NuxtLink>
      <button
        v-if="search.place === 'bottomMenuPanel'"
        type="button"
        class="bottom-menu-sections-link search"
        :aria-expanded="isPanelOpen"
        @click="togglePanel"
      >
        <span class="bottom-menu-sections-link__line">{{ search.toggleLines[0] }}</span>
        <span class="bottom-menu-sections-link__line">{{ search.toggleLines[1] }}</span>
        <span
          class="bottom-menu-sections-link__glyph"
          aria-hidden="true"
        >
          ⌕
        </span>
      </button>
      <button
        type="button"
        :class="['bottom-menu-sections-link cabinet', { buyer: cabinet.buyer }]"
        aria-label="Особистий кабінет"
        @click="showCabinet"
      >
        <CabinetBuyer />
        <CabinetIcon class="bottom-menu-sections-link__cabinet-icon" />
        <span class="bottom-menu-sections-link__line">Кабінет</span>
        <span
          v-if="cabinet.buyer?.game"
          class="bottom-menu-sections-link__gift"
        >
          У вас є подарунок
        </span>
      </button>
    </div>
  </nav>
</template>

<style scoped>
.bottom-menu {
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 60;
  padding-bottom: env(safe-area-inset-bottom, 0px);
  background: var(--color-bg);
  border-top: 1px solid var(--color-text);
  box-shadow: var(--shadow-docked);
}

.bottom-menu__search {
  width: calc(100% - 16px);
  max-width: var(--container-width);
  margin: 6px auto;
}

.bottom-menu__panel {
  position: absolute;
  bottom: calc(100% + 6px);
  left: 50%;
  width: min(760px, calc(100% - 18px));
  transform: translateX(-50%);
}

.bottom-menu-sections {
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  grid-auto-flow: column;
  gap: var(--section-gap);
  max-width: var(--container-width);
  margin: 0 auto;
  padding: 0 var(--section-gap) var(--section-gap);
}

.bottom-menu-sections-link {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-height: 72px;
  padding: 9px 2px;
  background: var(--color-bg);
  border-right: 1px solid var(--color-section-divider);
  box-shadow: inset 0 0 0 1px var(--color-section-tile-line);
  color: var(--color-text);
  font-size: 12.5px;
  font-weight: 700;
  line-height: 1.12;
  text-align: center;
  text-decoration: none;
  transition:
    color 0.15s ease,
    background 0.15s ease;
}

.bottom-menu-sections-link:last-child {
  border-right: none;
}

.bottom-menu-sections-link:hover,
.bottom-menu-sections-link:focus-visible {
  background: color-mix(in srgb, var(--color-bg-soft) 40%, var(--color-bg));
}

.bottom-menu-sections-link:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: -2px;
}

.bottom-menu-sections-link.active {
  color: var(--color-accent);
  font-weight: 800;
}

.bottom-menu-sections-link.active::after {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  height: 4px;
  background: var(--color-accent);
  content: '';
}

.bottom-menu-sections-link.search {
  background: var(--color-accent);
  border: 0;
  color: var(--color-inverse-text);
  font-family: inherit;
  cursor: pointer;
}

.bottom-menu-sections-link.cabinet {
  border: 0;
  color: var(--color-accent);
  font-family: inherit;
  cursor: pointer;
}

.bottom-menu-sections-link__cabinet-icon {
  flex: 0 0 22px;
  margin-bottom: 2px;
}

.bottom-menu-sections-link.cabinet {
  outline: 1.5px solid var(--color-text);
  outline-offset: -3px;
}

/* the tile takes its width from the menu grid, so the phone and the gift line never push the menu past the screen */
.bottom-menu-sections-link.cabinet.buyer {
  container-type: inline-size;
}

.bottom-menu-sections-link__gift {
  margin-top: 1px;
  color: #e5242a;
  font-size: min(8.5px, 15cqi);
  font-weight: 700;
  letter-spacing: -0.2px;
  line-height: 1.1;
  animation: bottom-menu-gift-blink 1.4s ease-in-out infinite;
}

@keyframes bottom-menu-gift-blink {
  50% {
    opacity: 0.35;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bottom-menu-sections-link__gift {
    animation: none;
  }
}

.bottom-menu-sections-link__from {
  color: #e5242a;
  font-size: 10.5px;
  font-weight: 700;
  white-space: nowrap;
}

.bottom-menu-sections-link__glyph {
  display: block;
  margin-top: 2px;
  font-size: 28px;
  line-height: 0.65;
}

.bottom-menu-sections-link.women::before,
.bottom-menu-sections-link.men::before,
.bottom-menu-sections-link.unisex::before {
  position: absolute;
  top: 8px;
  left: 50%;
  width: 8px;
  height: 8px;
  margin-left: -4px;
  border-radius: 50%;
  content: '';
}

.bottom-menu-sections-link.women::before {
  background: var(--color-marker-women);
}

.bottom-menu-sections-link.men::before {
  background: var(--color-marker-men);
}

.bottom-menu-sections-link.unisex::before {
  background: var(--color-marker-unisex);
}

@media (min-width: 520px) {
  .bottom-menu-sections-link {
    min-height: 77px;
    padding: 10px 4px;
    font-size: 13px;
  }
}

@media (min-width: 960px) {
  .bottom-menu {
    padding-bottom: 0;
  }

  .bottom-menu-sections-link {
    min-height: 84px;
    padding: 12px 6px;
    font-size: 14px;
  }
}
</style>
