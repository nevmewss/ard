<script setup lang="ts">
const order = useOrderStore()
const { text } = useSettings()
const { submit } = useOrderSubmit()
const closeButton = useTemplateRef('closeButton')

const phone = computed(() => text('contacts.phone1'))
const viber = computed(() => text('contacts.viber'))

function digits(text: string): string {
  return text.replace(/\D/g, '')
}

function close() {
  order.failed = false
}

function retry() {
  order.failed = false
  submit()
}

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    close()
  }
}

watch(
  () => order.failed,
  async failed => {
    if (failed) {
      document.addEventListener('keydown', closeOnEscape)
      await nextTick()
      closeButton.value?.focus()
    } else {
      document.removeEventListener('keydown', closeOnEscape)
    }
  }
)
</script>

<template>
  <div
    v-if="order.failed"
    class="order-failure"
    role="alertdialog"
    aria-modal="true"
    aria-labelledby="order-failure-title"
    @click.self="close"
  >
    <div class="order-failure-card">
      <h2
        id="order-failure-title"
        class="order-failure-card__title"
      >
        Виникла помилка
      </h2>
      <p class="order-failure-card__text">
        Ваше замовлення не вдається оформити. Наберіть нас по телефону або напишіть у Viber
      </p>
      <a
        v-if="phone"
        class="order-failure-card__link"
        :href="`tel:+${digits(phone)}`"
      >
        Подзвонити {{ phone }}
      </a>
      <a
        class="order-failure-card__link viber"
        :href="`viber://chat?number=%2B${digits(viber)}`"
      >
        Написати у Viber {{ viber }}
      </a>
      <button
        type="button"
        class="order-failure-card__retry"
        @click="retry"
      >
        Спробувати ще раз
      </button>
      <button
        ref="closeButton"
        type="button"
        class="order-failure-card__close"
        @click="close"
      >
        Закрити
      </button>
    </div>
  </div>
</template>

<style scoped>
.order-failure {
  position: fixed;
  inset: 0;
  z-index: 400;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: color-mix(in srgb, var(--color-accent) 96%, transparent);
}

.order-failure-card {
  width: 100%;
  max-width: 440px;
  padding: 28px 22px;
  background: var(--color-bg);
  border: 4px solid var(--color-accent);
  border-radius: 16px;
  box-shadow: var(--shadow-floating);
  text-align: center;
}

.order-failure-card__title {
  margin: 0 0 12px;
  color: var(--color-accent);
  font-size: 26px;
  font-weight: 800;
}

.order-failure-card__text {
  margin: 0 0 18px;
  color: var(--color-text);
  font-size: 17px;
  line-height: 1.4;
}

.order-failure-card__link,
.order-failure-card__retry {
  display: block;
  width: 100%;
  margin: 0 0 10px;
  padding: 14px 12px;
  background: var(--color-accent);
  border: 0;
  border-radius: 10px;
  color: var(--color-inverse-text);
  font: 800 18px/1.2 var(--font-body);
  text-decoration: none;
  cursor: pointer;
}

.order-failure-card__link.viber {
  background: var(--color-viber);
}

.order-failure-card__retry {
  margin-top: 6px;
  background: var(--color-text);
}

.order-failure-card__close {
  padding: 6px;
  background: none;
  border: 0;
  color: var(--color-text-muted);
  font-size: 14px;
  text-decoration: underline;
  cursor: pointer;
}
</style>
