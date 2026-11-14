<script setup lang="ts">
defineProps<{ extras: CabinetExtra[] }>()

const ICONS: Partial<Record<CabinetExtraKind, string>> = {
  bottle: '🧪',
  spray: '💧',
  packing: '📦',
  set: '★',
  fop: '%',
  discount: '%',
  shipping: '🚚',
  other: '+',
}
const TAGS: Partial<Record<CabinetExtraKind, string>> = {
  prize: 'подарунок',
  certificate: 'сертифікат',
}

function amountText(extra: CabinetExtra): string {
  return extra.amount < 0 ? `-${cabinetPrice(-extra.amount)}` : cabinetPrice(extra.amount)
}
</script>

<template>
  <ul
    v-if="extras.length"
    class="cabinet-extras"
  >
    <li
      v-for="(extra, index) in extras"
      :key="index"
      :class="['cabinet-extras-row', extra.kind]"
    >
      <svg
        v-if="extra.kind === 'prize'"
        class="cabinet-extras-row__icon"
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <rect
          x="3.5"
          y="9"
          width="17"
          height="11.5"
          rx="1.5"
        />
        <path
          d="M3 9h18M12 9v11.5M12 9c-1-4.5-5.5-4.5-5.5-1.8C6.5 9 9 9 12 9Zm0 0c1-4.5 5.5-4.5 5.5-1.8C17.5 9 15 9 12 9Z"
        />
      </svg>
      <svg
        v-else-if="extra.kind === 'certificate'"
        class="cabinet-extras-row__icon"
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M6 3.5h8.5L19 8v12.5H6Z" />
        <path d="M14 3.5V8.5h5M9 12.5h7M9 16h7" />
      </svg>
      <span
        v-else
        class="cabinet-extras-row__icon"
        aria-hidden="true"
      >
        {{ ICONS[extra.kind] }}
      </span>
      <span class="cabinet-extras-row__name">
        {{ extra.label }}
        <small v-if="extra.count">× {{ extra.count }}</small>
        <em
          v-if="TAGS[extra.kind]"
          class="cabinet-extras-row__tag"
        >
          {{ TAGS[extra.kind] }}
        </em>
      </span>
      <strong class="cabinet-extras-row__amount">{{ amountText(extra) }}</strong>
    </li>
  </ul>
</template>

<style scoped>
.cabinet-extras {
  margin: 0;
  padding: 6px 12px;
  background: color-mix(in srgb, var(--color-text) 5%, transparent);
  border-radius: 14px !important;
  list-style: none;
}

.cabinet-extras-row {
  display: grid;
  grid-template-columns: 20px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  padding: 5px 0;
  color: var(--color-text-muted);
  font-size: 13px;
  line-height: 1.3;
}

.cabinet-extras-row__icon {
  display: grid;
  place-items: center;
  font-size: 13px;
  line-height: 1;
}

.cabinet-extras-row.prize .cabinet-extras-row__icon,
.cabinet-extras-row.certificate .cabinet-extras-row__icon,
.cabinet-extras-row.set .cabinet-extras-row__icon,
.cabinet-extras-row.fop .cabinet-extras-row__icon,
.cabinet-extras-row.discount .cabinet-extras-row__icon {
  color: var(--cx-accent, var(--color-accent));
  font-weight: 800;
}

.cabinet-extras-row__name small {
  margin-left: 2px;
  font-size: 12px;
}

.cabinet-extras-row__tag {
  display: inline-block;
  margin-left: 6px;
  padding: 2px 8px;
  background: color-mix(in srgb, var(--cx-accent, var(--color-accent)) 18%, transparent);
  border-radius: 999px !important;
  color: var(--cx-accent, var(--color-accent));
  font-size: 11px;
  font-style: normal;
  font-weight: 700;
  line-height: 1.2;
  vertical-align: 1px;
}

.cabinet-extras-row__amount {
  color: var(--color-text);
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
}

.cabinet-extras-row.fop .cabinet-extras-row__amount,
.cabinet-extras-row.discount .cabinet-extras-row__amount {
  color: var(--cx-good, #18803a);
}
</style>
