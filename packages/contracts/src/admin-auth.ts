export type AdminAccountView = { login: string; name: string; isOwner: boolean; isBuyer?: true }

export type AdminLoginResponse =
  | { account: AdminAccountView }
  | { error: 'invalid_request' }
  | { error: 'invalid_credentials' }
  | { error: 'too_many_attempts' }
  | { error: 'client_ip_missing' }
  | { error: 'not_found' }

export type AdminMeResponse = { account: AdminAccountView } | { error: 'unauthorized' } | { error: 'not_found' }
