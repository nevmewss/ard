<script setup lang="ts">
const { stage, enableNotifications, declineNotifications } = usePwa()
const asking = ref(false)

async function enable() {
  asking.value = true
  await enableNotifications()
  asking.value = false
}
</script>

<template>
  <div
    v-if="stage === 'consent'"
    class="pwa-consent"
    role="dialog"
    aria-modal="true"
    aria-labelledby="pwa-consent-title"
  >
    <div class="pwa-consent-card">
      <svg
        class="pwa-consent-card__icon"
        viewBox="0 0 24 24"
        width="40"
        height="40"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M6 9a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4" />
      </svg>
      <h2
        id="pwa-consent-title"
        class="pwa-consent-card__title"
      >
        Увімкніть сповіщення, щоб отримувати подарунки та знижки
      </h2>
      <div class="pwa-consent-card__buttons">
        <button
          type="button"
          class="pwa-consent-card__answer yes"
          :disabled="asking"
          @click="enable"
        >
          Так
        </button>
        <button
          type="button"
          class="pwa-consent-card__answer"
          :disabled="asking"
          @click="declineNotifications"
        >
          Ні
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pwa-consent {
  position: fixed;
  inset: 0;
  z-index: 390;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 16px 16px calc(16px + env(safe-area-inset-bottom, 0px));
  background: var(--color-backdrop);
}

.pwa-consent-card {
  width: 100%;
  max-width: 440px;
  padding: 24px 20px 16px;
  background: var(--color-bg);
  border-radius: 16px;
  box-shadow: var(--shadow-floating);
  color: var(--color-text);
  text-align: center;
}

.pwa-consent-card__icon {
  display: block;
  margin: 0 auto 12px;
  color: var(--color-accent);
}

.pwa-consent-card__title {
  margin: 0 0 20px;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.3;
}

.pwa-consent-card__buttons {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 8px;
}

.pwa-consent-card__answer {
  padding: 14px 12px;
  background: none;
  border: 1px solid var(--color-text-muted);
  border-radius: 10px;
  color: var(--color-text);
  font: 800 16px/1.2 var(--font-body);
  cursor: pointer;
}

.pwa-consent-card__answer.yes {
  background: var(--color-action);
  border-color: var(--color-action-line);
  color: var(--color-action-text);
}
</style>
