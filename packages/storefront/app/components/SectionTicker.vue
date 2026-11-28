<script setup lang="ts">
import type { CatalogProduct } from '@limans/contracts/catalog'

const SPEED = 32
const COPIES = 3
const MIN_PER_COPY = 10
const MAX_FRAME_MS = 50
const DRAG_THRESHOLD = 5

const { products } = defineProps<{ products: CatalogProduct[] }>()

const cheapest = computed(() => [...products].sort((a, b) => a.price - b.price || a.sku.localeCompare(b.sku)))
// the loop needs one copy at least as wide as the track, so a short list repeats inside each copy
const filled = computed(() =>
  Array.from({ length: Math.ceil(MIN_PER_COPY / cheapest.value.length) }, () => cheapest.value).flat()
)

const root = useTemplateRef<HTMLElement>('root')
const hovered = ref(false)
const touched = ref(false)
const openDescriptions = ref(0)
const dragging = ref(false)
const enlarged = ref<CatalogProduct | null>(null)
trackOpenWindow(computed(() => enlarged.value !== null))
const stopped = computed(
  () => hovered.value || touched.value || dragging.value || openDescriptions.value > 0 || enlarged.value !== null
)

let position = 0
let lastTime = 0
let frame = 0
let dragStartX = 0
let dragStartScroll = 0
let dragMoved = false

function copyWidth(el: HTMLElement) {
  return el.scrollWidth / COPIES
}

function step(time: number) {
  const el = root.value
  if (el) {
    const elapsed = Math.min(time - lastTime, MAX_FRAME_MS)
    lastTime = time
    // the value differs from ours only when a finger or the mouse moved the track
    if (Math.abs(el.scrollLeft - position) > 1) {
      position = el.scrollLeft
    }
    if (!stopped.value) {
      const loop = copyWidth(el)
      position += (SPEED * elapsed) / 1000
      position = loop + ((((position - loop) % loop) + loop) % loop)
      el.scrollLeft = position
    }
  }
  frame = requestAnimationFrame(step)
}

function onPointerEnter(event: PointerEvent) {
  hovered.value = event.pointerType === 'mouse'
}

function onPointerLeave() {
  hovered.value = false
}

function onPointerDown(event: PointerEvent) {
  const el = root.value
  if (event.pointerType === 'touch') {
    touched.value = true
  } else if (el && event.button === 0) {
    dragging.value = true
    dragMoved = false
    dragStartX = event.clientX
    dragStartScroll = el.scrollLeft
    window.addEventListener('pointermove', onDragMove)
    window.addEventListener('pointerup', onDragEnd)
  }
}

function onDragMove(event: PointerEvent) {
  const el = root.value
  if (!el) {
    return
  }
  const shift = event.clientX - dragStartX
  dragMoved ||= Math.abs(shift) > DRAG_THRESHOLD
  el.scrollLeft = dragStartScroll - shift
}

function onDragEnd() {
  dragging.value = false
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragEnd)
}

// a drag that ends over a button must not press it
function onClickCapture(event: MouseEvent) {
  if (dragMoved) {
    event.stopPropagation()
    event.preventDefault()
    dragMoved = false
  }
}

function onDocumentPointerDown(event: PointerEvent) {
  if (!root.value?.contains(event.target as Node)) {
    touched.value = false
  }
}

function onItemClick(event: MouseEvent, product: CatalogProduct) {
  if (!(event.target as HTMLElement).closest('button')) {
    enlarged.value = product
  }
}

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    enlarged.value = null
  }
}

function onDescription(open: boolean) {
  openDescriptions.value += open ? 1 : -1
}

onMounted(() => {
  const el = root.value
  if (!el) {
    return
  }
  position = copyWidth(el)
  el.scrollLeft = position
  document.addEventListener('pointerdown', onDocumentPointerDown)
  document.addEventListener('keydown', closeOnEscape)
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    frame = requestAnimationFrame(step)
  }
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  document.removeEventListener('keydown', closeOnEscape)
  onDragEnd()
})
</script>

