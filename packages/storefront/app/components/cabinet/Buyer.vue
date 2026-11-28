<script setup lang="ts">
const { state } = useCabinet()

// a word wider than the narrow menu tile is cut with an ellipsis on its own line rather than broken mid-word
const nameLines = computed(() => {
  const [first, ...rest] = (state.buyer?.name.trim() ?? '').split(/\s+/)
  return [first, rest.join(' ')].filter(Boolean)
})
const phone = computed(() => {
  const digits = state.buyer?.phone ?? ''
  return [`${digits.slice(0, 3)} ${digits.slice(3, 6)}`, `${digits.slice(6, 8)} ${digits.slice(8, 10)}`]
})
</script>

<template>
  <span
    v-if="state.buyer"
    class="cabinet-buyer"
  >
    <span
      v-if="nameLines.length"
      class="cabinet-buyer-name"
    >
      <span
        v-for="line in nameLines"
        :key="line"
        class="cabinet-buyer-name__line"
      >
        {{ line }}
      </span>
    </span>
    <span class="cabinet-buyer__phone">
      <span
        v-for="part in phone"
        :key="part"
        class="cabinet-buyer__phone-part"
      >
        {{ part }}
      </span>
    </span>
  </span>
</template>

<style scoped>
.cabinet-buyer {
  display: flex;
  flex-direction: column;
  align-items: center;
  align-self: stretch;
  gap: 1px;
  min-width: 0;
  margin-bottom: 3px;
  color: var(--color-text);
  font-family: inherit;
  text-align: center;
}

/* minmax(0, 1fr) keeps a long name from widening menu tiles of sites that set plain fr columns */
.cabinet-buyer-name {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  max-width: 100%;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: -0.2px;
  line-height: 1.15;
}

.cabinet-buyer-name__line {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cabinet-buyer__phone {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  column-gap: 0.25em;
  font-size: 9px;
  font-weight: 600;
  letter-spacing: -0.3px;
  line-height: 1.15;
  opacity: 0.8;
}

.cabinet-buyer__phone-part {
  white-space: nowrap;
}
</style>
