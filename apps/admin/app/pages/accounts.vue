<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { AdminAccountResponse, AdminAccountRow, AdminAccountsListResponse } from '@limans/contracts/admin-accounts'
import type { AccountRole } from '~/utils/accountRole'

const api = useAdminApi()
const session = useSessionStore()
const toast = useToast()
const confirm = useConfirm()
const isNarrow = useIsNarrow()

const { data, refresh } = await useAsyncData('admin-accounts', () => api<AdminAccountsListResponse>('/accounts'))
const accounts = computed(() => (data.value && 'accounts' in data.value ? data.value.accounts : []))

const isCreateOpen = ref(false)
const renameTarget = ref<AdminAccountRow | null>(null)
const passwordTarget = ref<AdminAccountRow | null>(null)

function isSelf(account: AdminAccountRow) {
  return account.login === session.account?.login
}

async function patch(
  account: AdminAccountRow,
  body: { isOwner?: boolean; isBuyer?: boolean; isActive?: boolean },
  done: string
) {
  try {
    await api<AdminAccountResponse>(`/accounts/${encodeURIComponent(account.login)}`, { method: 'PATCH', body })
    toast.add({ title: done, color: 'success' })
  } catch {
    toast.add({ title: 'Не получилось сохранить, попробуйте ещё раз', color: 'error' })
  }
  await refresh()
}

function roleText(account: AdminAccountRow) {
  return accountRoleItems.find(item => item.value === accountRoleOf(account))!.label.toLowerCase()
}

async function setRole(account: AdminAccountRow, role: AccountRole) {
  if (role !== accountRoleOf(account)) {
    await patch(account, accountRoleBody(role), 'Роль изменена')
  }
}

async function setActive(account: AdminAccountRow, isActive: boolean) {
  if (
    !isActive &&
    !(await confirm({
      title: `Отключить аккаунт ${account.name}?`,
      description: 'Он не сможет войти в админку.',
      confirmLabel: 'Отключить',
      danger: true,
    }))
  ) {
    return
  }
  await patch(account, { isActive }, isActive ? 'Аккаунт включён' : 'Аккаунт отключён')
}

function onRenamed(account: AdminAccountRow) {
  if (isSelf(account) && session.account) {
    session.account.name = account.name
  }
  renameTarget.value = null
  void refresh()
}

function actionsFor(account: AdminAccountRow): DropdownMenuItem[] {
  const rename: DropdownMenuItem = {
    label: 'Изменить имя',
    icon: 'i-lucide-pencil',
    onSelect: () => {
      renameTarget.value = account
    },
  }
  if (isSelf(account)) {
    return [rename]
  }
  return [
    rename,
    {
      label: account.isActive ? 'Отключить' : 'Включить',
      icon: account.isActive ? 'i-lucide-ban' : 'i-lucide-check',
      color: account.isActive ? 'error' : 'neutral',
      onSelect: () => setActive(account, !account.isActive),
    },
  ]
}
</script>

