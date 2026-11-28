import type { AdminLoginResponse, AdminMeResponse } from '@limans/contracts/admin-auth'

const LOGIN_FAILED = 'Не получилось войти, попробуйте ещё раз'

function loginError(status: number, retryAfter: string | null): string {
  if (status === 401) {
    return 'Неверный логин или пароль'
  }
  if (status === 400) {
    return 'Логин или пароль длиннее 200 символов'
  }
  if (status === 429) {
    return waitText(retryAfter)
  }
  return LOGIN_FAILED
}

export function useAuth() {
  const session = useSessionStore()

  async function loadAccount() {
    const response = await $fetch
      .raw<AdminMeResponse>('/api/admin/me', { ignoreResponseError: true })
      .catch(() => undefined)
    const body = response?.ok ? response._data : undefined
    session.account = body && 'account' in body ? body.account : null
    session.checked = true
  }

  async function login(login: string, password: string): Promise<string | null> {
    const response = await $fetch
      .raw<AdminLoginResponse>('/api/admin/login', {
        method: 'POST',
        body: { login, password },
        ignoreResponseError: true,
      })
      .catch(() => undefined)
    if (!response) {
      return LOGIN_FAILED
    }
    const body = response.ok ? response._data : undefined
    if (!body || !('account' in body)) {
      return loginError(response.status, response.headers.get('Retry-After'))
    }
    session.account = body.account
    return null
  }

  async function logout(): Promise<boolean> {
    const done = await $fetch('/api/admin/logout', { method: 'POST' }).then(
      () => true,
      () => false
    )
    if (done) {
      session.account = null
      await navigateTo('/login')
    }
    return done
  }

  return { loadAccount, login, logout }
}
