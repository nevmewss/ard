export default defineNuxtRouteMiddleware(async to => {
  const session = useSessionStore()
  if (!session.checked) {
    await useAuth().loadAccount()
  }

  if (to.path === '/login') {
    return session.account ? navigateTo(homePath(session.account)) : undefined
  }
  if (!session.account) {
    return navigateTo({ path: '/login', query: to.fullPath === '/' ? {} : { to: to.fullPath } })
  }
})
