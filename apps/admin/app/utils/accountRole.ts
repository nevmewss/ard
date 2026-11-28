import type { AdminAccountRow } from '@limans/contracts/admin-accounts'

export type AccountRole = 'owner' | 'manager' | 'buyer'

export const accountRoleItems: { label: string; value: AccountRole }[] = [
  { label: 'Владелец', value: 'owner' },
  { label: 'Менеджер', value: 'manager' },
  { label: 'Байер', value: 'buyer' },
]

export function accountRoleOf(account: Pick<AdminAccountRow, 'isOwner' | 'isBuyer'>): AccountRole {
  return account.isOwner ? 'owner' : account.isBuyer ? 'buyer' : 'manager'
}

export function accountRoleBody(role: AccountRole): { isOwner: boolean; isBuyer: boolean } {
  return { isOwner: role === 'owner', isBuyer: role === 'buyer' }
}
