<script setup lang="ts">
import { helpBasics, helpTopicForPath } from '~/lib/help'

const route = useRoute()
const isOpen = ref(false)
const topic = computed(() => helpTopicForPath(route.path) ?? { title: 'Главное', points: helpBasics })
</script>

<template>
  <UTooltip
    text="Как это работает"
    :delay-duration="0"
  >
    <UButton
      icon="i-lucide-circle-help"
      color="neutral"
      variant="ghost"
      :aria-label="`Как это работает, ${topic.title}`"
      @click="isOpen = true"
    />
  </UTooltip>
  <HelpTopicModal
    v-model:open="isOpen"
    :title="topic.title"
    :points="topic.points"
  />
</template>
