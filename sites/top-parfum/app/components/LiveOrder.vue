<script setup lang="ts">
const COUNTS = [1, 1, 1, 1, 2, 2, 3]
const SHOWN_MS = 5500
const SWAP_MS = 400

const count = ref(1)
const secondsAgo = ref(15)
const isHidden = ref(false)
let swapTimer: ReturnType<typeof setTimeout> | undefined
let hideTimer: ReturnType<typeof setTimeout> | undefined
let nextTimer: ReturnType<typeof setTimeout> | undefined

function secondsStep(): number {
  return randomInt(10, 17)
}

function show() {
  isHidden.value = true
  swapTimer = setTimeout(() => {
    count.value = COUNTS[randomInt(0, COUNTS.length - 1)] ?? 1
    secondsAgo.value = secondsStep()
    isHidden.value = false
  }, SWAP_MS)
  hideTimer = setTimeout(() => {
    isHidden.value = true
  }, SHOWN_MS)
  nextTimer = setTimeout(show, secondsStep() * 1000)
}

onMounted(() => {
  hideTimer = setTimeout(() => {
    isHidden.value = true
    nextTimer = setTimeout(show, 800)
  }, 5000)
})

onBeforeUnmount(() => {
  clearTimeout(swapTimer)
  clearTimeout(hideTimer)
  clearTimeout(nextTimer)
})
</script>

<template>
  <div :class="['live-order', { hidden: isHidden }]">
    <span class="live-order__count">+ {{ count }} замовлення</span>
    <span class="live-order__time">({{ secondsAgo }} сек. назад)</span>
  </div>
</template>

<style scoped>
.live-order {
  display: flex;
  align-items: center;
  gap: 5px;
  min-height: 18px;
  padding-left: 4px;
  font-size: 13px;
  line-height: 1.3;
  transition:
    opacity 0.4s ease,
    transform 0.4s ease;
}

.live-order.hidden {
  opacity: 0;
  transform: translateY(-5px);
}

.live-order__count {
  color: #189950;
  font-weight: 700;
}

.live-order__time {
  color: #8a8a8a;
  font-size: 12px;
}
</style>
