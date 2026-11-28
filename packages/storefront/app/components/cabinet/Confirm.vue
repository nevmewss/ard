<script setup lang="ts">
const props = defineProps<{ token: string }>()

const { brand } = useAppConfig()
const { screen, order, sending, failed, load, confirm } = useCabinetConfirmation(props.token)

const RESULTS = {
  confirmed: {
    mark: '✓',
    title: 'Замовлення підтверджено',
    text: 'Дякуємо! Ми вже збираємо замовлення і незабаром відправимо його.',
  },
  already: { mark: '✓', title: 'Замовлення вже підтверджено', text: '' },
  dead: { mark: '✕', title: 'Посилання вже не діє', text: '' },
  down: { mark: '!', title: 'Спробуйте пізніше', text: '' },
} as const

const result = computed(() => (screen.value in RESULTS ? RESULTS[screen.value as keyof typeof RESULTS] : null))

onMounted(load)
</script>

<template>
  <div class="cabinet-confirm">
    <div class="cabinet-confirm-box">
      <p class="cabinet-confirm__brand">{{ brand.name }}</p>

      <div
        v-if="result"
        class="cabinet-confirm-result"
        role="status"
      >
        <span :class="['cabinet-confirm-result__mark', screen]">{{ result.mark }}</span>
        <h1 class="cabinet-confirm-result__title">{{ result.title }}</h1>
        <p
          v-if="result.text"
          class="cabinet-confirm-result__text"
        >
          {{ result.text }}
        </p>
        <button
          v-if="screen === 'down'"
          type="button"
          class="cabinet-confirm-result__link"
          @click="load"
        >
          Повторити
        </button>
        <!-- a full page load, not NuxtLink: pixels start only on the first route that is not /c/ -->
        <a
          v-else
          href="/"
          class="cabinet-confirm-result__link"
        >
          Перейти на сайт
        </a>
      </div>

      <template v-else-if="screen === 'order' && order">
        <h1 class="cabinet-confirm__title">
          Підтвердіть замовлення
          <span class="cabinet-confirm__number">№&nbsp;{{ order.number }}</span>
        </h1>
        <p class="cabinet-confirm__date">{{ order.date }}</p>

        <ul class="cabinet-confirm-shelf">
          <li
            v-for="line in order.lines"
            :key="line.sku"
            class="cabinet-confirm-bottle"
          >
            <img
              v-if="line.image"
              class="cabinet-confirm-bottle__photo"
              :src="line.image"
              :alt="line.title"
            />
            <p class="cabinet-confirm-bottle__title">{{ line.title }}</p>
            <p class="cabinet-confirm-bottle__meta">{{ line.quantity }} x {{ cabinetPrice(line.price) }}</p>
          </li>
        </ul>

        <CabinetExtras
          :extras="order.extras"
          class="cabinet-confirm__extras"
        />

        <p class="cabinet-confirm__total">
          <span>Разом</span>
          <strong>{{ cabinetPrice(order.total) }}</strong>
        </p>
        <p
          v-if="failed"
          class="cabinet-confirm__failed"
          role="alert"
        >
          Не вдалося підтвердити, спробуйте ще раз
        </p>
        <div class="cabinet-confirm-actions">
          <button
            type="button"
            class="cabinet-confirm-actions__button confirm"
            :disabled="sending"
            @click="confirm"
          >
            Підтвердити
          </button>
          <a
            href="/"
            class="cabinet-confirm-actions__button leave"
          >
            Вийти
          </a>
        </div>
      </template>

      <p
        v-else
        class="cabinet-confirm__date"
      >
        Завантажуємо замовлення...
      </p>
    </div>
  </div>
</template>

<style scoped>
.cabinet-confirm {
  --cb-grad: var(--cabinet-cta-bg);

  position: fixed;
  inset: 0;
  z-index: 380;
  overflow-y: auto;
  background: var(--cabinet-bg);
  color: var(--color-text);
}

.cabinet-confirm-box {
  width: 100%;
  max-width: 560px;
  margin: 0 auto;
  padding: 22px 14px 90px;
}

