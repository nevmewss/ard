<script setup lang="ts">
defineProps<{ logo: string; logoWidth: number; logoHeight: number }>()

const { brand } = useAppConfig()
</script>

<template>
  <div class="header-brand">
    <img
      class="header-brand__logo"
      :src="logo"
      :width="logoWidth"
      :height="logoHeight"
      :alt="brand.name"
    />
    <div class="header-brand-facts">
      <span>Працюємо з 2011 року</span>
      <span class="header-brand-facts-origin">
        Парфуми з USA
        <svg
          class="header-brand-facts-origin__flag"
          viewBox="0 0 190 100"
          aria-hidden="true"
          focusable="false"
        >
          <rect
            width="190"
            height="100"
            fill="#b22234"
          />
          <path
            d="M0 11.54h190M0 26.92h190M0 42.31h190M0 57.69h190M0 73.08h190M0 88.46h190"
            stroke="#fff"
            stroke-width="7.69"
          />
          <rect
            width="76"
            height="53.85"
            fill="#3c3b6e"
          />
        </svg>
      </span>
    </div>
  </div>
</template>

<style scoped>
.header-brand {
  min-width: 0;
  max-width: 300px;
}

.header-brand__logo {
  display: block;
  width: auto;
  max-width: 100%;
  height: 100px;
  margin: 0 auto;
}

.header-brand-facts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 2px 4px;
  margin-top: 3px;
  color: var(--color-text);
  font-size: 9.5px;
  font-weight: 600;
}

.header-brand-facts-origin {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}

.header-brand-facts-origin__flag {
  width: 19px;
  height: 10px;
}

@media (min-width: 640px) {
  .header-brand__logo {
    height: 130px;
  }

  .header-brand-facts {
    font-size: 12px;
  }
}
</style>
