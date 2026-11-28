<script setup lang="ts" generic="T">
const props = withDefaults(
  defineProps<{
    items: T[]
    itemKey: (item: T) => string | number
    disabled?: boolean
    dragAnywhere?: boolean
    handleLabel?: string
  }>(),
  { handleLabel: 'Перетащить, изменить порядок' }
)
const emit = defineEmits<{ 'update:items': [items: T[]] }>()
defineSlots<{ default(props: { item: T; index: number; move: (shift: number) => void }): unknown }>()

type Drag = {
  pointerId: number
  index: number
  target: number
  startY: number
  lastY: number
  startScroll: number
  scroller: HTMLElement
  rows: HTMLElement[]
  centers: number[]
  slot: number
  frame: number
  moved: boolean
}

const EDGE = 60
const DRAG_THRESHOLD = 4
const SLIDE_MS = 150

const list = ref<HTMLElement | null>(null)
const lifted = ref<number | null>(null)
let drag: Drag | null = null

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function scrollerOf(element: HTMLElement): HTMLElement {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node)
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) {
      return node
    }
  }
  return document.scrollingElement as HTMLElement
}

function moved(from: number, to: number): T[] {
  const next = [...props.items]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item!)
  return next
}

function slide(tops: Map<HTMLElement, number>) {
  if (reducedMotion()) {
    return
  }
  for (const [row, top] of tops) {
    const shift = top - row.getBoundingClientRect().top
    if (shift) {
      row.animate([{ transform: `translateY(${shift}px)` }, { transform: 'translateY(0)' }], {
        duration: SLIDE_MS,
        easing: 'ease',
      })
    }
  }
}

function move(index: number, shift: number) {
  const target = index + shift
  const rows = list.value ? ([...list.value.children] as HTMLElement[]) : []
  if (target < 0 || target >= props.items.length || !rows[index] || !rows[target]) {
    return
  }
  const tops = new Map([rows[index], rows[target]].map(row => [row!, row!.getBoundingClientRect().top]))
  const focused = rows[index]!.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null
  emit('update:items', moved(index, target))
  void nextTick(() => {
    slide(tops)
    if (focused) {
      refocus(rows[index]!, focused)
    }
  })
}

// Vue moves the focused row's node when it goes up, and the browser drops focus from a moved or newly disabled button
function refocus(row: HTMLElement, focused: HTMLElement) {
  const buttons = [...row.querySelectorAll('button')]
  const at = buttons.indexOf(focused as HTMLButtonElement)
  const candidates = at < 0 ? [focused] : [focused, ...buttons.slice(0, at).reverse(), ...buttons.slice(at + 1)]
  candidates
    .find(element => element.isConnected && !(element as HTMLButtonElement).disabled)
    ?.focus({ preventScroll: true })
}

function layout(state: Drag) {
  const shift = state.lastY - state.startY + state.scroller.scrollTop - state.startScroll
  const center = state.centers[state.index]! + shift
  state.target = state.centers.filter((other, i) => i !== state.index && other < center).length
  const transition = reducedMotion() ? '' : `transform ${SLIDE_MS}ms ease`
  state.rows.forEach((row, i) => {
    if (i === state.index) {
      row.style.transform = `translateY(${shift}px)`
      return
    }
    const down = state.target < state.index && i >= state.target && i < state.index
    const up = state.target > state.index && i > state.index && i <= state.target
    row.style.transition = transition
    row.style.transform = down ? `translateY(${state.slot}px)` : up ? `translateY(${-state.slot}px)` : ''
  })
}

function autoScroll() {
  const state = drag
  if (!state) {
    return
  }
  const box =
    state.scroller === document.scrollingElement
      ? { top: 0, bottom: window.innerHeight }
      : state.scroller.getBoundingClientRect()
  const top = Math.max(box.top, 0)
  const bottom = Math.min(box.bottom, window.innerHeight)
  const depth =
    state.lastY < top + EDGE ? state.lastY - top - EDGE : state.lastY > bottom - EDGE ? state.lastY - bottom + EDGE : 0
  if (depth) {
    state.scroller.scrollTop += Math.round(Math.max(-EDGE, Math.min(EDGE, depth)) / 4)
  }
  layout(state)
  state.frame = requestAnimationFrame(autoScroll)
}

