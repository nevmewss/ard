<script setup lang="ts">
defineProps<{ sku: string }>()
</script>

<template>
  <CardReactions :sku="sku" />
</template>
