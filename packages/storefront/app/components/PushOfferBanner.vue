<script setup lang="ts">
const { variant } = defineProps<{ variant: 'pending' | 'delivery' | 'wheel' }>()
const store = usePushOfferStore()
const { openPending, refresh } = usePushOffer()

const pendingBar = useTemplateRef<HTMLElement>('pendingBar')
let observer: ResizeObserver | null = null

function setBarHeight(px: number) {
  document.documentElement.style.setProperty('--push-offer-bar', `${px}px`)
}

watch(pendingBar, element => {
  observer?.disconnect()
  if (!element) {
    setBarHeight(0)
    return
  }
  observer = new ResizeObserver(() => setBarHeight(element.offsetHeight))
  observer.observe(element)
})

const secondsLeft = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
// a deadline rather than a tick count: a frozen app catches up on return, and only a difference of phone clock readings counts
let deadline = 0

const pad = (value: number) => String(value).padStart(2, '0')
const clock = computed(() => {
  const total = secondsLeft.value
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`
})

function tick() {
  secondsLeft.value = Math.ceil((deadline - Date.now()) / 1000)
  if (secondsLeft.value <= 0) {
    clearInterval(timer)
    store.pending = null
    refresh()
  }
}

watch(
  () => store.pending,
  pending => {
    clearInterval(timer)
    if (variant === 'pending' && pending) {
      secondsLeft.value = pending.secondsLeft
      deadline = Date.now() + pending.secondsLeft * 1000
      timer = setInterval(tick, 1000)
    }
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  clearInterval(timer)
  observer?.disconnect()
  setBarHeight(0)
})
</script>

<template>
  <div
    v-if="variant === 'pending' && store.pending"
    ref="pendingBar"
    class="push-offer-banner pending"
  >
    <div>
      <p class="push-offer-banner__text">У вас є пропозиція: {{ store.pending.text }}</p>
      <p class="push-offer-banner__timer">Залишилось {{ clock }}</p>
    </div>
    <button
      type="button"
      class="push-offer-banner__button"
      @click="openPending"
    >
      Відкрити
    </button>
  </div>
  <p
    v-else-if="variant === 'delivery'"
    class="push-offer-banner delivery"
  >
    <svg
      class="push-offer-banner__icon"
      viewBox="0 0 24 24"
      width="22"
      height="22"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M3 6h11v10H3zM14 9h4l3 3v4h-7" />
      <circle
        cx="7.5"
        cy="17.5"
        r="1.8"
      />
      <circle
        cx="17.5"
        cy="17.5"
        r="1.8"
      />
    </svg>
    <span class="push-offer-banner__text">Безкоштовна доставка</span>
    <span class="push-offer-banner__price">0 грн</span>
  </p>
  <button
    v-else-if="variant === 'wheel'"
    type="button"
    class="push-offer-banner wheel"
    @click="store.popup = 'wheel'"
  >
    <span class="push-offer-banner__text">Крутіть барабан</span>
    <span aria-hidden="true">→</span>
  </button>
</template>

<style scoped>
.push-offer-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  box-sizing: border-box;
  margin: 0;
}

.push-offer-banner__text {
  margin: 0;
  font-weight: 800;
  line-height: 1.3;
}

.push-offer-banner__timer {
  margin: 2px 0 0;
  font-size: 15px;
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
}

.push-offer-banner.pending {
  position: sticky;
  top: var(--app-top-bar);
  z-index: 55;
  animation: pending-blink 1.6s linear infinite;
  justify-content: space-between;
  padding: 12px 14px;
  background: var(--color-action);
  border-bottom: 1px solid var(--color-action-line);
  color: var(--color-action-text);
  font-size: 16px;
}

/* the background fades for 400 ms while the text flips at its middle: a fading text would vanish into the grey background */
@keyframes pending-blink {
  0%,
  15%,
  90%,
  100% {
    background: var(--color-action);
  }

  40%,
  65% {
    background: var(--color-action-text);
  }

  0%,
  26.5%,
  78.5%,
  100% {
    color: var(--color-action-text);
  }

  28.5%,
  76.5% {
    color: var(--color-action);
  }
}

@keyframes pending-blink-button {
  0%,
  15%,
  90%,
  100% {
    background: var(--color-action-text);
  }

  40%,
  65% {
    background: var(--color-action);
  }

  0%,
  26.5%,
  78.5%,
  100% {
    color: var(--color-action);
  }

  28.5%,
  76.5% {
    color: var(--color-action-text);
  }
}

@media (prefers-reduced-motion: reduce) {
  .push-offer-banner.pending,
  .push-offer-banner.pending .push-offer-banner__button {
    animation: none;
  }
}

.push-offer-banner__button {
  flex: none;
  min-height: 40px;
  padding: 8px 18px;
  background: var(--color-action-text);
  border: 0;
  border-radius: var(--radius-sm);
  color: var(--color-action);
  font: 800 15px/1.2 var(--font-body);
  cursor: pointer;
}

.push-offer-banner.pending .push-offer-banner__button {
  animation: pending-blink-button 1.6s linear infinite;
}

.push-offer-banner.delivery,
.push-offer-banner.wheel {
  width: 100%;
  padding: 10px 12px;
  background: color-mix(in srgb, var(--color-accent) 7%, var(--color-bg));
  border: 2px solid var(--color-accent);
  border-radius: var(--radius);
  color: var(--color-accent);
  font-size: 14px;
}

.push-offer-banner.wheel {
  justify-content: space-between;
  font-family: inherit;
  cursor: pointer;
}

.push-offer-banner__icon {
  flex: none;
}

/* owner 06.12: the buyer sees in the cart that the delivery really costs nothing */
.push-offer-banner__price {
  flex: none;
  margin-left: auto;
  font-weight: 900;
  white-space: nowrap;
}
</style>
