<script setup lang="ts">
defineProps<{ title: string; points: string[] }>()
const isOpen = defineModel<boolean>('open', { required: true })
</script>

<template>
  <UModal
    v-model:open="isOpen"
    :title="title"
  >
    <template #body>
      <HelpPoints :points="points" />
    </template>
    <template #footer>
      <UButton
        to="/help"
        label="Вся помощь"
        color="neutral"
        variant="ghost"
        trailing-icon="i-lucide-chevron-right"
        @click="isOpen = false"
      />
    </template>
  </UModal>
</template>
