<script setup lang="ts">
import type {
  ImportApplyResponse,
  ImportFileError,
  ImportPreview,
  ImportPreviewResponse,
} from '@limans/contracts/admin-import'
import type { ImportChange } from '@limans/domain/admin-import'

export type ImportApplied = { updated: number; created: number }

type Previewed = { file: File; preview: ImportPreview }

const TEXT_PREVIEW = 200
const SIDES = ['before', 'after'] as const

const props = defineProps<{ blocked: boolean }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ applied: [result: ImportApplied] }>()

const api = useAdminApi()
const { siteTitle } = useSites()
const isNarrow = useIsNarrow()

const file = ref<File | null>(null)
const previewed = ref<Previewed | null>(null)
const failure = ref('')
const isReading = ref(false)
const isApplying = ref(false)
const isStale = ref(false)
const refreshed = ref(false)
const openedProducts = ref(new Set<string>())
const fullTexts = ref(new Set<string>())

const unsupportedTexts: Record<Extract<ImportFileError, { reason: unknown }>['reason'], string> = {
  xls: 'Старый формат .xls не читается. Сохраните файл в Excel как .xlsx',
  not_utf8: 'Русские буквы в файле читаются неправильно. Сохраните его в Excel как "CSV UTF-8" или как .xlsx',
  unreadable: 'Файл не открывается. Сохраните его заново как .xlsx',
}

function failureText(body: ImportPreviewResponse | ImportApplyResponse | undefined, fallback: string): string {
  if (!body || !('error' in body)) {
    return fallback
  }
  switch (body.error) {
    case 'too_large':
      return 'Файл больше 5 МБ, разбейте его на части'
    case 'too_many_rows':
      return `В файле больше ${body.limit} строк, разбейте его на части`
    case 'unsupported_file':
      return unsupportedTexts[body.reason]
    case 'owners_only':
      return 'Загружать файл может только владелец'
    default:
      return fallback
  }
}

function formOf(chosen: File, token?: string): FormData {
  const form = new FormData()
  form.set('file', chosen)
  if (token !== undefined) {
    form.set('token', token)
  }
  return form
}

let lastRequest = 0

async function readPreview(chosen: File) {
  const request = ++lastRequest
  isReading.value = true
  failure.value = ''
  try {
    const response = await api<ImportPreviewResponse>('/products/import/preview', {
      method: 'POST',
      body: formOf(chosen),
    })
    if (request === lastRequest) {
      previewed.value = 'preview' in response ? { file: chosen, preview: response.preview } : null
    }
  } catch (error) {
    if (request === lastRequest) {
      previewed.value = null
      failure.value = failureText(apiErrorBody(error), 'Не получилось прочитать файл, попробуйте ещё раз')
    }
  } finally {
    if (request === lastRequest) {
      isReading.value = false
    }
  }
}

function reset() {
  file.value = null
  previewed.value = null
  failure.value = ''
  isStale.value = false
  refreshed.value = false
  openedProducts.value = new Set()
  fullTexts.value = new Set()
}

watch(open, isOpen => {
  if (!isOpen) {
    reset()
  }
})

watch(file, chosen => {
  lastRequest += 1
  isStale.value = false
  refreshed.value = false
  isReading.value = false
  previewed.value = null
  failure.value = ''
  openedProducts.value = new Set()
  fullTexts.value = new Set()
  if (chosen) {
    void readPreview(chosen)
  }
})

const preview = computed(() => previewed.value?.preview ?? null)
const changeCount = computed(() => (preview.value ? preview.value.updates.length + preview.value.creates.length : 0))
const hasErrors = computed(() =>
  Boolean(preview.value && (preview.value.fileErrors.length || preview.value.errorsTotal))
)

const summary = computed(() => {
  const shown = preview.value
  return shown
    ? `Изменить ${shown.updates.length}, создать ${shown.creates.length}, без изменений ${shown.unchanged}, остальные ${shown.absentFromFile} не меняются`
    : ''
})

