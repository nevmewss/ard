<script setup lang="ts">
import type { AdminAccountsError } from '@limans/contracts/admin-accounts'

const open = defineModel<boolean>('open', { default: false })

const api = useAdminApi()
const toast = useToast()

const form = reactive({ current: '', password: '', repeat: '' })
const errors = reactive<{ current?: string; password?: string; repeat?: string }>({})
const pending = ref(false)

watch(open, value => {
  if (value) {
    Object.assign(form, { current: '', password: '', repeat: '' })
    Object.assign(errors, { current: undefined, password: undefined, repeat: undefined })
  }
})

async function submit() {
  Object.assign(errors, { current: undefined, password: undefined, repeat: undefined })
  if (form.password !== form.repeat) {
    errors.repeat = 'Пароли не совпадают'
    return
  }
  pending.value = true
  try {
    await api('/me/password', {
      method: 'POST',
      body: { currentPassword: form.current, newPassword: form.password },
    })
    toast.add({ title: 'Пароль изменён', description: 'Входы на других устройствах закрыты', color: 'success' })
    open.value = false
  } catch (caught) {
    const body = apiErrorBody<AdminAccountsError>(caught)
    if (body?.error === 'wrong_current_password') {
      errors.current = 'Неверный текущий пароль'
    } else if (body?.error === 'too_many_attempts') {
      errors.current = waitText(apiErrorRetryAfter(caught))
    } else if (body?.error === 'invalid_account') {
      errors.password = accountProblemTexts(body.problems).password
    } else {
      toast.add({ title: 'Не получилось сменить пароль, попробуйте ещё раз', color: 'error' })
    }
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Сменить пароль"
    description="Входы на других устройствах закроются"
  >
    <template #body>
      <div class="own-password-modal">
        <UFormField
          label="Текущий пароль"
          :error="errors.current"
        >
          <UInput
            v-model="form.current"
            type="password"
            autocomplete="current-password"
            class="own-password-modal__field"
          />
        </UFormField>
        <UFormField
          label="Новый пароль"
          help="Не короче 8 символов"
          :error="errors.password"
        >
          <UInput
            v-model="form.password"
            type="password"
            autocomplete="new-password"
            class="own-password-modal__field"
          />
        </UFormField>
        <UFormField
          label="Новый пароль ещё раз"
          :error="errors.repeat"
        >
          <UInput
            v-model="form.repeat"
            type="password"
            autocomplete="new-password"
            class="own-password-modal__field"
            @keyup.enter="submit"
          />
        </UFormField>
      </div>
    </template>
    <template #footer>
      <UButton
        label="Сменить пароль"
        :loading="pending"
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
.own-password-modal {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.own-password-modal__field {
  width: 100%;
}
</style>
