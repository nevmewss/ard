<script setup lang="ts">
import { cabinetGiftLine } from '@limans/domain/cabinet'
import { PRIZE_PRICE } from '@limans/domain/order-total'
import { formatPrice } from '@limans/domain/price'
import { pushGiftLine } from '@limans/domain/push-offer'

// count: bottles of this volume, a gift push may give several (2 × 5 мл is one line for 2 UAH)
const { prize, push = false, count = 1 } = defineProps<{ prize: string; push?: boolean; count?: number }>()
const emit = defineEmits<{ remove: [] }>()
const title = computed(() => (push ? pushGiftLine(Number(prize)) : cabinetGiftLine(Number(prize))).title)
</script>

<template>
  <div class="prize-line">
    <PrizeBottle
      class="prize-line__thumb"
      :volume="prize"
    />
    <div class="prize-line-info">
      <p class="prize-line-info__name">{{ title }}</p>
      <p class="prize-line-info__meta">{{ prize }} мл{{ count > 1 ? ` × ${count}` : '' }}</p>
      <p class="prize-line-info__note">Аромат підбирає склад</p>
    </div>
    <p class="prize-line__price">{{ formatPrice(PRIZE_PRICE * count) }}</p>
    <button
      v-if="push"
      type="button"
      class="prize-line__remove"
      aria-label="Прибрати подарунок"
      @click="emit('remove')"
    >
      <svg
        viewBox="0 0 16 16"
        width="12"
        height="12"
        aria-hidden="true"
      >
        <path
          d="M3 3l10 10M13 3L3 13"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        />
      </svg>
    </button>
  </div>
</template>

<style scoped>
.prize-line {
  position: relative;
  display: grid;
  grid-template-columns: 68px minmax(0, 1fr) auto;
  align-items: center;
  gap: 11px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--color-line);
}

.prize-line__thumb {
  width: 68px;
  height: 76px;
  padding: 6px;
  background: color-mix(in srgb, var(--color-bg-soft) 40%, var(--color-bg));
  border-radius: var(--radius-sm);
}

.prize-line-info__name {
  margin: 0 0 5px;
  color: var(--color-text);
  font-size: 14px;
  font-weight: 800;
  line-height: 1.25;
}

.prize-line-info__meta {
  margin: 0 0 8px;
  color: var(--color-text-muted);
  font-size: 11px;
}

.prize-line-info__note {
  margin: -4px 0 7px;
  color: var(--color-text-muted);
  font-size: 11px;
  font-weight: 700;
}

.prize-line__price {
  margin: 0;
  color: var(--color-text);
  font-size: 15px;
  font-weight: 800;
  white-space: nowrap;
}

.prize-line__remove {
  position: absolute;
  top: -4px;
  right: -4px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  border-radius: 50%;
  color: var(--color-text-muted);
  cursor: pointer;
}

.prize-line__remove:hover,
.prize-line__remove:focus-visible {
  color: var(--color-accent);
}

@media (max-width: 520px) {
  .prize-line {
    grid-template-columns: 58px minmax(0, 1fr) auto;
    gap: 9px;
  }

  .prize-line__thumb {
    width: 58px;
    height: 68px;
  }

  .prize-line-info__name {
    font-size: 13px;
  }

  .prize-line__price {
    font-size: 14px;
  }
}
</style>
