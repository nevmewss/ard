<script setup lang="ts">
import { helpBasics, helpTopics } from '~/lib/help'

const session = useSessionStore()
const router = useRouter()
const topics = computed(() => helpTopics.filter(topic => session.account?.isOwner || !topic.ownersOnly))
const tocItems = computed(() => [
  { id: 'basics', title: 'Главное' },
  ...topics.value.map(topic => ({ id: topic.id, title: topic.title })),
])
const activeId = ref('basics')
const endMark = useTemplateRef('endMark')

let pinnedId = ''

function scrollToTopic(id: string) {
  pinnedId = id
  activeId.value = id
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function openTopic(id: string) {
  void router.push({ path: '/help', hash: `#${id}` })
}

// afterEach also fires for a repeated navigation to the same hash, a route watcher does not
const stopHook = router.afterEach(to => {
  if (to.path === '/help' && to.hash) {
    void nextTick(() => scrollToTopic(to.hash.slice(1)))
  }
})

const inZone = new Set<string>()
let atBottom = false

// a topic near the page end never reaches the zone, so a clicked one stays active until the user scrolls
function releasePin() {
  pinnedId = ''
}

function updateActive() {
  if (pinnedId) {
    return
  }
  const ids = tocItems.value.map(item => item.id)
  const last = ids.findLast(id => inZone.has(id))
  if (atBottom) {
    activeId.value = ids[ids.length - 1]!
  } else if (last) {
    activeId.value = last
  }
}

let zoneObserver: IntersectionObserver | undefined
let endObserver: IntersectionObserver | undefined

onMounted(() => {
  window.addEventListener('wheel', releasePin, { passive: true })
  window.addEventListener('touchmove', releasePin, { passive: true })
  window.addEventListener('keydown', releasePin)
  zoneObserver = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          inZone.add(entry.target.id)
        } else {
          inZone.delete(entry.target.id)
        }
      }
      updateActive()
    },
    { rootMargin: '0px 0px -75% 0px' }
  )
  for (const item of tocItems.value) {
    const element = document.getElementById(item.id)
    if (element) {
      zoneObserver.observe(element)
    }
  }
  endObserver = new IntersectionObserver(([entry]) => {
    atBottom = Boolean(entry?.isIntersecting)
    updateActive()
  })
  if (endMark.value) {
    endObserver.observe(endMark.value)
  }
  if (router.currentRoute.value.hash) {
    scrollToTopic(router.currentRoute.value.hash.slice(1))
  }
})

onBeforeUnmount(() => {
  stopHook()
  window.removeEventListener('wheel', releasePin)
  window.removeEventListener('touchmove', releasePin)
  window.removeEventListener('keydown', releasePin)
  zoneObserver?.disconnect()
  endObserver?.disconnect()
})
</script>

<template>
  <AdminPanel title="Помощь">
    <div class="help-layout">
      <div class="help-page">
        <section
          id="basics"
          class="help-page__basics"
        >
          <h2 class="help-page__title">Главное</h2>
          <HelpPoints
            :points="helpBasics"
            class="help-page__list"
          />
        </section>
        <section
          v-for="section in topics"
          :id="section.id"
          :key="section.id"
          class="help-page__section"
        >
          <div class="help-page__head">
            <h2 class="help-page__title">{{ section.title }}</h2>
            <span
              v-if="section.ownersOnly"
              class="help-page__note"
            >
              только владельцы
            </span>
            <UButton
              v-if="section.to"
              :to="section.to"
              label="Открыть"
              color="neutral"
              variant="ghost"
              size="sm"
              trailing-icon="i-lucide-chevron-right"
              class="help-page__open"
            />
          </div>
          <HelpPoints
            :points="section.points"
            class="help-page__list"
          />
        </section>
        <div ref="endMark" />
      </div>
      <nav
        class="help-toc"
        aria-label="Темы помощи"
      >
        <a
          v-for="item in tocItems"
          :key="item.id"
          :href="`#${item.id}`"
          class="help-toc__item"
          :class="{ active: item.id === activeId }"
          :aria-current="item.id === activeId ? 'true' : undefined"
          @click.prevent="openTopic(item.id)"
        >
          {{ item.title }}
        </a>
      </nav>
    </div>
  </AdminPanel>
</template>

<style scoped>
.help-layout {
  display: flex;
  align-items: flex-start;
  gap: 48px;
}

.help-page {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  max-width: 760px;
}

.help-page__basics,
.help-page__section {
  scroll-margin-top: 16px;
}

.help-toc {
  position: sticky;
  top: 0;
  display: flex;
  flex-direction: column;
  width: 200px;
  flex-shrink: 0;
  border-left: 1px solid var(--ui-border);
}

.help-toc__item {
  padding: 6px 14px;
  margin-left: -1px;
  border-left: 2px solid transparent;
  color: var(--ui-text-muted);
  font-size: 14px;
  text-align: left;
  cursor: pointer;
}

.help-toc__item:hover {
  color: var(--ui-text-highlighted);
}

.help-toc__item.active {
  border-left-color: var(--admin-accent);
  color: var(--ui-text-highlighted);
  font-weight: 600;
}

@media (max-width: 1100px) {
  .help-toc {
    display: none;
  }
}

.help-page__basics {
  padding: 20px 24px;
  border-radius: calc(var(--ui-radius) * 3);
  background: var(--ui-bg-muted);
}

.help-page__section {
  padding: 24px 0;
  border-bottom: 1px solid var(--ui-border);
}

.help-page__head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.help-page__title {
  color: var(--ui-text-highlighted);
  font-size: 17px;
  font-weight: 600;
}

.help-page__note {
  color: var(--ui-text-muted);
  font-size: 13px;
}

.help-page__open {
  margin-left: auto;
}

.help-page__list {
  margin-top: 12px;
}
</style>
