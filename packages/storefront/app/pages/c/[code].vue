<script setup lang="ts">
const route = useRoute()
const token = computed(() => String(route.params.code))

useSeoMeta({ robots: 'noindex, nofollow' })
</script>

<template>
  <CabinetConfirm :token="token" />
</template>
