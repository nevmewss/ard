<script setup lang="ts">
import type { Address } from '@limans/domain/site-settings'

const { items = null } = defineProps<{ items?: Address[] | null }>()
const { addresses } = useSettings()
const shown = computed(() => items ?? addresses())

const FLAGS = [
  { prefix: 'США', flag: 'us' },
  { prefix: 'Польща', flag: 'pl' },
]

function flagOf(name: string) {
  return FLAGS.find(({ prefix }) => name.startsWith(prefix))?.flag
}
</script>

<template>
  <ul
    v-if="shown.length"
    class="header-addresses"
    aria-label="Адреси"
  >
    <li
      v-for="address in shown"
      :key="address.name"
      class="header-addresses-item"
    >
      <svg
        class="header-addresses-item__pin"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"
        />
      </svg>
      <span class="header-addresses-item-text">
        <span class="header-addresses-item-text__name">
          {{ address.name }}
          <span
            v-if="flagOf(address.name)"
            :class="['header-addresses-item-text__flag', flagOf(address.name)]"
            aria-hidden="true"
          />
        </span>
        <span>{{ address.line }}</span>
      </span>
    </li>
  </ul>
</template>

<style scoped>
.header-addresses {
  display: grid;
  gap: 7px;
  margin: 2px 0 0;
  padding: 0;
  color: var(--color-text);
  font-size: 9.5px;
  line-height: 1.3;
  list-style: none;
}

.header-addresses-item {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  min-width: 0;
}

.header-addresses-item__pin {
  flex: 0 0 12px;
  width: 12px;
  height: 12px;
  margin-top: 1px;
}

.header-addresses-item-text {
  display: grid;
  min-width: 0;
}

.header-addresses-item-text__name {
  font-weight: 700;
}

.header-addresses-item-text__flag {
  display: inline-block;
  width: 16px;
  height: 11px;
  margin-left: 4px;
  vertical-align: -1px;
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 35%);
}

.header-addresses-item-text__flag.us {
  background:
    linear-gradient(#3c3b6e, #3c3b6e) 0 0 / 44% 54% no-repeat,
    repeating-linear-gradient(#b22234 0 calc(100% / 13), #fff calc(100% / 13) calc(200% / 13));
}

.header-addresses-item-text__flag.pl {
  background: linear-gradient(#fff 50%, #dc143c 50%);
}

@media (min-width: 640px) {
  .header-addresses {
    gap: 9px;
    font-size: 12px;
  }

  .header-addresses-item__pin {
    flex-basis: 14px;
    width: 14px;
    height: 14px;
  }
}
</style>
