<script setup lang="ts">
import type { AdminFeedbackRequest, AdminFeedbackResponse } from '@limans/contracts/admin-feedback'

const TEXT_MAX_LENGTH = 2000

const open = defineModel<boolean>('open', { default: false })

const api = useAdminApi()
const toast = useToast()
const route = useRoute()

const text = ref('')
const pending = ref(false)

const empty = computed(() => text.value.trim() === '')

async function submit() {
  if (empty.value) {
    return
  }
  const sentText = text.value
  pending.value = true
  try {
    await api('/feedback', {
      method: 'POST',
      body: { text: sentText, page: route.path } satisfies AdminFeedbackRequest,
    })
    toast.add({ title: 'Отправлено, спасибо', color: 'success' })
    if (text.value === sentText) {
      text.value = ''
      open.value = false
    }
  } catch (caught) {
    toast.add({
      title:
        apiErrorBody<Exclude<AdminFeedbackResponse, { ok: true }>>(caught)?.error === 'too_many_requests'
          ? 'Слишком часто, попробуйте через минуту'
          : 'Не получилось отправить, попробуйте ещё раз',
      color: 'error',
    })
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Обратная связь"
    description="Чего не хватает или где ошибка? Страница, на которой вы сейчас, прикладывается сама"
  >
    <template #body>
      <UTextarea
        v-model="text"
        class="feedback-modal__field"
        :rows="6"
        :maxlength="TEXT_MAX_LENGTH"
        placeholder="Опишите, что не так или чего не хватает"
        autofocus
      />
    </template>
    <template #footer>
      <UButton
        label="Отправить"
        :loading="pending"
        :disabled="empty"
        @click="submit"
      />
      <UButton
        label="Отмена"
        color="neutral"
        variant="soft"
        @click="open = false"
      />
    </template>
  </UModal>
</template>

<style scoped>
.feedback-modal__field {
  width: 100%;
}
</style>