.cabinet-confirm__brand {
  margin: 0 0 20px;
  font-family: var(--cabinet-brand-font);
  font-size: 20px;
  font-weight: var(--cabinet-brand-weight);
  letter-spacing: var(--cabinet-brand-spacing);
}

.cabinet-confirm__number {
  white-space: nowrap;
}

.cabinet-confirm__title {
  margin: 0;
  color: var(--color-text);
  font-size: 22px;
  font-weight: 800;
  line-height: 1.2;
}

.cabinet-confirm__date {
  margin: 4px 0 18px;
  color: var(--color-text-muted);
}

.cabinet-confirm__extras {
  margin-top: 12px;
}

.cabinet-confirm__total {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin: 14px 0 18px;
  font-size: 15px;
}

.cabinet-confirm__total strong {
  font-size: 24px;
  font-weight: 800;
}

.cabinet-confirm__failed {
  margin: 0 0 12px;
  font-size: 14px;
  font-weight: 700;
}

.cabinet-confirm-actions {
  display: grid;
  gap: 10px;
}

.cabinet-confirm-actions__button {
  min-height: 56px;
  border: 2px solid transparent;
  border-radius: var(--cabinet-cta-radius) !important;
  font: 800 14px/1.2 var(--font-body);
  text-transform: uppercase;
  cursor: pointer;
}

.cabinet-confirm-actions__button.confirm {
  background: var(--cb-grad);
  box-shadow: 0 6px 14px -6px color-mix(in srgb, var(--cabinet-cta-glow) 55%, transparent);
  color: var(--cabinet-cta-text);
}

.cabinet-confirm-actions__button.leave {
  display: grid;
  place-items: center;
  background: #fff;
  border-color: var(--color-line-strong);
  color: var(--color-text);
  text-decoration: none;
}

.cabinet-confirm-result {
  padding: 30px 0;
  text-align: center;
}

.cabinet-confirm-result__mark {
  display: grid;
  place-items: center;
  width: 80px;
  height: 80px;
  margin: 0 auto 20px;
  background: var(--color-success);
  border-radius: 50% !important;
  box-shadow: 0 0 0 10px color-mix(in srgb, var(--color-success) 14%, transparent);
  color: #fff;
  font-size: 42px;
  line-height: 1;
}

.cabinet-confirm-result__mark.dead,
.cabinet-confirm-result__mark.down {
  background: #8b8790;
  box-shadow: 0 0 0 10px rgb(139 135 144 / 16%);
}

.cabinet-confirm-result__title {
  margin: 0 0 12px;
  color: var(--color-text);
  font-size: 26px;
  font-weight: 800;
}

.cabinet-confirm-result__text {
  max-width: 400px;
  margin: 0 auto 24px;
  color: var(--color-text-muted);
  line-height: 1.5;
}

.cabinet-confirm-result__link {
  display: inline-block;
  padding: 15px 30px;
  background: var(--cb-grad);
  border-radius: var(--cabinet-cta-radius) !important;
  border: 0;
  box-shadow: 0 6px 14px -6px color-mix(in srgb, var(--cabinet-cta-glow) 55%, transparent);
  color: var(--cabinet-cta-text);
  cursor: pointer;
  font: inherit;
  font-weight: 800;
  text-decoration: none;
  text-transform: uppercase;
}

.cabinet-confirm-shelf {
  display: flex;
  gap: 10px;
  margin: 0;
  padding: 0;
  overflow-x: auto;
  list-style: none;
}

.cabinet-confirm-bottle {
  flex: none;
  width: 140px;
}

.cabinet-confirm-bottle__photo {
  display: block;
  width: 100%;
  height: 140px;
  background: #fff;
  border-radius: 20px !important;
  object-fit: contain;
}

.cabinet-confirm-bottle__title {
  margin: 8px 0 0;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.25;
}

.cabinet-confirm-bottle__meta {
  margin: 2px 0 0;
  color: var(--color-text-muted);
  font-size: 12px;
}

@media (min-width: 720px) {
  .cabinet-confirm-box {
    padding-top: 40px;
  }
}
</style>
