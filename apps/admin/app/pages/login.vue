<script setup lang="ts">
definePageMeta({ layout: 'blank' })
useHead({ title: 'Вход' })

const route = useRoute()
const session = useSessionStore()
const { login: signIn } = useAuth()

const login = ref('')
const password = ref('')
const error = ref('')
const pending = ref(false)
const passwordInput = useTemplateRef('passwordInput')

function returnPath(): string {
  const to = route.query.to
  return typeof to === 'string' && to.startsWith('/') && !to.startsWith('//') ? to : homePath(session.account)
}

function onLoginEnter(event: KeyboardEvent) {
  if (!password.value) {
    event.preventDefault()
    passwordInput.value?.inputRef?.focus()
  }
}

async function submit() {
  pending.value = true
  error.value = (await signIn(login.value, password.value)) ?? ''
  pending.value = false
  if (!error.value) {
    await navigateTo(returnPath())
  }
}
</script>

<template>
  <div class="login-page">
    <div class="login-page-panel">
      <h1 class="login-page-panel__title">Вход в админку</h1>
      <form
        class="login-page-form"
        @submit.prevent="submit"
      >
        <UFormField label="Логин">
          <UInput
            v-model="login"
            name="username"
            autocomplete="username"
            autofocus
            class="login-page-form__field"
            @keydown.enter="onLoginEnter"
          />
        </UFormField>
        <UFormField label="Пароль">
          <UInput
            ref="passwordInput"
            v-model="password"
            type="password"
            name="password"
            autocomplete="current-password"
            class="login-page-form__field"
          />
        </UFormField>
        <UAlert
          v-if="error"
          color="error"
          variant="subtle"
          :title="error"
        />
        <UButton
          type="submit"
          label="Войти"
          :loading="pending"
          block
        />
      </form>
    </div>
  </div>
</template>

<style scoped>
.login-page {
  display: flex;
  align-items: flex-start;
  justify-content: center;
  min-height: 100vh;
  padding: max(24px, calc(50vh - 170px)) 16px 24px;
  background: var(--ui-bg-muted);
}

.login-page-panel {
  display: flex;
  flex-direction: column;
  gap: 20px;
  width: 100%;
  max-width: 360px;
  padding: 32px;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius);
  background: var(--ui-bg);
}

.login-page-panel__title {
  font-size: 22px;
  font-weight: 700;
  text-align: center;
}

.login-page-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.login-page-form__field {
  width: 100%;
}
</style>
