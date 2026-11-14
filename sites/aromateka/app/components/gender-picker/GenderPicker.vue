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
      СТАТЬ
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
