<script setup lang="ts">
const emit = defineEmits<{ close: [] }>()

const CLOSE_AFTER_MS = 2200

const { sending, send } = useLeadSubmit('review')
const dialog = useTemplateRef('dialog')
const titleId = useId()
const name = ref('')
const text = ref('')
const status = ref('')
let timer: ReturnType<typeof setTimeout> | undefined

async function submit() {
  if (sending.value) {
    return
  }
  status.value = 'Надсилання…'
  if (!(await send({ name: name.value, phone: '', message: text.value }))) {
    status.value = 'Не вдалося надіслати. Спробуйте ще раз.'
    return
  }
  name.value = ''
  text.value = ''
  status.value = 'Дякуємо! Відгук надіслано на модерацію.'
  timer = setTimeout(() => emit('close'), CLOSE_AFTER_MS)
}

onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <dialog
    ref="dialog"
    class="review-dialog"
    :aria-labelledby="titleId"
    @close="emit('close')"
  >
    <button
      type="button"
      class="review-dialog__close"
      aria-label="Закрити"
      @click="emit('close')"
    >
      ×
    </button>
    <h3
      :id="titleId"
      class="review-dialog__title"
    >
      ДОДАТИ ВІДГУК
    </h3>
    <p class="review-dialog__note">Публікація після перевірки менеджером.</p>
    <form
      class="review-dialog-form"
      @submit.prevent="submit"
    >
      <input
        v-model="name"
        class="review-dialog-form__field"
        placeholder="Ваше ім’я"
        aria-label="Ваше ім’я"
        maxlength="60"
        required
      />
      <textarea
        v-model="text"
        class="review-dialog-form__field message"
        placeholder="Текст відгуку"
        aria-label="Текст відгуку"
        maxlength="700"
        required
      />
      <button
        type="submit"
        class="review-dialog-form__submit"
        :disabled="sending"
      >
        НАДІСЛАТИ НА МОДЕРАЦІЮ
      </button>
      <output class="review-dialog-form__status">{{ status }}</output>
    </form>
  </dialog>
</template>

<style scoped>
.review-dialog {
  width: min(500px, calc(100% - 28px));
  padding: 20px 15px;
  border: 2px solid var(--color-accent);
  border-radius: 16px;
}

.review-dialog::backdrop {
  background: #050812c9;
  backdrop-filter: blur(4px);
}

.review-dialog__close {
  position: absolute;
  top: 10px;
  right: 10px;
  background: none;
  border: 0;
  font-size: 28px;
  cursor: pointer;
}

.review-dialog__title {
  margin: 0 35px 5px 0;
  font-weight: 800;
}

.review-dialog__note {
  margin: 0;
  color: #687084;
  font-size: 12px;
}

.review-dialog-form {
  display: grid;
  gap: 10px;
}

.review-dialog-form__field {
  width: 100%;
  padding: 11px;
  border: 1px solid #cdd1dc;
  border-radius: 8px;
  font:
    16px Arial,
    sans-serif;
}

.review-dialog-form__field.message {
  min-height: 110px;
}

.review-dialog-form__submit {
  min-height: 46px;
  background: #303bcc;
  border: 0;
  border-radius: 8px;
  color: #fff;
  font-weight: 900;
  cursor: pointer;
}

.review-dialog-form__status {
  color: #16884a;
  font-size: 12px;
  font-weight: 800;
}

@media (min-width: 640px) {
  .review-dialog {
    padding: 24px;
  }
}
</style>
