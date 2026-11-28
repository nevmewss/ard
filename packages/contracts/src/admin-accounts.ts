export type AdminAccountRow = {
  login: string
  name: string
  isOwner: boolean
  isActive: boolean
  isBuyer?: true
}

export type AdminAccountProblems = {
  login?: 'empty' | 'format' | 'too_long' | 'taken'
  name?: 'empty' | 'too_long'
  password?: 'too_short' | 'too_long'
}

export type AdminAccountsError =
  | { error: 'invalid_request' }
  | { error: 'unauthorized' }
  | { error: 'owners_only' }
  | { error: 'buyers_pixels_only' }
  | { error: 'not_for_self' }
  | { error: 'account_not_found' }
  | { error: 'invalid_account'; problems: AdminAccountProblems }
  | { error: 'wrong_current_password' }
  | { error: 'too_many_attempts' }
  | { error: 'client_ip_missing' }
  | { error: 'not_found' }

export type AdminAccountsListResponse = { accounts: AdminAccountRow[] } | AdminAccountsError

export type AdminAccountResponse = { account: AdminAccountRow } | AdminAccountsError
