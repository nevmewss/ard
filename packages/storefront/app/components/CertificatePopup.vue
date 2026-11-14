<script setup lang="ts">
const { certificate } = useSiteConfig()
const store = useCertificateStore()
const { take, refuse } = useCertificate()
const { popupOpen } = usePwa()
const windowBusy = useWindowBusy()
const card = useTemplateRef('card')
const waited = ref(false)
const busy = computed(() => windowBusy.value || popupOpen.value)
const visible = computed(() => waited.value && !store.taken && store.refusals < CERTIFICATE_MAX_REFUSALS && !busy.value)
const stars = Array.from({ length: 16 }, (_, index) => ({
  left: `${(index * 37 + 8) % 100}%`,
  size: `${14 + ((index * 7) % 14)}px`,
  delay: `${-((index * 13) % 9) * 0.6}s`,
  duration: `${4 + ((index * 5) % 5)}s`,
}))
let timer: ReturnType<typeof setTimeout> | undefined
let focusedBefore: HTMLElement | null = null

function arm(entryDelay: number) {
  clearTimeout(timer)
  waited.value = false
  const retryDelay = store.refusals === 1 ? store.refusedAt + CERTIFICATE_RETRY_DELAY_MS - Date.now() : 0
  timer = setTimeout(
    () => {
      waited.value = true
    },
    Math.max(entryDelay, retryDelay)
  )
}

function decline() {
  refuse()
  arm(0)
}

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    decline()
  }
}

watch(
  () => store.ready,
  ready => {
    if (ready) {
      arm(CERTIFICATE_ENTRY_DELAY_MS)
    }
  },
  { immediate: true }
)

watch(visible, async shown => {
  store.shown = shown
  if (shown) {
    focusedBefore = document.activeElement as HTMLElement | null
    document.addEventListener('keydown', closeOnEscape)
    await nextTick()
    card.value?.focus()
  } else {
    document.removeEventListener('keydown', closeOnEscape)
    focusedBefore?.focus()
  }
})

onBeforeUnmount(() => {
  store.shown = false
  clearTimeout(timer)
  document.removeEventListener('keydown', closeOnEscape)
})
</script>

<template>
  <div
    v-if="visible"
    class="certificate-popup"
  >
    <div class="certificate-popup__backdrop" />
    <div
      class="certificate-popup-stars"
      aria-hidden="true"
    >
      <span
        v-for="(star, index) in stars"
        :key="index"
        class="certificate-popup-stars__star"
        :style="{
          left: star.left,
          fontSize: star.size,
          animationDelay: star.delay,
          animationDuration: star.duration,
        }"
      >
        ★
      </span>
    </div>
    <div
      ref="card"
      class="certificate-popup-card"
      role="dialog"
      aria-modal="true"
      aria-labelledby="certificate-popup-text"
      tabindex="-1"
    >
      <CertificateCard class="certificate-popup-card__picture" />
      <p
        v-if="certificate?.note"
        class="certificate-popup-card__note"
      >
        {{ certificate.note }}
      </p>
      <p
        id="certificate-popup-text"
        class="certificate-popup-card__text"
      >
        {{ certificate?.text }}
      </p>
      <p class="certificate-popup-card__price">0 грн</p>
      <div class="certificate-popup-card-actions">
        <button
          type="button"
          class="certificate-popup-card-actions__yes"
          @click="take"
        >
          Так, треба
        </button>
        <button
          type="button"
          class="certificate-popup-card-actions__no"
          @click="decline"
        >
          Ні, не треба
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.certificate-popup {
  position: fixed;
  inset: 0;
  z-index: 320;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.certificate-popup__backdrop {
  position: absolute;
  inset: 0;
  background: var(--color-backdrop);
}

.certificate-popup-stars {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.certificate-popup-stars__star {
  position: absolute;
  top: -40px;
  color: var(--color-gift-accent);
  line-height: 1;
  animation: certificate-popup-fall linear infinite;
}

.certificate-popup-card {
  position: relative;
  width: 100%;
  max-width: 380px;
  max-height: 100%;
  padding: 24px 22px 22px;
  overflow-y: auto;
  background: var(--color-gift-bg);
  border: 2px solid var(--color-gift-line);
  border-radius: 20px;
  outline: none;
  box-shadow: var(--shadow-floating);
  text-align: center;
}

.certificate-popup-card__picture {
  max-width: 240px;
  margin: 0 auto 14px;
}

.certificate-popup-card__note {
  margin: 0 0 10px;
  color: #ff3b30;
  font-size: 15px;
  font-weight: 900;
  line-height: 1.3;
  text-transform: uppercase;
  animation: certificate-popup-blink 1s ease-in-out infinite;
}

.certificate-popup-card__text {
  margin: 0;
  color: var(--color-gift-text);
  font-size: 15px;
  font-weight: 700;
  line-height: 1.4;
}

.certificate-popup-card__price {
  margin: 14px 0 0;
  color: var(--color-gift-accent);
  font-size: 44px;
  font-weight: 900;
  line-height: 1.1;
}

.certificate-popup-card-actions {
  display: grid;
  gap: 8px;
  margin-top: 18px;
}

.certificate-popup-card-actions__yes,
.certificate-popup-card-actions__no {
  min-height: 48px;
  padding: 12px 20px;
  border-radius: 10px;
  font: 800 16px/1.2 var(--font-body);
  cursor: pointer;
}

.certificate-popup-card-actions__yes {
  background: var(--color-action);
  border: 0;
  outline: 1px solid var(--color-action-line);
  outline-offset: -4px;
  color: var(--color-action-text);
}

.certificate-popup-card-actions__no {
  background: transparent;
  border: 2px solid var(--color-gift-muted);
  color: var(--color-gift-text);
}

@keyframes certificate-popup-fall {
  from {
    transform: translateY(0) rotate(0deg);
  }

  to {
    transform: translateY(calc(100dvh + 80px)) rotate(360deg);
  }
}

@keyframes certificate-popup-blink {
  50% {
    transform: scale(1.08);
  }
}

@media (prefers-reduced-motion: reduce) {
  .certificate-popup-stars {
    display: none;
  }
}
</style>
