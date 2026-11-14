<script setup lang="ts">
import { certificateLine } from '@limans/domain/order-total'
import { formatPrice } from '@limans/domain/price'

const { title, price } = certificateLine()
const { remove } = useCertificate()
</script>

<template>
  <div class="certificate-line">
    <CertificateCard class="certificate-line__thumb" />
    <div class="certificate-line-info">
      <p class="certificate-line-info__name">{{ title }}</p>
      <button
        type="button"
        class="certificate-line-info__remove"
        @click="remove"
      >
        Видалити
      </button>
    </div>
    <p class="certificate-line__price">{{ formatPrice(price) }}</p>
  </div>
</template>

<style scoped>
.certificate-line {
  display: grid;
  grid-template-columns: 68px minmax(0, 1fr) auto;
  align-items: center;
  gap: 11px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--color-line);
}

.certificate-line__thumb {
  width: 68px;
}

.certificate-line-info__name {
  margin: 0 0 8px;
  color: var(--color-text);
  font-size: 14px;
  font-weight: 800;
  line-height: 1.25;
}

.certificate-line-info__remove {
  min-height: 32px;
  padding: 7px 12px;
  background: var(--color-accent);
  border: 1px solid var(--color-accent);
  border-radius: var(--radius-sm);
  color: var(--color-inverse-text);
  font-family: inherit;
  font-size: 12px;
  font-weight: 800;
  line-height: 1;
  text-transform: uppercase;
  cursor: pointer;
}

.certificate-line__price {
  margin: 0;
  color: var(--color-text);
  font-size: 15px;
  font-weight: 800;
  white-space: nowrap;
}

@media (max-width: 520px) {
  .certificate-line {
    grid-template-columns: 58px minmax(0, 1fr) auto;
    gap: 9px;
  }

  .certificate-line__thumb {
    width: 58px;
  }

  .certificate-line-info__name {
    font-size: 13px;
  }

  .certificate-line__price {
    font-size: 14px;
  }
}
</style>
