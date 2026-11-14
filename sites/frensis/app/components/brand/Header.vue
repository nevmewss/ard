<script setup lang="ts">
import logo from '~/assets/images/logo-clear.webp'
import teamPhoto from '~/assets/images/team.webp'

const { brand } = useAppConfig()
</script>

<template>
  <HeaderBar>
    <div class="team-header">
      <figure class="team-header-photo">
        <div class="team-header-photo__frame">
          <img
            class="team-header-photo__picture"
            :src="teamPhoto"
            width="1440"
            height="966"
            alt="Наші співробітники"
          />
          <img
            class="team-header-photo__logo"
            :src="logo"
            width="840"
            height="526"
            :alt="brand.name"
          />
        </div>
        <figcaption class="team-header-photo__caption">Наші співробітники</figcaption>
      </figure>
      <p class="team-header__hours">
        ПРАЦЮЄМО ЦІЛОДОБОВО 24/7
        <svg
          class="team-header__clock"
          viewBox="0 0 32 32"
          aria-hidden="true"
          focusable="false"
        >
          <circle
            cx="16"
            cy="16"
            r="13"
          />
          <path d="M16 8.5V16l5 3.5" />
          <circle
            class="team-header__clock-dot"
            cx="16"
            cy="16"
            r="1.6"
          />
        </svg>
      </p>
      <HeaderAddresses class="team-header__stores" />
      <WholesaleLead class="team-header__wholesale" />
    </div>
    <div class="brand-header-actions">
      <SearchPicker kind="note" />
      <SearchPicker kind="brand" />
      <PriceFilter class="brand-header-actions__price" />
    </div>
  </HeaderBar>
</template>
