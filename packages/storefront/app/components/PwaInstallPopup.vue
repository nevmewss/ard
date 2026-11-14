<script setup lang="ts">
const ENTRY_DELAY_MS = 15_000
const RETRY_DELAY_MS = 90_000
const MAX_CLOSES = 2
const CONFETTI_REPEAT_MS = 3400

const { offerVisible, hint, setPopupOpen, press } = usePwa()
const certificate = useCertificateStore()
const windowBusy = useWindowBusy()
const card = useTemplateRef('card')
const canvas = useTemplateRef('canvas')
const waited = ref(false)
const closes = ref(0)
const visible = computed(
  () => waited.value && offerVisible.value && closes.value < MAX_CLOSES && !windowBusy.value && !certificate.shown
)
let timer: ReturnType<typeof setTimeout> | undefined
let dueAt = 0
let repeat: ReturnType<typeof setInterval> | undefined
let stopConfetti: () => void = () => undefined
let focusedBefore: HTMLElement | null = null

function arm(delay: number) {
  clearTimeout(timer)
  waited.value = false
  dueAt = Date.now() + delay
  timer = setTimeout(() => {
    waited.value = true
  }, delay)
}

function close() {
  closes.value += 1
  arm(RETRY_DELAY_MS)
}

function install() {
  close()
  press()
}

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    close()
  }
}

function rain() {
  stopConfetti()
  if (canvas.value) {
    stopConfetti = confetti(canvas.value)
  }
}

// a hint opened from the strip or the footer must not be followed by the popup at once
watch(hint, (now, before) => {
  if (before && !now) {
    arm(Math.max(ENTRY_DELAY_MS, dueAt - Date.now()))
  }
})

watch(visible, async shown => {
  setPopupOpen(shown)
  if (shown) {
    focusedBefore = document.activeElement as HTMLElement | null
    document.addEventListener('keydown', closeOnEscape)
    await nextTick()
    if (!visible.value) {
      return
    }
    card.value?.focus({ preventScroll: true })
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      rain()
      repeat = setInterval(rain, CONFETTI_REPEAT_MS)
    }
  } else {
    document.removeEventListener('keydown', closeOnEscape)
    clearInterval(repeat)
    stopConfetti()
    focusedBefore?.focus({ preventScroll: true })
  }
})

onMounted(() => arm(ENTRY_DELAY_MS))

onBeforeUnmount(() => {
  setPopupOpen(false)
  clearTimeout(timer)
  clearInterval(repeat)
  stopConfetti()
  document.removeEventListener('keydown', closeOnEscape)
})
</script>

<template>
  <div
    v-if="visible"
    class="pwa-install-popup"
  >
    <div
      class="pwa-install-popup__backdrop"
      @click="close"
    />
    <div
      ref="card"
      class="pwa-install-popup-card"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-popup-text"
      tabindex="-1"
    >
      <button
        type="button"
        class="pwa-install-popup-card__close"
        aria-label="Закрити"
        @click="close"
      >
        ✕
      </button>
      <img
        class="pwa-install-popup-card__logo"
        src="/icon-192.png"
        alt=""
        width="72"
        height="72"
      />
      <p
        id="pwa-install-popup-text"
        class="pwa-install-popup-card__text"
      >
        Завантажте наш застосунок та отримайте безкоштовні парфуми вже сьогодні
      </p>
      <button
        type="button"
        class="pwa-install-popup-card__install"
        @click="install"
      >
        Завантажити
      </button>
    </div>
    <canvas
      ref="canvas"
      class="pwa-install-popup__confetti"
    />
  </div>
</template>

<style scoped>
.pwa-install-popup {
  position: fixed;
  inset: 0;
  z-index: 330;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.pwa-install-popup__backdrop {
  position: absolute;
  inset: 0;
  background: var(--color-backdrop);
}

.pwa-install-popup-card {
  position: relative;
  width: 100%;
  max-width: 340px;
  padding: 28px 22px 22px;
  background: var(--color-bg);
  border: 2px solid var(--color-accent);
  border-radius: 20px;
  outline: none;
  box-shadow: var(--shadow-floating);
  color: var(--color-text);
  text-align: center;
}

.pwa-install-popup-card__close {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 40px;
  height: 40px;
  padding: 0;
  background: none;
  border: 0;
  color: var(--color-text-muted);
  font-size: 16px;
  cursor: pointer;
}

.pwa-install-popup-card__logo {
  width: 72px;
  height: 72px;
  margin: 0 auto 14px;
  padding: 4px;
  background: #fff;
  border: 1px solid var(--color-line);
  border-radius: 12px;
  object-fit: contain;
}

.pwa-install-popup-card__text {
  margin: 0;
  font-size: 18px;
  font-weight: 800;
  line-height: 1.3;
}

.pwa-install-popup-card__install {
  width: 100%;
  min-height: 48px;
  margin-top: 18px;
  padding: 12px 20px;
  background: var(--color-action);
  border: 0;
  border-radius: 10px;
  outline: 1px solid var(--color-action-line);
  outline-offset: -4px;
  color: var(--color-action-text);
  font: 800 16px/1.2 var(--font-body);
  cursor: pointer;
}

.pwa-install-popup__confetti {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
</style>
