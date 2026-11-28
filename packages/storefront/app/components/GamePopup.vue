<script setup lang="ts">
const game = useGameStore()
const cart = useCartStore()
const certificate = useCertificateStore()
const order = useOrderStore()
const { open, dismiss } = useGame()
const ripe = ref(false)
const busy = computed(() => cart.isOpen || certificate.shown || order.thanks !== null || game.popup !== 'none')
const badgeShown = computed(() => game.badge && !game.spun && !busy.value)
let timer: ReturnType<typeof setTimeout> | undefined

function closeGift() {
  game.popup = 'none'
  game.playing = false
}

function toCart() {
  closeGift()
  cart.isOpen = true
}

watch(
  () => game.dueAt,
  due => {
    clearTimeout(timer)
    ripe.value = false
    if (due !== null) {
      timer = setTimeout(
        () => {
          ripe.value = true
        },
        Math.max(0, due - Date.now())
      )
    }
  },
  { immediate: true }
)

watch(
  [ripe, busy],
  ([isRipe, isBusy]) => {
    if (isRipe && !isBusy) {
      open()
    }
  },
  { immediate: true }
)

watch(
  () => game.popup,
  (popup, before) => {
    if (popup === 'game') {
      document.body.style.overflow = 'hidden'
    } else if (before === 'game') {
      document.body.style.overflow = ''
    }
  }
)

onBeforeUnmount(() => {
  clearTimeout(timer)
})
</script>

<template>
  <GameBadge
    v-if="badgeShown"
    @click="open"
  />
  <GameModal
    v-if="game.popup === 'game'"
    :locked="game.playing"
    @close="dismiss"
  >
    <BrandGame />
  </GameModal>
  <GameGift
    v-if="game.popup === 'gift'"
    :prize="GAME_PRIZE"
    :stored="game.stored"
    @close="closeGift"
    @to-cart="toCart"
  />
</template>
