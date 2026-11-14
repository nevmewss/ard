<script setup lang="ts">
defineProps<{ collapsed?: boolean }>()

const session = useSessionStore()
const { logout } = useAuth()
const toast = useToast()

const passwordOpen = ref(false)

const items = [
  ...(session.account?.isBuyer
    ? []
    : [
        {
          label: 'Сменить пароль',
          icon: 'i-lucide-key-round',
          onSelect: () => {
            passwordOpen.value = true
          },
        },
      ]),
  {
    label: 'Выйти',
    icon: 'i-lucide-log-out',
    onSelect: async () => {
      if (!(await logout())) {
        toast.add({ title: 'Не получилось выйти, попробуйте ещё раз', color: 'error' })
      }
    },
  },
]
</script>

<template>
  <UDropdownMenu
    :items="items"
    :content="{ side: 'top', align: 'start' }"
    :ui="{ content: collapsed ? undefined : 'w-(--reka-dropdown-menu-trigger-width)' }"
  >
    <UButton
      v-if="collapsed"
      icon="i-lucide-settings"
      color="neutral"
      variant="outline"
      aria-label="Аккаунт"
    />
    <button
      v-else
      type="button"
      class="account-button"
    >
      <span class="account-button-text">
        <span class="account-button-text__name">{{ session.account?.name }}</span>
        <UBadge
          v-if="session.account?.isOwner"
          label="владелец"
          color="primary"
          variant="subtle"
          size="sm"
        />
        <UBadge
          v-else-if="session.account?.isBuyer"
          label="байер"
          color="neutral"
          variant="subtle"
          size="sm"
        />
      </span>
      <UIcon
        name="i-lucide-settings"
        class="account-button__icon"
      />
    </button>
  </UDropdownMenu>
  <OwnPasswordModal v-model:open="passwordOpen" />
</template>

<style scoped>
.account-button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--ui-border-accented);
  border-radius: var(--ui-radius);
  background: var(--ui-bg);
  text-align: left;
  cursor: pointer;
}

.account-button:hover {
  background: var(--ui-bg-elevated);
}

.account-button:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}

.account-button-text {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-width: 0;
}

.account-button-text__name {
  max-width: 100%;
  overflow: hidden;
  font-weight: 500;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.account-button__icon {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  color: var(--ui-text-muted);
}
</style>
