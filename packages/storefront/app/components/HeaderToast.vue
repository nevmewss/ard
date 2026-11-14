<script setup lang="ts">
const SHOW_MS = 3500

const { headerToast } = useAppConfig()
const text = ref('')
const shown = ref(0)
const plate = useTemplateRef('plate')
const canvas = useTemplateRef('canvas')
let timer: ReturnType<typeof setTimeout> | undefined
let stopConfetti: () => void = () => undefined

async function show(message: string) {
  clearTimeout(timer)
  stopConfetti()
  text.value = message
  shown.value += 1
  timer = setTimeout(() => {
    text.value = ''
  }, SHOW_MS)
  await nextTick()
  if (!plate.value || !canvas.value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return
  }
  const box = plate.value.getBoundingClientRect()
  stopConfetti = confetti(canvas.value, {
    origin: { x: box.left + box.width / 2, y: box.bottom },
    count: 70,
    ribbons: 0,
  })
}

onBeforeUnmount(() => {
  clearTimeout(timer)
  stopConfetti()
})

defineExpose({ show })
</script>

<template>
  <template v-if="text">
    <canvas
      v-if="headerToast.confetti"
      ref="canvas"
      class="header-toast__confetti"
      aria-hidden="true"
    />
    <div
      :key="shown"
      ref="plate"
      class="header-toast"
      role="status"
    >
      {{ text }}
    </div>
  </template>
</template>

<style scoped>
.header-toast {
  position: fixed;
  top: 16px;
  left: 50%;
  z-index: 400;
  width: max-content;
  max-width: calc(100vw - 32px);
  padding: 14px 20px;
  background: var(--color-inverse-bg);
  border: 1px solid var(--color-accent);
  border-radius: var(--radius);
  box-shadow: var(--shadow-floating);
  color: var(--color-inverse-text);
  font-size: 15px;
  font-weight: 700;
  text-align: center;
  transform: translateX(-50%);
  animation: header-toast-pop 0.35s ease;
}

.header-toast__confetti {
  position: fixed;
  inset: 0;
  z-index: 399;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

@keyframes header-toast-pop {
  from {
    opacity: 0;
    transform: translate(-50%, -8px) scale(0.96);
  }
}

@media (prefers-reduced-motion: reduce) {
  .header-toast {
    animation: none;
  }
}
</style>
