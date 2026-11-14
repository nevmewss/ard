<script setup lang="ts">
import type { AdminPwaSettings, AdminPwaSettingsResponse } from '@limans/contracts/admin-pwa'

const api = useAdminApi()
const toast = useToast()

const { data } = useAsyncData('admin-pwa-settings', () => api<AdminPwaSettingsResponse>('/pwa/settings'))
const saved = computed(() => (data.value && 'nameField' in data.value ? data.value : null))

const draft = reactive<AdminPwaSettings>({ nameField: true, phoneField: false, installPlace: 'top' })
const isSaving = ref(false)

watch(saved, value => value && Object.assign(draft, value), { immediate: true })

const isDirty = computed(
  () =>
    saved.value !== null && (draft.nameField !== saved.value.nameField || draft.phoneField !== saved.value.phoneField)
)
useUnsavedGuard(() => isDirty.value, 'Правки в настройках PWA пропадут.')

async function save() {
  isSaving.value = true
  try {
    data.value = await api<AdminPwaSettingsResponse>('/pwa/settings', { method: 'PUT', body: { ...draft } })
    toast.add({ title: 'Сохранено', color: 'success' })
  } catch {
    toast.add({ title: 'Не получилось сохранить, попробуйте ещё раз', color: 'error' })
  } finally {
    isSaving.value = false
  }
}

function discard() {
  if (saved.value) {
    Object.assign(draft, saved.value)
  }
}
</script>

<template>
  <div class="pwa-settings">
    <section class="pwa-settings__section">
      <div class="pwa-settings__heading">
        <h2 class="pwa-settings__title">Регистрация в приложении</h2>
        <p class="pwa-settings__description">
          Покупатель вводит выбранные поля один раз, когда первый раз открывает приложение с экрана телефона, без пароля
          и смс. Потом сразу каталог. Выключены оба поля - регистрации нет, человек сразу попадает в каталог. Изменение
          касается следующих открытий приложения, уже зарегистрированных не трогает. Включённые поля обязательны.
        </p>
      </div>
      <USwitch
        v-model="draft.nameField"
        label="Имя"
        aria-label="Просить имя при регистрации"
      />
      <USwitch
        v-model="draft.phoneField"
        label="Телефон"
        aria-label="Просить телефон при регистрации"
      />
    </section>

    <SaveBar
      v-if="isDirty"
      message="Несохранённые изменения в настройках PWA"
      :can-save="!isSaving"
      @save="save"
      @discard="discard"
    />
  </div>
</template>

<style scoped>
.pwa-settings {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.pwa-settings__section {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  padding: 24px 0;
}

.pwa-settings__section:first-child {
  padding-top: 0;
}

.pwa-settings__section + .pwa-settings__section {
  border-top: 1px solid var(--ui-border);
}

.pwa-settings__heading {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pwa-settings__title {
  font-size: 16px;
  font-weight: 600;
}

.pwa-settings__description {
  max-width: 640px;
  color: var(--ui-text-muted);
  font-size: 13px;
}
</style>
