<script setup lang="ts">
const { certificate } = useSiteConfig()
</script>

<template>
  <img
    class="certificate-card"
    :src="certificate?.image"
    alt=""
    width="768"
    height="512"
  />
</template>

<style scoped>
.certificate-card {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 6px;
}
</style>
