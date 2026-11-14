<script setup lang="ts">
import { formatPrice } from '@limans/domain/price'

const checkout = useCheckoutStore()
const { totals, rates } = useCart()
const settings = useSettings()
const fileInput = useTemplateRef('fileInput')
const copied = ref<number | null>(null)
const error = ref('')

const requisites = computed(() => {
  const card = settings.text('cart.fopCard')
  const transfer = [
    settings.text('cart.fopName'),
    settings.text('cart.fopIban'),
    `ІПН / ЄДРПОУ ${settings.text('cart.fopTaxId')}`,
  ].join('\n')
  return [
    { title: 'МОНО БАНК IBAN', text: transfer, copy: transfer },
    { title: 'БАНКІВСЬКА ФОП КАРТА МОНО БАНК', text: card.replace(/(\d{4})(?=\d)/g, '$1 '), copy: card },
  ]
})

async function copy(index: number, text: string) {
  try {
    await navigator.clipboard.writeText(text)
    error.value = ''
    copied.value = index
    setTimeout(() => {
      if (copied.value === index) {
        copied.value = null
      }
    }, 2000)
  } catch {
    error.value = 'Не вдалося скопіювати, скопіюйте вручну'
  }
}

async function attach(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) {
    return
  }
  if (!file.type.startsWith('image/')) {
    error.value = 'Це не зображення, додайте скріншот'
    return
  }
  try {
    checkout.paymentScreenshot = await shrinkImage(file)
    error.value = ''
  } catch {
    error.value = 'Не вдалося прочитати файл, спробуйте ще раз'
  }
}

function detach() {
  checkout.paymentScreenshot = ''
  error.value = ''
}

watch(
  () => checkout.fop,
  on => {
    if (!on) {
      detach()
    }
  }
)
</script>

<template>
  <label class="checkout-fop">
    <span :class="['checkout-fop__text', { blink: !checkout.fop }]">
      Бажаю сплатити одразу на ФОП та отримати знижку {{ rates.fopDiscountPercent }}% на все замовлення —
      <strong class="checkout-fop__amount">({{ formatPrice(totals.fopDiscountAvailable) }})</strong>
      <span class="checkout-fop__due">
        До сплати
        <strong class="checkout-fop__pay">{{ formatPrice(totals.subtotal - totals.fopDiscountAvailable) }}</strong>
      </span>
    </span>
    <input
      v-model="checkout.fop"
      class="checkout-fop__check"
      type="checkbox"
    />
  </label>
  <div
    v-if="checkout.fop"
    class="checkout-fop-panel"
  >
    <div
      v-for="(requisite, index) in requisites"
      :key="requisite.title"
      class="checkout-fop-panel-requisite"
    >
      <span class="checkout-fop-panel-requisite__title">{{ requisite.title }}</span>
      <code class="checkout-fop-panel-requisite__text">{{ requisite.text }}</code>
      <button
        type="button"
        class="checkout-fop-panel-requisite__copy"
        @click="copy(index, requisite.copy)"
      >
        {{ copied === index ? 'Скопійовано' : 'Скопіювати' }}
      </button>
    </div>
    <div class="checkout-fop-panel-attach">
      <span class="checkout-fop-panel-attach__hint">
        Після сплати замовлення додайте скріншот, натиснувши зелену кнопку
      </span>
      <button
        type="button"
        class="checkout-fop-panel-attach__button"
        @click="fileInput?.click()"
      >
        Додати скріншот
      </button>
      <input
        ref="fileInput"
        type="file"
        accept="image/*"
        hidden
        @change="attach"
      />
    </div>
    <div
      v-if="checkout.paymentScreenshot"
      class="checkout-fop-panel-shot"
    >
      <img
        class="checkout-fop-panel-shot__thumb"
        :src="checkout.paymentScreenshot"
        alt=""
      />
      <span>Скріншот додано</span>
      <button
        type="button"
        class="checkout-fop-panel-shot__clear"
        @click="detach"
      >
        Прибрати
      </button>
    </div>
    <p
      v-if="error"
      class="checkout-fop-panel__error"
      role="alert"
    >
      {{ error }}
    </p>
  </div>
</template>

<style scoped>
.checkout-fop {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 14px 0 16px;
  padding: 12px;
  background: color-mix(in srgb, var(--color-accent) 4%, var(--color-bg));
  border: 1px solid var(--color-accent);
  border-radius: var(--radius);
  color: var(--color-text);
  font-size: 13px;
  font-weight: 800;
  line-height: 1.3;
  cursor: pointer;
  user-select: none;
}

.checkout-fop__amount,
.checkout-fop__pay {
  color: var(--color-accent);
  white-space: nowrap;
}

.checkout-fop__due {
  white-space: nowrap;
}

.checkout-fop__text.blink {
  animation: checkout-fop-blink 1.6s ease-in-out infinite;
}

@keyframes checkout-fop-blink {
  50% {
    opacity: 0.1;
  }
}

.checkout-fop__check {
  flex: 0 0 22px;
  width: 22px;
  height: 22px;
  margin: 0;
  accent-color: var(--color-accent);
  cursor: pointer;
}

.checkout-fop-panel {
  display: grid;
  gap: 8px;
  margin: -4px 0 16px;
  padding: 10px;
  background: var(--color-bg);
  border: 2px solid var(--color-text);
  border-radius: var(--radius-sm);
  color: var(--color-text);
  font-size: 13px;
  line-height: 1.3;
}

.checkout-fop-panel-requisite {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border: 1px solid var(--color-text);
  border-radius: var(--radius-sm);
}

.checkout-fop-panel-requisite__title {
  font-weight: 900;
  text-transform: uppercase;
  white-space: nowrap;
}

.checkout-fop-panel-requisite__text {
  flex: 1 1 160px;
  font: 700 12px/1.35 var(--font-body);
  white-space: pre-line;
  word-break: break-all;
}

.checkout-fop-panel-requisite__copy,
.checkout-fop-panel-shot__clear {
  flex: 0 0 auto;
  padding: 7px 11px;
  background: var(--color-bg);
  border: 1px solid var(--color-text);
  border-radius: var(--radius-sm);
  color: var(--color-text);
  font: 800 12px/1 var(--font-body);
  cursor: pointer;
}

.checkout-fop-panel-attach,
.checkout-fop-panel-shot {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 2px;
  font-weight: 800;
}

.checkout-fop-panel-attach__hint {
  flex: 1 1 auto;
  font-weight: 700;
}

.checkout-fop-panel-attach__button {
  flex: 0 0 auto;
  padding: 11px 13px;
  background: var(--color-success);
  border: 0;
  border-radius: var(--radius-sm);
  color: var(--color-inverse-text);
  font: 900 13px/1.1 var(--font-body);
  text-transform: uppercase;
  cursor: pointer;
}

.checkout-fop-panel-shot__thumb {
  width: 48px;
  height: 48px;
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-sm);
  object-fit: cover;
}

.checkout-fop-panel-shot__clear {
  border-color: var(--color-line-strong);
}

.checkout-fop-panel__error {
  margin: 0;
  color: var(--color-accent);
  font-weight: 800;
}
</style>
