const tracked = ref(0)

// a window that keeps its state to itself (footer info, enlarged photo, a site's own menu) calls this, so the install popup and the certificate wait for it
export function trackOpenWindow(isOpen: Readonly<Ref<boolean>>) {
  watch(
    isOpen,
    (now, before) => {
      if (now !== Boolean(before)) {
        tracked.value += now ? 1 : -1
      }
    },
    { immediate: true }
  )
  onBeforeUnmount(() => {
    if (isOpen.value) {
      tracked.value -= 1
    }
  })
}

// true while any window of the platform other than the install popup and the certificate is open
export function useWindowBusy() {
  const game = useGameStore()
  const cart = useCartStore()
  const order = useOrderStore()
  const pushOffer = usePushOfferStore()
  const cabinet = useCabinet()
  const { stage, hint } = usePwa()

  return computed(
    () =>
      tracked.value > 0 ||
      game.playing ||
      game.popup !== 'none' ||
      cart.isOpen ||
      order.thanks !== null ||
      order.failed ||
      pushOffer.popup !== null ||
      cabinet.state.open ||
      stage.value !== null ||
      hint.value !== null
  )
}
