export default defineNuxtRouteMiddleware(to => {
  const account = useSessionStore().account
  if (account && !account.isOwner && ownerOnlyPaths.includes(to.path)) {
    return navigateTo('/products')
  }
})
