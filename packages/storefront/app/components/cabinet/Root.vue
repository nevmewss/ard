<script setup lang="ts">
const { state, close } = useCabinet()
useCabinetRefresh()

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    close()
  }
}

watch(
  () => state.open,
  open => {
    document.body.style.overflow = open ? 'hidden' : ''
    if (open) {
      document.addEventListener('keydown', closeOnEscape)
    } else {
      document.removeEventListener('keydown', closeOnEscape)
    }
  }
)
</script>

<template>
  <CabinetView4 v-if="state.open" />
</template>