const applyLabel = computed(() =>
  preview.value
    ? `Применить: изменить ${preview.value.updates.length}, создать ${preview.value.creates.length}`
    : 'Применить'
)

const canApply = computed(
  () =>
    Boolean(preview.value?.token) && changeCount.value > 0 && !props.blocked && !isReading.value && !isApplying.value
)

async function apply() {
  const current = previewed.value
  if (!current?.preview.token || !canApply.value) {
    return
  }
  isApplying.value = true
  failure.value = ''
  try {
    const response = await api<ImportApplyResponse>('/products/import', {
      method: 'POST',
      body: formOf(current.file, current.preview.token),
    })
    if ('updated' in response) {
      emit('applied', { updated: response.updated, created: response.created })
      open.value = false
    }
  } catch (error) {
    const body = apiErrorBody<ImportApplyResponse>(error)
    if (body && 'error' in body && body.error === 'preview_stale') {
      if (file.value === current.file) {
        isStale.value = true
        await readPreview(current.file)
        refreshed.value = previewed.value !== null
      }
    } else {
      failure.value = failureText(body, 'Не получилось применить файл, попробуйте ещё раз')
    }
  } finally {
    isApplying.value = false
  }
}

function toggleProduct(sku: string, event: Event) {
  const next = new Set(openedProducts.value)
  if ((event.target as HTMLDetailsElement).open) {
    next.add(sku)
  } else {
    next.delete(sku)
  }
  openedProducts.value = next
}

function showFullText(key: string) {
  fullTexts.value = new Set([...fullTexts.value, key])
}

function scopeLabel(change: ImportChange): string {
  if (!change.scope) {
    return ''
  }
  return change.scope === 'common' ? 'Общее' : siteTitle(change.scope)
}

function isLongText(change: ImportChange, value: string | undefined): boolean {
  return change.field === 'описание изменено' && (value?.length ?? 0) > TEXT_PREVIEW
}

