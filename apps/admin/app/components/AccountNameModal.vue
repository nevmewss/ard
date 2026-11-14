<script setup lang="ts">
import type { AdminAccountResponse, AdminAccountRow, AdminAccountsError } from '@limans/contracts/admin-accounts'

const props = defineProps<{ account: AdminAccountRow | null }>()
const emit = defineEmits<{ close: []; saved: [account: AdminAccountRow] }>()

const api = useAdminApi()
const toast = useToast()

const name = ref('')
const error = ref<string>()
const pending = ref(false)

watch(
  () => props.account,
  account => {
    name.value = account?.name ?? ''
    error.value = undefined
  }
)

async function submit() {
  const account = props.account
  if (!account) {
    return
  }
  pending.value = true
  try {
    const response = await api<AdminAccountResponse>(`/accounts/${encodeURIComponent(account.login)}`, {
      method: 'PATCH',
      body: { name: name.value },
    })
    if ('account' in response) {
      toast.add({ title: 'Имя изменено', color: 'success' })
      emit('saved', response.account)
    }
  } catch (caught) {
    const body = apiErrorBody<AdminAccountsError>(caught)
    if (body?.error === 'invalid_account') {
      error.value = accountProblemTexts(body.problems).name
    } else {
      toast.add({ title: 'Не получилось изменить имя, попробуйте ещё раз', color: 'error' })
    }
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <UModal
    :open="account !== null"
    title="Имя аккаунта"
    :description="account ? `Логин ${account.login} не меняется` : undefined"
    @update:open="value => !value && emit('close')"
  >
    <template #body>
      <UFormField
        label="Имя"
        :error="error"
      >
        <UInput
          v-model="name"
          class="account-name-modal__field"
          @keyup.enter="submit"
        />
      </UFormField>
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
.account-name-modal__field {
  width: 100%;
}
</style>
