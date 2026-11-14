<script setup lang="ts">
const genders = [
  { slug: 'women', title: 'Жіночі' },
  { slug: 'men', title: 'Чоловічі' },
  { slug: 'unisex', title: 'Унісекс' },
]
const isOpen = ref(false)
const root = useTemplateRef('root')

function closeOutside(event: MouseEvent) {
  if (isOpen.value && !root.value?.contains(event.target as Node)) {
    isOpen.value = false
  }
}

onMounted(() => document.addEventListener('click', closeOutside))
onBeforeUnmount(() => document.removeEventListener('click', closeOutside))
</script>

<template>
  <div
    ref="root"
    class="gender-picker"
  >
    <button
      type="button"
      class="gender-picker__toggle"
      :aria-expanded="isOpen"
      @click="isOpen = !isOpen"
    >
      Фільтр по статі
    </button>
    <div
      v-if="isOpen"
      class="gender-picker-panel"
      role="group"
      aria-label="Стать"
    >
      <NuxtLink
        v-for="gender in genders"
        :key="gender.slug"
        :to="`/catalog/${gender.slug}#catalog`"
        class="gender-picker-panel__item"
        @click="isOpen = false"
      >
        {{ gender.title }}
      </NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.gender-picker {
  position: relative;
}

.gender-picker__toggle {
  width: 100%;
  min-height: 46px;
  padding: 10px 12px;
  background: var(--color-action);
  border: 0;
  color: var(--color-action-text);
  font-family: inherit;
  font-size: 14px;
  font-weight: 700;
  text-align: center;
  text-transform: uppercase;
  cursor: pointer;
}

.gender-picker-panel {
  display: grid;
  gap: 4px;
  padding: 8px;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-raised);
}

.gender-picker-panel__item {
  padding: 8px;
  border-bottom: 1px solid var(--color-line);
  color: var(--color-text);
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
}

.gender-picker-panel__item:last-child {
  border-bottom: 0;
}

.gender-picker-panel__item:hover,
.gender-picker-panel__item:focus-visible {
  color: var(--color-accent);
}
</style>
