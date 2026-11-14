<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'

const sections: (NavigationMenuItem & { to: string })[] = [
  { label: 'Товары', icon: 'i-lucide-package', to: '/products' },
  { label: 'Заказы', icon: 'i-lucide-shopping-bag', to: '/orders' },
  { label: 'Заявки', icon: 'i-lucide-message-square', to: '/leads' },
  { label: 'Статистика', icon: 'i-lucide-chart-line', to: '/stats' },
  { label: 'PWA', icon: 'i-lucide-smartphone', to: '/pwa' },
  { label: 'Настройки', icon: 'i-lucide-sliders-horizontal', to: '/settings' },
  { label: 'Особенности', icon: 'i-lucide-sparkles', to: '/features' },
  { label: 'Хиты', icon: 'i-lucide-star', to: '/hits' },
  { label: 'Аккаунты', icon: 'i-lucide-users', to: '/accounts' },
  { label: 'Журнал', icon: 'i-lucide-scroll-text', to: '/journal' },
  { label: 'Помощь', icon: 'i-lucide-circle-help', to: '/help' },
]

const session = useSessionStore()
const isNarrow = useIsNarrow()
const feedbackOpen = ref(false)

const isBuyer = session.account?.isBuyer === true

// a buyer gets the site list with the settings, the sites route is closed to him
if (!isBuyer) {
  await useSites().load()
}

const visibleSections = computed(() =>
  isBuyer
    ? sections.filter(section => section.to === buyerPath)
    : sections.filter(section => session.account?.isOwner || !ownerOnlyPaths.includes(section.to))
)
</script>

<template>
  <UDashboardGroup class="default-layout">
    <UDashboardSidebar
      collapsible
      class="admin-sidebar"
      :ui="{ footer: 'flex-col items-stretch gap-3 py-3' }"
    >
      <template #header="{ collapsed }">
        <span
          v-if="!collapsed"
          class="default-layout__brand"
        >
          LIMANS
          <span class="default-layout__brand-note">Админка</span>
        </span>
      </template>
      <template #default="{ collapsed }">
        <SiteFilter
          v-if="isNarrow && !isBuyer"
          wide
          class="default-layout__sites"
        />
        <UNavigationMenu
          :items="visibleSections"
          :collapsed="collapsed"
          orientation="vertical"
        />
      </template>
      <template #footer="{ collapsed }">
        <ThemePicker :collapsed="collapsed" />
        <UButton
          v-if="!isBuyer"
          :label="collapsed ? undefined : 'Обратная связь'"
          icon="i-lucide-message-circle-warning"
          color="neutral"
          variant="outline"
          :block="!collapsed"
          aria-label="Обратная связь"
          @click="feedbackOpen = true"
        />
        <AccountButton :collapsed="collapsed" />
      </template>
    </UDashboardSidebar>
    <slot />
    <FeedbackModal
      v-if="!isBuyer"
      v-model:open="feedbackOpen"
    />
  </UDashboardGroup>
</template>

<style scoped>
.default-layout__brand {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--ui-text-highlighted);
}

.default-layout__brand-note {
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0;
  color: var(--ui-text-muted);
}
.default-layout__sites {
  margin-bottom: 8px;
}
</style>
