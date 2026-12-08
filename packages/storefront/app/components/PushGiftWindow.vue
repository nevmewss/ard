<script setup lang="ts">
const store = usePushOfferStore()
const cart = useCartStore()
const { gifts, percent, delivery } = usePushOffer()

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
    v-if="store.popup === 'gift' && gifts"
    :prize="String(gifts[0])"
    stored
    :text="pushGiftWindowText(gifts)"
    @close="close"
    @to-cart="toCart"
  />
  <!-- owner 06.12: a discount from a push gets its own window with confetti, "Знижка вже актуальна!! Бігом за покупками" -->
  <GameGift
    v-else-if="store.popup === 'discount' && percent !== null"
    prize=""
    stored
    text="Знижка вже актуальна!! Бігом за покупками"
    :note="`Знижка ${percent}% на всі товари`"
    button="До покупок"
    @close="close"
    @to-cart="close"
  />
  <GameGift
    v-else-if="store.popup === 'delivery' && delivery"
    prize=""
    stored
    text="Безкоштовна доставка - ваш подарунок до замовлення"
    note="Доставка 0 грн вже у кошику"
    @close="close"
    @to-cart="toCart"
  />
</template>
