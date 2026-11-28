<script setup lang="ts">
const store = usePushOfferStore()
const cart = useCartStore()
const { giftMl } = usePushOffer()

function close() {
  store.popup = null
}

function toCart() {
  close()
  cart.isOpen = true
}
</script>

<template>
  <GameGift
    v-if="store.popup === 'gift' && giftMl"
    :prize="String(giftMl)"
    stored
    @close="close"
    @to-cart="toCart"
  />
</template>
