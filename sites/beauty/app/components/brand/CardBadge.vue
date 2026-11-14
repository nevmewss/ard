<script setup lang="ts">
defineProps<{ sku: string; isTop: boolean }>()
</script>

<template>
  <CardWatching
    :sku="sku"
    :is-top="isTop"
  />
</template>