function shortText(value: string | undefined): string {
  return value === undefined ? '-' : value.length > TEXT_PREVIEW ? `${value.slice(0, TEXT_PREVIEW)}...` : value
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Загрузить товары файлом"
    :fullscreen="isNarrow"
    :ui="{ content: 'sm:max-w-4xl' }"
  >
    <template #body>
      <div class="products-import-modal">
        <UFileUpload
          v-model="file"
          :disabled="isApplying"
          accept=".xlsx,.csv"
          layout="list"
          :label="isNarrow ? 'Выберите файл .xlsx или .csv' : 'Перетащите сюда файл .xlsx или .csv'"
          description="Файл из выгрузки, лишние колонки и строки можно убрать"
          aria-label="Файл товаров"
        />
        <p
          v-if="props.blocked"
          class="products-import-modal__alert"
        >
          В таблице есть несохранённые правки. Сначала сохраните или отмените их.
        </p>
        <p
          v-if="isStale"
          class="products-import-modal__alert"
        >
          Пока вы смотрели, кто-то изменил товары из файла. Список обновлён - проверьте и нажмите "Применить" ещё раз
        </p>
        <p
          v-if="failure"
          class="products-import-modal__alert"
        >
          {{ failure }}
        </p>
        <p
          v-if="isReading"
          class="products-import-modal__muted"
        >
          Читаем файл...
        </p>
        <div
          v-else-if="preview"
          class="products-import-modal__preview"
          :class="{ refreshed }"
        >
          <section
            v-if="preview.fileErrors.length"
            class="products-import-modal-block"
          >
            <h3 class="products-import-modal-block__title error">Файл не читается</h3>
            <ul class="products-import-modal-block__list">
              <li
                v-for="error in preview.fileErrors"
                :key="`${error.code}:${error.column}`"
              >
                {{ importColumnErrorText(error) }}
              </li>
            </ul>
          </section>
          <template v-else>
            <p class="products-import-modal__summary">{{ summary }}</p>
            <section
              v-if="preview.errors.length"
              class="products-import-modal-block"
            >
              <h3 class="products-import-modal-block__title error">Ошибки</h3>
              <div class="products-import-modal-block__scroll">
                <table class="products-import-modal-table">
                  <thead>
                    <tr>
                      <th class="products-import-modal-table__head">Строка</th>
                      <th class="products-import-modal-table__head">Колонка</th>
                      <th class="products-import-modal-table__head">Что не так</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="(error, index) in preview.errors"
                      :key="index"
                    >
                      <td class="products-import-modal-table__cell">{{ error.row }}</td>
                      <td class="products-import-modal-table__cell">{{ error.column ?? '-' }}</td>
                      <td class="products-import-modal-table__cell error">
                        {{ importRowErrorText(error, siteTitle) }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p
                v-if="preview.errorsTotal > preview.errors.length"
                class="products-import-modal__muted"
              >
                Показаны первые {{ preview.errors.length }} из {{ preview.errorsTotal }}
              </p>
            </section>
            <section
              v-if="preview.newBrands.length"
              class="products-import-modal-block warning"
            >
              <h3 class="products-import-modal-block__title">Новые бренды</h3>
              <p>{{ preview.newBrands.join(', ') }}</p>
            </section>
            <section
              v-if="preview.newGroups.length"
              class="products-import-modal-block warning"
            >
              <h3 class="products-import-modal-block__title">Новые группы аромата</h3>
              <p>{{ preview.newGroups.join(', ') }}</p>
            </section>
            <section
              v-if="preview.creates.length"
              class="products-import-modal-block"
            >
              <h3 class="products-import-modal-block__title">Создаются</h3>
              <div class="products-import-modal-block__scroll">
                <table class="products-import-modal-table">
                  <thead>
                    <tr>
                      <th class="products-import-modal-table__head">Артикул</th>
                      <th class="products-import-modal-table__head">Название</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="create in preview.creates"
                      :key="create.sku"
                    >
                      <td class="products-import-modal-table__cell">{{ create.sku }}</td>
                      <td class="products-import-modal-table__cell">
                        {{ create.title }}
                        <div class="products-import-modal-table__badges">
                          <UBadge
                            v-if="create.replacesDeleted"
                            label="артикул был у удалённого товара"
                            color="neutral"
                            variant="subtle"
                          />
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
            <section
              v-if="preview.updates.length"
              class="products-import-modal-block"
            >
              <h3 class="products-import-modal-block__title">Изменяются</h3>
              <div class="products-import-modal-block__scroll">
                <details
                  v-for="update in preview.updates"
                  :key="update.sku"
                  class="products-import-modal-product"
                  @toggle="toggleProduct(update.sku, $event)"
                >
                  <summary class="products-import-modal-product__summary">
                    <span class="products-import-modal-product__sku">{{ update.sku }}</span>
                    {{ update.title }}
                    <span class="products-import-modal-product__count">
                      {{ plural(update.changes.length, 'изменение', 'изменения', 'изменений') }}
                    </span>
                  </summary>
                  <table
                    v-if="openedProducts.has(update.sku)"
                    class="products-import-modal-table"
                  >
                    <thead>
                      <tr>
                        <th class="products-import-modal-table__head">Поле</th>
                        <th class="products-import-modal-table__head">Было</th>
                        <th class="products-import-modal-table__head">Стало</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr
                        v-for="(change, index) in update.changes"
                        :key="index"
                      >
                        <td class="products-import-modal-table__cell">
                          <UBadge
                            v-if="scopeLabel(change)"
                            :label="scopeLabel(change)"
                            color="neutral"
                            variant="subtle"
                            class="products-import-modal-table__scope"
                          />
                          {{ change.field }}
                        </td>
                        <td
                          v-for="side in SIDES"
                          :key="side"
                          class="products-import-modal-table__cell text"
                        >
                          <template v-if="fullTexts.has(`${update.sku}:${index}:${side}`)">
                            {{ change[side] }}
                          </template>
                          <template v-else>
                            {{ shortText(change[side]) }}
                            <UButton
                              v-if="isLongText(change, change[side])"
                              label="показать целиком"
                              color="neutral"
                              variant="link"
                              size="xs"
                              @click="showFullText(`${update.sku}:${index}:${side}`)"
                            />
                          </template>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </details>
              </div>
            </section>
          </template>
        </div>
      </div>
    </template>
    <template #footer>
      <div class="products-import-modal-footer">
        <div class="products-import-modal-footer__buttons">
          <UButton
            :label="applyLabel"
            :disabled="!canApply"
            :loading="isApplying"
            @click="apply"
          />
          <UButton
            label="Отмена"
            color="neutral"
            variant="soft"
            @click="open = false"
          />
        </div>
        <p
          v-if="hasErrors"
          class="products-import-modal-footer__note"
        >
          Файл применяется только целиком. Исправьте ошибки в файле и загрузите его заново
        </p>
      </div>
    </template>
  </UModal>
</template>

<style scoped>
.products-import-modal {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.products-import-modal__alert {
  font-size: 14px;
  color: var(--ui-error);
}

.products-import-modal__muted {
  font-size: 13px;
  color: var(--ui-text-muted);
}

.products-import-modal__preview {
  display: flex;
  flex-direction: column;
  gap: 12px;
  border-radius: calc(var(--ui-radius) * 2);
}

.products-import-modal__preview.refreshed {
  animation: products-import-modal-flash 1.5s ease-out;
}

@keyframes products-import-modal-flash {
  from {
    background: color-mix(in oklab, var(--ui-warning) 30%, transparent);
  }

  to {
    background: transparent;
  }
}

@media (prefers-reduced-motion: reduce) {
  .products-import-modal__preview.refreshed {
    animation: none;
  }
}

.products-import-modal__summary {
  font-size: 14px;
  font-weight: 600;
  color: var(--ui-text-highlighted);
}

.products-import-modal-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
}

.products-import-modal-block.warning {
  padding: 8px 10px;
  border-radius: calc(var(--ui-radius) * 2);
  background: color-mix(in oklab, var(--ui-warning) 12%, transparent);
}

.products-import-modal-block__title {
  font-size: 14px;
  font-weight: 600;
}

.products-import-modal-block__title.error {
  color: var(--ui-error);
}

.products-import-modal-block__list {
  padding-left: 18px;
  list-style: disc;
  color: var(--ui-error);
}

.products-import-modal-block__scroll {
  max-height: 320px;
  overflow-y: auto;
  border: 1px solid var(--ui-border);
  border-radius: calc(var(--ui-radius) * 2);
}

.products-import-modal-table {
  width: 100%;
  border-collapse: collapse;
}

.products-import-modal-table__head {
  position: sticky;
  top: 0;
  padding: 6px 8px;
  background: var(--ui-bg-muted);
  text-align: left;
  font-weight: 600;
}

.products-import-modal-table__cell {
  padding: 4px 8px;
  border-top: 1px solid var(--ui-border);
  vertical-align: top;
}

.products-import-modal-table__cell.error {
  color: var(--ui-error);
}

.products-import-modal-table__cell.text {
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.products-import-modal-table__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.products-import-modal-table__scope {
  margin-right: 4px;
}

.products-import-modal-product {
  border-top: 1px solid var(--ui-border);
}

.products-import-modal-product:first-child {
  border-top: none;
}

.products-import-modal-product__summary {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 6px 8px;
  cursor: pointer;
}

.products-import-modal-product__sku {
  color: var(--ui-text-dimmed);
  white-space: nowrap;
}

.products-import-modal-product__count {
  margin-left: auto;
  color: var(--ui-text-muted);
  white-space: nowrap;
}

.products-import-modal-footer {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.products-import-modal-footer__buttons {
  display: flex;
  gap: 8px;
}

.products-import-modal-footer__note {
  font-size: 13px;
  color: var(--ui-text-muted);
}

@media (max-width: 767px) {
  .products-import-modal-table__cell,
  .products-import-modal-product__summary {
    overflow-wrap: anywhere;
  }

  .products-import-modal-product__summary {
    flex-wrap: wrap;
  }

  .products-import-modal-product__count {
    margin-left: 0;
  }
}
</style>
