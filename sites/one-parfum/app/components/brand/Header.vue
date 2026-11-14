<script setup lang="ts">
import logo from '~/assets/images/logo.webp'
import team from '~/assets/images/team.webp'

const { brand } = useAppConfig()
</script>

<template>
  <HeaderBar>
    <div class="brand-header">
      <p class="brand-header__since">Працюємо з 2005 року</p>
      <img
        class="brand-header__logo"
        :src="logo"
        width="408"
        height="300"
        :alt="brand.name"
      />
      <figure class="brand-header-team">
        <img
          class="brand-header-team__photo"
          :src="team"
          width="640"
          height="426"
          alt="Команда магазину в офісі"
        />
        <figcaption class="brand-header-team__caption">Наша команда</figcaption>
      </figure>
      <HeaderAddresses />
    </div>
    <LiveChat />
    <p class="brand-header-ask">Маєте питання?</p>
    <div class="brand-header-actions">
      <SearchPicker kind="note" />
      <SearchPicker kind="brand" />
    </div>
  </HeaderBar>
</template>

<style scoped>
.brand-header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
}

.brand-header__since {
  grid-column: 1 / -1;
  margin: 0 0 6px;
  color: var(--color-text);
  font-size: 10px;
  font-weight: 600;
  text-align: center;
}

.brand-header__logo {
  display: block;
  width: 100%;
  max-width: 156px;
  height: auto;
}

.brand-header-team {
  width: 140px;
  margin: 0 6px 0 0;
}

.brand-header-team__photo {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 6px;
}

.brand-header-team__caption {
  margin-top: 4px;
  color: var(--color-text);
  font-size: 9px;
  font-weight: 600;
  text-align: center;
  white-space: nowrap;
}

.brand-header-ask {
  margin: 6px 0 0;
  color: var(--color-text);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
}

.brand-header-ask::before {
  display: block;
  font-size: 16px;
  line-height: 1;
  animation: brand-header-ask-bob 1.2s ease-in-out infinite;
  content: '↑';
}

@keyframes brand-header-ask-bob {
  50% {
    transform: translateY(-4px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .brand-header-ask::before {
    animation: none;
  }
}

.brand-header-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 12px;
  max-width: 760px;
  margin: 12px auto 0;
}

@media (min-width: 640px) {
  .brand-header {
    max-width: 520px;
    margin-right: auto;
    margin-left: auto;
  }

  .brand-header__since {
    font-size: 13px;
  }

  .brand-header__logo {
    max-width: 219px;
  }

  .brand-header-team {
    width: 210px;
    margin-right: 0;
  }

  .brand-header-team__caption,
  .brand-header-ask {
    font-size: 12px;
  }
}

@media (min-width: 1100px) {
  .brand-header {
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    column-gap: 48px;
    max-width: 1040px;
  }

  .brand-header__since {
    grid-row: 1;
    grid-column: 2;
    align-self: end;
    margin-bottom: 10px;
    text-align: left;
  }

  .brand-header__logo {
    grid-row: 1 / span 2;
    grid-column: 1;
    max-width: 260px;
  }

  .brand-header-team {
    grid-row: 1 / span 2;
    grid-column: 3;
    width: 320px;
  }
}
</style>
