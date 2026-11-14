<script setup lang="ts">
import type {
  AdminPushTemplate,
  AdminPushTemplateDeleteResponse,
  AdminPushTemplateResponse,
  AdminPushTemplatesResponse,
} from '@limans/contracts/admin-pwa'
import { PUSH_LATE_MS } from '@limans/domain/push-schedule'
import { pushOfferText, pushScheduleText } from '@limans/domain/push-template'

const api = useAdminApi()
const isNarrow = useIsNarrow()
const confirm = useConfirm()
const toast = useToast()

const { data, refresh } = useAsyncData('admin-pwa-templates', () => api<AdminPushTemplatesResponse>('/pwa/templates'))
const templates = computed(() => (data.value && 'templates' in data.value ? data.value.templates : []))

const editing = ref<AdminPushTemplate | null>(null)
const isModalOpen = ref(false)
const switching = ref<number | null>(null)

function openModal(template: AdminPushTemplate | null) {
  editing.value = template
  isModalOpen.value = true
}

async function onSaved() {
  isModalOpen.value = false
  await refresh()
  toast.add({ title: 'Сохранено', color: 'success' })
}

async function toggle(template: AdminPushTemplate, enabled: boolean) {
  const { id, createdAt, updatedAt, ...fields } = template
  switching.value = id
  try {
    await api<AdminPushTemplateResponse>(`/pwa/templates/${id}`, { method: 'PUT', body: { ...fields, enabled } })
    await refresh()
  } catch {
    toast.add({ title: 'Не получилось переключить шаблон, попробуйте ещё раз', color: 'error' })
  } finally {
    switching.value = null
  }
}

async function remove(template: AdminPushTemplate) {
  const confirmed = await confirm({
    title: 'Удалить шаблон?',
    description: `${template.title}. Уже отправленные пуши не меняются, больше этот шаблон не уйдёт`,
    confirmLabel: 'Удалить',
    danger: true,
  })
  if (!confirmed) {
    return
  }
  try {
    await api<AdminPushTemplateDeleteResponse>(`/pwa/templates/${template.id}`, { method: 'DELETE' })
  } catch (error) {
    // a template deleted in another window is already gone, the list reload shows it
    if (apiErrorBody<{ error?: string }>(error)?.error !== 'not_found') {
      toast.add({ title: 'Не получилось удалить шаблон, попробуйте ещё раз', color: 'error' })
      return
    }
  }
  await refresh()
}

// the sender still takes a one-time moment for PUSH_LATE_MS after it, so "passed" starts after that window
const isPast = (template: AdminPushTemplate) =>
  template.scheduleKind === 'once' &&
  template.sendAt !== null &&
  new Date(template.sendAt).getTime() + PUSH_LATE_MS < Date.now()
</script>

<template>
  <div class="pwa-templates">
    <div class="pwa-templates__head">
      <p class="pwa-templates__note">
        Пуши уходят всем, кто поставил приложение и разрешил уведомления, от имени их сайта. Включённый шаблон уходит в
        своё время: разовый один раз, ежедневный каждый день. Одному человеку на один момент приходит один пуш.
      </p>
      <UButton
        label="Новый шаблон"
        icon="i-lucide-plus"
        @click="openModal(null)"
      />
    </div>

    <UEmpty
      v-if="templates.length === 0"
      icon="i-lucide-bell"
      title="Шаблонов пока нет"
    />
    <ul
      v-else-if="isNarrow"
      class="pwa-templates-cards"
    >
      <li
        v-for="template in templates"
        :key="template.id"
        class="pwa-templates-card"
      >
        <span class="pwa-templates__title">{{ template.title }}</span>
        <span>{{ pushOfferText(template) }}</span>
        <span class="muted">{{ pushScheduleText(template) }}</span>
        <span
          v-if="isPast(template)"
          class="muted"
        >
          Это время уже прошло, пуш больше не уйдёт
        </span>
        <USwitch
          :model-value="template.enabled"
          :disabled="switching === template.id"
          :label="template.enabled ? 'Включён' : 'Выключен'"
          :aria-label="`Шаблон включён, ${template.title}`"
          @update:model-value="enabled => toggle(template, enabled)"
        />
        <div class="pwa-templates__actions">
          <UButton
            label="Изменить"
            color="neutral"
            variant="outline"
            size="xs"
            @click="openModal(template)"
          />
          <UButton
            label="Удалить"
            color="error"
            variant="ghost"
            size="xs"
            @click="remove(template)"
          />
        </div>
      </li>
    </ul>
    <div
      v-else
      class="pwa-templates__scroll"
    >
      <table class="pwa-templates__table">
        <thead>
          <tr>
            <th>Название</th>
            <th>Что даёт пуш</th>
            <th>Когда уходит</th>
            <th>Включён</th>
            <th><span class="sr-only">Действия</span></th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="template in templates"
            :key="template.id"
          >
            <td class="pwa-templates__title">{{ template.title }}</td>
            <td class="nowrap">{{ pushOfferText(template) }}</td>
            <td class="nowrap">
              {{ pushScheduleText(template) }}
              <span
                v-if="isPast(template)"
                class="muted"
              >
                (уже прошло)
              </span>
            </td>
            <td>
              <USwitch
                :model-value="template.enabled"
                :disabled="switching === template.id"
                :aria-label="`Шаблон включён, ${template.title}`"
                @update:model-value="enabled => toggle(template, enabled)"
              />
            </td>
            <td>
              <div class="pwa-templates__actions">
                <UButton
                  label="Изменить"
                  color="neutral"
                  variant="outline"
                  size="xs"
                  @click="openModal(template)"
                />
                <UButton
                  label="Удалить"
                  color="error"
                  variant="ghost"
                  size="xs"
                  @click="remove(template)"
                />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <PushTemplateModal
      :open="isModalOpen"
      :template="editing"
      @close="isModalOpen = false"
      @saved="onSaved"
    />
  </div>
</template>

<style scoped>
.pwa-templates__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.pwa-templates__note {
  max-width: 640px;
  color: var(--ui-text-muted);
  font-size: 13px;
}

.pwa-templates__scroll {
  overflow-x: auto;
}

.pwa-templates__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.pwa-templates__table thead th {
  padding: 10px 8px;
  box-shadow: inset 0 -1px 0 var(--ui-border);
  color: var(--ui-text-muted);
  font-size: 12px;
  font-weight: 500;
  text-align: left;
  white-space: nowrap;
}

.pwa-templates__table td {
  padding: var(--admin-row-pad) 8px;
  border-bottom: 1px solid var(--ui-border);
  vertical-align: middle;
}

.pwa-templates__title {
  font-weight: 600;
  overflow-wrap: anywhere;
}

.pwa-templates__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.muted {
  color: var(--ui-text-muted);
}

.nowrap {
  white-space: nowrap;
}

.pwa-templates-cards {
  display: flex;
  flex-direction: column;
}

.pwa-templates-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: var(--admin-row-pad) 4px;
  border-top: 1px solid var(--ui-border);
  font-size: 14px;
}

.pwa-templates-card:first-child {
  border-top: none;
}

@media (min-width: 1700px) {
  .pwa-templates__table {
    font-size: 14px;
  }
}
</style>