<template>
  <section
    class="section-ticker"
    aria-label="ТОП розділу"
  >
    <h2 class="section-ticker__title">ТОП розділу</h2>
    <div
      ref="root"
      :class="['section-ticker-track', { dragging }]"
      @pointerenter="onPointerEnter"
      @pointerleave="onPointerLeave"
      @pointerdown="onPointerDown"
      @click.capture="onClickCapture"
      @dragstart.prevent
    >
      <div
        v-for="copy in COPIES"
        :key="copy"
        class="section-ticker-track-copy"
        :aria-hidden="copy !== 2"
      >
        <div
          v-for="(product, index) in filled"
          :key="`${index}-${product.sku}`"
          class="section-ticker-track-copy-item"
          @click="onItemClick($event, product)"
        >
          <ProductCard
            :product="product"
            ticker
            @description="onDescription"
          />
        </div>
      </div>
    </div>
    <Teleport to="body">
      <div
        v-if="enlarged"
        class="section-ticker-enlarged"
        role="dialog"
        aria-modal="true"
        aria-label="Товар з ленти"
      >
        <div
          class="section-ticker-enlarged__backdrop"
          @click="enlarged = null"
        />
        <div class="section-ticker-enlarged-dialog">
          <button
            type="button"
            class="section-ticker-enlarged-dialog__close"
            aria-label="Закрити"
            @click="enlarged = null"
          >
            ×
          </button>
          <div class="section-ticker-enlarged-dialog-card">
            <ProductCard
              :key="enlarged.sku"
              :product="enlarged"
              ticker
            />
          </div>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.section-ticker {
  margin-bottom: 14px;
}

.section-ticker__title {
  margin: 0 0 8px;
  color: var(--color-text);
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-align: center;
  text-transform: uppercase;
}

.section-ticker-track {
  display: flex;
  overflow-x: auto;
  container-type: inline-size;
  scrollbar-width: none;
}

.section-ticker-track::-webkit-scrollbar {
  display: none;
}

.section-ticker-track.dragging {
  cursor: grabbing;
  user-select: none;
}

.section-ticker-track-copy {
  display: flex;
  flex: none;
  gap: 8px;
  padding-right: 8px;
}

/* zoom shrinks the card as a whole, text and gaps included, and keeps the layout size in step */
.section-ticker-track-copy-item {
  display: flex;
  flex: none;
  width: calc((100cqw - 10px) / 2);
  zoom: 0.55;
  cursor: pointer;
}

.section-ticker-track-copy-item > .product-card {
  flex: 1;
  min-width: 0;
}

@media (min-width: 640px) {
  .section-ticker-track-copy-item {
    width: calc((100cqw - 28px) / 3);
  }
}

@media (min-width: 960px) {
  .section-ticker-track-copy-item {
    width: calc((100cqw - 48px) / 4);
  }
}

.section-ticker-enlarged {
  position: fixed;
  inset: 0;
  z-index: 250;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.section-ticker-enlarged__backdrop {
  position: absolute;
  inset: 0;
  background: var(--color-backdrop);
}

.section-ticker-enlarged-dialog {
  position: relative;
  display: flex;
  flex-direction: column;
  width: min(320px, 100%);
  max-height: calc(100dvh - 32px);
}

.section-ticker-enlarged-dialog-card {
  overflow-y: auto;
  overscroll-behavior: contain;
  border-radius: var(--radius);
  box-shadow: var(--shadow-floating);
}

.section-ticker-enlarged-dialog-card :deep(.product-card) {
  background: #fff;
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}

.section-ticker-enlarged-dialog-card :deep(.product-card-image) {
  background: #fff;
}

.section-ticker-enlarged-dialog-card :deep(.product-card-image__picture) {
  padding: 0;
}

.section-ticker-enlarged-dialog__close {
  flex: none;
  align-self: flex-end;
  width: 32px;
  height: 32px;
  margin-bottom: 8px;
  padding: 0;
  background: var(--color-bg);
  border: 2px solid var(--color-line-strong);
  border-radius: 50%;
  color: var(--color-text-muted);
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
}

.section-ticker-enlarged-dialog__close:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 1px;
}
</style>
