<script setup lang="ts">
export type PanelAction = {
  label: string
  icon: string
  outline?: boolean
  onSelect: () => void
}

const props = defineProps<{
  title: string
  subtitle?: string
  backTo?: string
  backLabel?: string
  actions?: PanelAction[]
}>()

useHead({ title: () => props.title })

const isNarrow = useIsNarrow()
const { narrowed } = useSites()
const isBuyer = useSessionStore().account?.isBuyer === true

const hideTitle = computed(() => isNarrow.value && Boolean(props.backTo))

const menuItems = computed(() =>
  (props.actions ?? []).map(action => ({ label: action.label, icon: action.icon, onSelect: action.onSelect }))
)
</script>

<template>
  <UDashboardPanel
    class="admin-panel"
    :ui="{ body: 'admin-body' }"
  >
    <template #header>
      <UDashboardNavbar
        :title="hideTitle ? undefined : title"
        :ui="{ title: 'text-lg', left: isNarrow ? 'shrink-0' : undefined }"
        class="admin-panel__navbar"
      >
        <template #toggle="{ ui }">
          <span
            v-if="isNarrow"
            class="admin-panel__toggle"
          >
            <UDashboardSidebarToggle
              side="left"
              data-slot="toggle"
              :class="ui.toggle({ toggleSide: 'left' })"
            />
            <span
              v-if="narrowed"
              class="admin-panel__toggle-dot"
            />
          </span>
          <UDashboardSidebarToggle
            v-else
            side="left"
            data-slot="toggle"
            :class="ui.toggle({ toggleSide: 'left' })"
          />
        </template>
        <template #leading>
          <UDashboardSidebarCollapse />
          <UButton
            v-if="backTo"
            :label="backLabel"
            :to="backTo"
            color="neutral"
            variant="ghost"
            icon="i-lucide-arrow-left"
          />
        </template>
        <template
          v-if="subtitle && !hideTitle"
          #title
        >
          <span>{{ title }}</span>
          <span class="admin-panel__subtitle">{{ subtitle }}</span>
        </template>
        <template #right>
          <div class="admin-panel-actions">
            <template v-if="!isNarrow">
              <UButton
                v-for="action in actions"
                :key="action.label"
                :label="action.label"
                :icon="action.icon"
                :color="action.outline ? 'neutral' : 'primary'"
                :variant="action.outline ? 'outline' : 'solid'"
                @click="action.onSelect"
              />
              <template v-if="!isBuyer">
                <SiteFilter />
                <HelpButton />
              </template>
            </template>
            <template v-else>
              <HelpButton v-if="!isBuyer" />
              <UDropdownMenu
                v-if="menuItems.length"
                :items="menuItems"
                :content="{ align: 'end' }"
              >
                <UButton
                  icon="i-lucide-ellipsis-vertical"
                  color="neutral"
                  variant="ghost"
                  aria-label="Ещё"
                />
              </UDropdownMenu>
            </template>
          </div>
        </template>
      </UDashboardNavbar>
    </template>
    <template #body>
      <slot />
    </template>
  </UDashboardPanel>
</template>

<style scoped>
.admin-panel {
  min-width: 0;
}

.admin-panel__navbar :deep(> div) {
  min-width: 0;
}

.admin-panel__navbar :deep([data-slot='title']) {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  line-height: 1.2;
}

.admin-panel__toggle {
  position: relative;
  display: inline-flex;
}

.admin-panel__toggle-dot {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 8px;
  height: 8px;
  border: 1.5px solid var(--ui-bg);
  border-radius: 999px;
  background: var(--admin-accent);
  pointer-events: none;
}

.admin-panel__subtitle {
  font-size: 13px;
  font-weight: 400;
  color: var(--ui-text-muted);
}

.admin-panel-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  overflow-x: auto;
}
</style>
