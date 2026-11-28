<script setup lang="ts">
const { volume } = defineProps<{ volume: string }>()
const glassId = useId()
const wide = computed(() => volume.length > 2)
</script>

<template>
  <svg
    viewBox="0 0 90 110"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <linearGradient
        :id="glassId"
        x1="0"
        x2="1"
      >
        <stop
          offset="0"
          stop-color="#f3dfb8"
        />
        <stop
          offset=".5"
          stop-color="#fff6e3"
        />
        <stop
          offset="1"
          stop-color="#e0c48f"
        />
      </linearGradient>
    </defs>
    <rect
      x="33"
      y="2"
      width="24"
      height="20"
      rx="4"
      fill="#0c0c0c"
    />
    <rect
      x="38"
      y="22"
      width="14"
      height="10"
      fill="#b8b0a4"
    />
    <rect
      x="12"
      y="32"
      width="66"
      height="74"
      rx="16"
      :fill="`url(#${glassId})`"
      stroke="#0c0c0c"
      stroke-width="3"
    />
    <rect
      x="22"
      y="44"
      width="8"
      height="46"
      rx="4"
      fill="#fff"
      opacity=".7"
    />
    <rect
      :x="wide ? 24 : 30"
      y="60"
      :width="wide ? 52 : 40"
      height="22"
      rx="4"
      fill="#0c0c0c"
    />
    <text
      x="50"
      y="76"
      text-anchor="middle"
      font-family="Arial"
      :font-size="wide ? 12 : 13"
      font-weight="900"
      fill="#fff"
    >
      {{ volume }} ml
    </text>
  </svg>
</template>
