const SPUN_COOKIE = 'game'
const YEAR_S = 365 * 24 * 60 * 60

export default defineNuxtPlugin(() => {
  const game = useGameStore()
  const spun = useCookie<boolean>(SPUN_COOKIE, { maxAge: YEAR_S, sameSite: 'lax', default: () => false })

  if (import.meta.server) {
    const { gatewayUrl, gatewayProject, gatewayEnv } = useRuntimeConfig()
    game.gateway = { url: gatewayUrl, project: gatewayProject, env: gatewayMode(gatewayEnv) }
    game.spun = spun.value === true
    return
  }

  watch(
    () => game.spun,
    value => {
      if (value) {
        spun.value = true
      } else if (spun.value) {
        spun.value = false
      }
    },
    { immediate: true }
  )
})