function onPointerDown(event: PointerEvent, index: number) {
  const target = event.target as HTMLElement
  const fromHandle = Boolean(target.closest('.sortable-list__handle'))
  const fromRow =
    props.dragAnywhere && event.pointerType === 'mouse' && !target.closest('button, a, input, textarea, select')
  if (props.disabled || drag || !event.isPrimary || event.button !== 0 || !list.value || !(fromHandle || fromRow)) {
    return
  }
  event.preventDefault()
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  const rows = [...list.value.children] as HTMLElement[]
  const rects = rows.map(row => row.getBoundingClientRect())
  const scroller = scrollerOf(list.value)
  const gap = rects.length > 1 ? rects[1]!.top - rects[0]!.bottom : 0
  drag = {
    pointerId: event.pointerId,
    index,
    target: index,
    startY: event.clientY,
    lastY: event.clientY,
    startScroll: scroller.scrollTop,
    scroller,
    rows,
    centers: rects.map(rect => rect.top + rect.height / 2),
    slot: rects[index]!.height + gap,
    frame: 0,
    moved: false,
  }
}

function onPointerMove(event: PointerEvent) {
  if (!drag || event.pointerId !== drag.pointerId) {
    return
  }
  drag.lastY = event.clientY
  if (!drag.moved) {
    if (Math.abs(drag.lastY - drag.startY) < DRAG_THRESHOLD) {
      return
    }
    drag.moved = true
    lifted.value = drag.index
    drag.frame = requestAnimationFrame(autoScroll)
  }
  layout(drag)
}

function finish(event: PointerEvent, commit: boolean) {
  const state = drag
  if (!state || event.pointerId !== state.pointerId) {
    return
  }
  drag = null
  if (!state.moved) {
    return
  }
  lifted.value = null
  cancelAnimationFrame(state.frame)
  const row = state.rows[state.index]!
  const tops = new Map([[row, row.getBoundingClientRect().top]])
  for (const each of state.rows) {
    each.style.transition = ''
    each.style.transform = ''
  }
  if (commit && state.target !== state.index) {
    emit('update:items', moved(state.index, state.target))
    void nextTick(() => slide(tops))
  } else {
    slide(tops)
  }
}
</script>

<template>
  <ul
    ref="list"
    class="sortable-list"
    :class="{ dragging: lifted !== null }"
  >
    <li
      v-for="(item, index) in items"
      :key="itemKey(item)"
      class="sortable-list__row"
      :class="{ lifted: lifted === index, anywhere: dragAnywhere && !disabled }"
      @pointerdown="event => onPointerDown(event, index)"
      @pointermove="onPointerMove"
      @pointerup="event => finish(event, true)"
      @pointercancel="event => finish(event, false)"
      @lostpointercapture="event => finish(event, false)"
    >
      <span
        v-if="!disabled"
        class="sortable-list__handle"
        :aria-label="handleLabel"
      >
        <UIcon
          name="i-lucide-grip-vertical"
          class="sortable-list__handle-icon"
        />
      </span>
      <slot
        :item="item"
        :index="index"
        :move="(shift: number) => move(index, shift)"
      />
    </li>
  </ul>
</template>

<style scoped>
.sortable-list {
  display: flex;
  flex-direction: column;
}

.sortable-list.dragging {
  cursor: grabbing;
  user-select: none;
}

.sortable-list__row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sortable-list__row.anywhere {
  cursor: grab;
}

.sortable-list__row.lifted {
  position: relative;
  z-index: 1;
  background: var(--ui-bg);
  box-shadow: 0 6px 16px oklch(0 0 0 / 0.16);
  cursor: grabbing;
}

.sortable-list__handle {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  align-self: stretch;
  justify-content: center;
  width: 32px;
  border-radius: var(--ui-radius);
  color: var(--ui-text-muted);
  cursor: grab;
  touch-action: none;
}

.sortable-list__handle:hover {
  background: var(--ui-bg-elevated);
  color: var(--ui-text);
}

.sortable-list__handle-icon {
  width: var(--sortable-handle-icon, 20px);
  height: var(--sortable-handle-icon, 20px);
}
</style>
