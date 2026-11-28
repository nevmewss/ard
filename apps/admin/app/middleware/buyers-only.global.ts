export default defineNuxtRouteMiddleware(to => {
  const account = useSessionStore().account
  if (account?.isBuyer && (to.path.replace(/\/+$/, '') || '/') !== buyerPath) {
    return navigateTo(buyerPath)
  }
})
