<script setup lang="ts">
const { target } = defineProps<{ label: string; target: string }>()
const isShown = ref(false)

function onScroll() {
  isShown.value = window.scrollY > window.innerHeight
}

function toTop() {
  document.querySelector(target)?.scrollIntoView()
}

onMounted(() => {
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
})
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))
</script>

<template>
  <button
    v-if="isShown"
    type="button"
    class="scroll-top-button"
    @click="toTop"
  >
    <svg
      class="scroll-top-button__icon"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      stroke-width="2.4"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M12 19V5" />
      <path d="m5 12 7-7 7 7" />
    </svg>
    <span>{{ label }}</span>
  </button>
</template>

<style scoped>
.scroll-top-button {
  position: fixed;
  right: 14px;
  bottom: calc(var(--bottom-menu-height, 118px) + 68px);
  z-index: 120;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 8px 12px;
  background: var(--color-cart);
  border: 0;
  border-radius: 999px;
  box-shadow:
    0 0 0 2px var(--color-cart-line),
    var(--shadow-floating);
  color: var(--color-cart-text);
  font-family: inherit;
  font-size: 13px;
  font-weight: 800;
  line-height: 1;
  cursor: pointer;
}

.scroll-top-button:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.scroll-top-button__icon {
  display: block;
  flex: 0 0 18px;
}

@media (max-width: 520px) {
  .scroll-top-button {
    right: 10px;
  }
}
</style>
