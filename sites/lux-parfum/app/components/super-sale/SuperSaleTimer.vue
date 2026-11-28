<script setup lang="ts">
const { floating = false } = defineProps<{ floating?: boolean }>()
const { running, secondsLeft, enabled } = useSuperSale()
const route = useRoute()
const scrolled = ref(false)

const expired = computed(() => enabled.value && !running.value)
const value = computed(() => {
  const minutes = String(Math.floor(secondsLeft.value / 60)).padStart(2, '0')
  const seconds = String(secondsLeft.value % 60).padStart(2, '0')
  return `${minutes} ХВ ${seconds} СЕК`
})
const isShown = computed(() => !floating || (route.path === '/catalog/super' && scrolled.value))

function syncScrolled() {
  scrolled.value = window.scrollY >= (document.querySelector('header')?.offsetHeight ?? 140)
}

onMounted(() => {
  if (floating) {
    syncScrolled()
    window.addEventListener('scroll', syncScrolled, { passive: true })
  }
})

onBeforeUnmount(() => window.removeEventListener('scroll', syncScrolled))
</script>

<template>
  <div
    v-show="isShown"
    :class="['super-sale-timer', { floating, pending: !enabled }]"
    aria-label="До кінця супер знижки"
  >
    <span
      v-if="!expired"
      class="super-sale-timer__label"
    >
      До кінця супер знижки
    </span>
    <strong class="super-sale-timer__value">{{ expired ? 'Знижка завершена' : value }}</strong>
  </div>
</template>

<style scoped>
.super-sale-timer {
  display: grid;
  place-items: center;
  gap: 1px;
  width: max-content;
  max-width: 100%;
  margin: 3px auto 0;
  padding: 2px 10px;
  background: linear-gradient(180deg, #fff, #fff3f5);
  border: 1px solid rgba(223, 23, 50, 0.32);
  border-radius: 3px;
  box-shadow:
    inset 0 1px 0 #fff,
    0 7px 20px rgba(223, 23, 50, 0.1);
  color: #a20d24;
  font-size: 11px;
  font-weight: 800;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.super-sale-timer.pending {
  visibility: hidden;
}

.super-sale-timer.floating {
  position: fixed;
  top: 8px;
  left: 50%;
  z-index: 350;
  margin: 0;
  box-shadow: 0 12px 32px rgba(17, 23, 40, 0.22);
  transform: translateX(-50%);
}

.super-sale-timer__label {
  color: #6f7483;
  font-size: 7px;
  font-weight: 800;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}

.super-sale-timer__value {
  font: inherit;
}

@media (max-width: 639px) {
  .super-sale-timer__value {
    font-size: 13px;
  }

  .super-sale-timer.floating {
    top: 6px;
  }
}
</style>
