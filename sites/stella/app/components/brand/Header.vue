<script setup lang="ts">
import logo from '~/assets/images/logo-clear.webp'
import ownerPhoto from '~/assets/images/owner.webp'
import teamPhoto from '~/assets/images/team.webp'

const { brand } = useAppConfig()
</script>

<template>
  <HeaderBar>
    <div class="team-header">
      <figure class="team-header-photo">
        <div class="team-header-photo__frame">
          <img
            class="team-header-photo__picture owner"
            :src="ownerPhoto"
            width="700"
            height="1050"
            alt="Власник"
          />
          <img
            class="team-header-photo__picture team"
            :src="teamPhoto"
            width="1200"
            height="696"
            alt="Наша команда"
          />
          <img
            class="team-header-photo__logo"
            :src="logo"
            width="1200"
            height="514"
            :alt="brand.name"
          />
        </div>
        <figcaption class="team-header-photo__captions">
          <span class="team-header-photo__caption">ВЛАСНИК</span>
          <span class="team-header-photo__caption">НАША КОМАНДА</span>
        </figcaption>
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
      <SampleLeads class="team-header__samples" />
    </div>
    <div class="brand-header-actions">
      <SearchPicker kind="note" />
      <SearchPicker kind="brand" />
      <PriceFilter class="brand-header-actions__price" />
    </div>
  </HeaderBar>
</template>
