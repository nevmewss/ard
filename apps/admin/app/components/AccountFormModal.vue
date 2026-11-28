<script setup lang="ts">
import type { AdminAccountResponse, AdminAccountsError } from '@limans/contracts/admin-accounts'
import type { AccountRole } from '~/utils/accountRole'

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ created: [] }>()

const api = useAdminApi()
const toast = useToast()

const form = reactive({ login: '', name: '', password: '', role: 'manager' as AccountRole })
const errors = reactive<{ login?: string; name?: string; password?: string }>({})
const pending = ref(false)

watch(open, value => {
  if (value) {
    Object.assign(form, { login: '', name: '', password: '', role: 'manager' })
    Object.assign(errors, { login: undefined, name: undefined, password: undefined })
  }
})

async function submit() {
  pending.value = true
  try {
    const response = await api<AdminAccountResponse>('/accounts', {
      method: 'POST',
      body: {
        login: form.login,
        name: form.name,
        password: form.password,
        ...accountRoleBody(form.role),
      },
    })
    if ('account' in response) {
      toast.add({ title: 'Аккаунт создан', description: response.account.name, color: 'success' })
      open.value = false
      emit('created')
    }
  } catch (error) {
    const body = apiErrorBody<AdminAccountsError>(error)
    if (body?.error === 'invalid_account') {
      Object.assign(errors, accountProblemTexts(body.problems))
    } else {
      toast.add({ title: 'Не получилось создать аккаунт, попробуйте ещё раз', color: 'error' })
    }
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Новый аккаунт"
  >
    <template #body>
      <div class="account-form">
        <UFormField
          label="Имя"
          :error="errors.name"
        >
          <UInput
            v-model="form.name"
            placeholder="Как показывать в журнале"
            class="account-form__field"
            @keyup.enter="submit"
          />
        </UFormField>
        <UFormField
          label="Логин"
          :error="errors.login"
        >
          <UInput
            v-model="form.login"
            placeholder="latin"
            autocomplete="off"
            class="account-form__field"
            @keyup.enter="submit"
          />
        </UFormField>
        <UFormField
          label="Пароль"
          help="Не короче 8 символов"
          :error="errors.password"
        >
          <UInput
            v-model="form.password"
            type="password"
            autocomplete="new-password"
            class="account-form__field"
            @keyup.enter="submit"
          />
        </UFormField>
        <UFormField label="Роль">
          <USelect
            v-model="form.role"
            :items="accountRoleItems"
            class="account-form__field"
          />
        </UFormField>
      </div>
    </template>
    <template #footer>
      <UButton
        label="Создать аккаунт"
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
.account-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.account-form__field {
  width: 100%;
}
</style>
