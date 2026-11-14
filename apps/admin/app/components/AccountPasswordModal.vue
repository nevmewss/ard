<script setup lang="ts">
import type { AdminAccountRow, AdminAccountsError } from '@limans/contracts/admin-accounts'

const props = defineProps<{ account: AdminAccountRow | null }>()
const emit = defineEmits<{ close: [] }>()

const api = useAdminApi()
const toast = useToast()

const password = ref('')
const repeat = ref('')
const error = ref<string>()
const pending = ref(false)

watch(
  () => props.account,
  () => {
    password.value = ''
    repeat.value = ''
    error.value = undefined
  }
)

async function submit() {
  const account = props.account
  if (!account) {
    return
  }
  if (password.value !== repeat.value) {
    error.value = 'Пароли не совпадают'
    return
  }
  pending.value = true
  try {
    await api(`/accounts/${encodeURIComponent(account.login)}/password`, {
      method: 'PUT',
      body: { password: password.value },
    })
    toast.add({ title: 'Пароль обновлён', description: `${account.name} вышел на всех устройствах`, color: 'success' })
    emit('close')
  } catch (caught) {
    const body = apiErrorBody<AdminAccountsError>(caught)
    if (body?.error === 'invalid_account') {
      error.value = accountProblemTexts(body.problems).password
    } else {
      toast.add({ title: 'Не получилось поменять пароль, попробуйте ещё раз', color: 'error' })
    }
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <UModal
    :open="account !== null"
    title="Новый пароль"
    :description="account ? `Для ${account.name}. Его входы на других устройствах закроются` : undefined"
    @update:open="value => !value && emit('close')"
  >
    <template #body>
      <div class="account-password-modal">
        <UFormField
          label="Пароль"
          help="Не короче 8 символов"
        >
          <UInput
            v-model="password"
            type="password"
            autocomplete="new-password"
            class="account-password-modal__field"
          />
        </UFormField>
        <UFormField
          label="Пароль ещё раз"
          :error="error"
        >
          <UInput
            v-model="repeat"
            type="password"
            autocomplete="new-password"
            class="account-password-modal__field"
            @keyup.enter="submit"
          />
        </UFormField>
      </div>
    </template>
    <template #footer>
      <UButton
        label="Сохранить"
        :loading="pending"
        @click="submit"
      />
      <UButton
        label="Отмена"
        color="neutral"
        variant="soft"
        @click="emit('close')"
      />
    </template>
  </UModal>
</template>

<style scoped>
.account-password-modal {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.account-password-modal__field {
  width: 100%;
}
</style>
