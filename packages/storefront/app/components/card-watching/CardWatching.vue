<script setup lang="ts">
const EVERY_MS = 5000

const { sku, isTop } = defineProps<{ sku: string; isTop: boolean }>()
const { range: settingRange } = useSettings()
const clock = useClock()
const count = ref<number | null>(null)
let nextAt = 0

function range() {
  return settingRange(isTop ? 'card.watchingTop' : 'card.watchingRegular')
}

function load() {
  const current = range()
  count.value = current ? randomInt(...current) : null
  nextAt = Date.now() + randomInt(0, EVERY_MS)
}

onMounted(load)
watch(() => sku, load)
watch(clock, now => {
  const current = range()
  if (count.value === null || !current || now < nextAt) {
    return
  }
  count.value = randomIntExcept(...current, count.value)
  nextAt = now + EVERY_MS
})
</script>

<template>
  <span
    v-show="count !== null"
    class="card-watching"
  >
    <span
      class="card-watching__eyes"
      aria-hidden="true"
    >
      👀
    </span>
    <span class="card-watching__text">Зараз дивляться</span>
    <span class="card-watching__count">{{ count }} чол.</span>
  </span>
</template>

<style scoped>
/* The card makes room for the badge from the start, so nothing shifts when the count appears after mount */
:global(.product-card:has(.card-watching)) {
  margin-top: 15px;
}

.card-watching {
  position: absolute;
  top: -13.5px;
  left: -7.5px;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 1.5px 4px 2px;
  background: color-mix(in srgb, var(--color-bg) 45%, transparent);
  line-height: 1.15;
  text-align: center;
}

.card-watching__eyes {
  font-size: 27px;
  line-height: 1;
}

.card-watching__text {
  color: var(--color-text);
  font-size: 7.5px;
  font-weight: 700;
  white-space: nowrap;
}

.card-watching__count {
  color: var(--color-accent);
  font-size: 10.5px;
  font-weight: 800;
  animation: card-watching-blink 1s ease-in-out infinite alternate;
}

@keyframes card-watching-blink {
  to {
    opacity: 0.3;
  }
}
</style>
