<script setup lang="ts">
const { sku } = defineProps<{ sku: string }>()

type Kind = 'heart' | 'up' | 'down'

const REACTIONS: { kind: Kind; icon: string }[] = [
  { kind: 'heart', icon: '❤️' },
  { kind: 'up', icon: '👍' },
  { kind: 'down', icon: '👎' },
]

const isHome = computed(() => useRoute().path === '/')
const pressed = ref<Record<Kind, boolean>>({ heart: false, up: false, down: false })

const base = computed<Record<Kind, number>>(() => {
  const seed = [...sku].reduce((acc, char) => (31 * acc + char.charCodeAt(0)) >>> 0, 17)
  return {
    heart: (isHome.value ? 900 : 400) + (seed % (isHome.value ? 201 : 500)),
    up: (isHome.value ? 500 : 200) + ((seed >>> 3) % (isHome.value ? 201 : 300)),
    down: 1 + ((seed >>> 7) % 20),
  }
})

function storageKey(kind: Kind): string {
  return `reaction:${sku}:${kind}`
}

function store(kind: Kind, value: boolean) {
  pressed.value[kind] = value
  try {
    if (value) {
      localStorage.setItem(storageKey(kind), '1')
    } else {
      localStorage.removeItem(storageKey(kind))
    }
  } catch {
    return
  }
}

function toggle(kind: Kind) {
  if (pressed.value[kind]) {
    store(kind, false)
    return
  }
  if (kind !== 'heart') {
    store(kind === 'up' ? 'down' : 'up', false)
  }
  store(kind, true)
}

function load() {
  for (const { kind } of REACTIONS) {
    try {
      pressed.value[kind] = localStorage.getItem(storageKey(kind)) === '1'
    } catch {
      pressed.value[kind] = false
    }
  }
}

onMounted(load)
watch(() => sku, load)
</script>

<template>
  <div class="card-reactions">
    <button
      v-for="reaction in REACTIONS"
      :key="reaction.kind"
      type="button"
      class="card-reactions__button"
      :aria-pressed="pressed[reaction.kind]"
      @click="toggle(reaction.kind)"
    >
      {{ reaction.icon }}
      <span>{{ base[reaction.kind] + (pressed[reaction.kind] ? 1 : 0) }}</span>
    </button>
  </div>
</template>

<style scoped>
.card-reactions {
  display: flex;
  justify-content: center;
  gap: 5px;
  margin: 7px 0 10px;
}

.card-reactions__button {
  padding: 4px 7px;
  background: #fff;
  border: 1px solid #e3e3e3;
  border-radius: 999px;
  color: #242424;
  font-family: inherit;
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
}

.card-reactions__button[aria-pressed='true'] {
  background: #fff1f3;
  border-color: var(--color-accent);
  color: var(--color-accent);
}
</style>