<template>
  <AdminPanel
    title="Аккаунты"
    :actions="[{ label: 'Добавить аккаунт', icon: 'i-lucide-plus', onSelect: () => (isCreateOpen = true) }]"
  >
    <div class="accounts-page">
      <ul
        v-if="isNarrow"
        class="accounts-list"
      >
        <li
          v-for="account in accounts"
          :key="account.login"
          class="accounts-list-row"
        >
          <div class="accounts-list-row-info">
            <span
              class="accounts-list-row-info__name"
              :class="{ dimmed: !account.isActive }"
            >
              {{ account.name }}
            </span>
            <span
              class="accounts-list-row-info__login"
              :class="{ dimmed: !account.isActive }"
            >
              {{ account.login }}
            </span>
          </div>
          <span class="accounts-list-row__role">
            <span v-if="isSelf(account)">{{ roleText(account) }}</span>
            <USelect
              v-else
              :model-value="accountRoleOf(account)"
              :items="accountRoleItems"
              size="sm"
              :aria-label="`Роль, ${account.name}`"
              @update:model-value="role => setRole(account, role)"
            />
            <span v-if="!account.isActive">отключён</span>
          </span>
          <div class="accounts-list-row-actions">
            <UButton
              v-if="!isSelf(account)"
              label="Сменить пароль"
              color="neutral"
              variant="outline"
              size="sm"
              @click="passwordTarget = account"
            />
            <UDropdownMenu :items="actionsFor(account)">
              <UButton
                icon="i-lucide-ellipsis"
                color="neutral"
                variant="ghost"
                size="sm"
                :aria-label="`Ещё действия, ${account.name}`"
              />
            </UDropdownMenu>
          </div>
        </li>
      </ul>
      <table
        v-else
        class="accounts-table"
      >
        <thead>
          <tr>
            <th>Имя</th>
            <th>Логин</th>
            <th>Роль</th>
            <th><span class="sr-only">Действия</span></th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="account in accounts"
            :key="account.login"
          >
            <td
              class="strong"
              :class="{ dimmed: !account.isActive }"
            >
              {{ account.name }}
            </td>
            <td :class="account.isActive ? 'muted' : 'dimmed'">{{ account.login }}</td>
            <td class="muted">
              <template v-if="isSelf(account)">{{ roleText(account) }}</template>
              <USelect
                v-else
                :model-value="accountRoleOf(account)"
                :items="accountRoleItems"
                size="sm"
                :aria-label="`Роль, ${account.name}`"
                @update:model-value="role => setRole(account, role)"
              />
              <span v-if="!account.isActive">, отключён</span>
            </td>
            <td>
              <div class="accounts-table__actions">
                <UButton
                  v-if="!isSelf(account)"
                  label="Сменить пароль"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  @click="passwordTarget = account"
                />
                <UDropdownMenu :items="actionsFor(account)">
                  <UButton
                    icon="i-lucide-ellipsis"
                    color="neutral"
                    variant="ghost"
                    size="sm"
                    :aria-label="`Ещё действия, ${account.name}`"
                  />
                </UDropdownMenu>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <AccountFormModal
      v-model:open="isCreateOpen"
      @created="refresh"
    />
    <AccountNameModal
      :account="renameTarget"
      @close="renameTarget = null"
      @saved="onRenamed"
    />
    <AccountPasswordModal
      :account="passwordTarget"
      @close="passwordTarget = null"
    />
  </AdminPanel>
</template>

<style scoped>
.accounts-page {
  max-width: 1200px;
}

.accounts-table {
  border-collapse: collapse;
  font-size: 14px;
}

.accounts-table th {
  padding: 10px 24px 10px 12px;
  border-bottom: 1px solid var(--ui-border);
  color: var(--ui-text-muted);
  font-size: 12px;
  font-weight: 500;
  text-align: left;
  white-space: nowrap;
}

.accounts-table td {
  padding: var(--admin-row-pad) 24px var(--admin-row-pad) 12px;
  border-bottom: 1px solid var(--ui-border);
  white-space: nowrap;
}

.accounts-table .strong {
  font-weight: 500;
}

.accounts-table .muted {
  color: var(--ui-text-muted);
}

.accounts-table .dimmed {
  color: var(--ui-text-dimmed);
}

.accounts-table__actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 8px;
}

.accounts-list {
  display: flex;
  flex-direction: column;
}

.accounts-list-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  padding: var(--admin-row-pad) 4px;
  border-top: 1px solid var(--ui-border);
}

.accounts-list-row:first-child {
  border-top: none;
}

.accounts-list-row-info {
  display: flex;
  flex: 1 1 88px;
  flex-direction: column;
  gap: 2px;
  min-width: 88px;
  overflow-wrap: anywhere;
}

.accounts-list-row-info__name {
  font-weight: 500;
}

.accounts-list-row-info__name.dimmed,
.accounts-list-row-info__login.dimmed {
  color: var(--ui-text-dimmed);
}

.accounts-list-row-info__login {
  color: var(--ui-text-muted);
  font-size: 13px;
}

.accounts-list-row__role {
  display: flex;
  flex-shrink: 0;
  gap: 6px;
  color: var(--ui-text-muted);
  font-size: 13px;
}

.accounts-list-row-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
}
</style>
