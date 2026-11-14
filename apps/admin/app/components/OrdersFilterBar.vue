<script setup lang="ts">
const props = defineProps<{
  from: string
  to: string
  status: string
  kind?: string
  withKind?: boolean
  placeholder: string
  total: number
  hasFilters: boolean
  exportPath: string
  exportQuery: Record<string, string | undefined>
}>()
const emit = defineEmits<{ update: [patch: Record<string, string | undefined>]; reset: [] }>()
const search = defineModel<string>('search', { required: true })

const api = useAdminApi()
const toast = useToast()
const exporting = ref(false)

const statusItems = [
  { label: 'Все', value: 'all' },
  { label: props.withKind ? 'В Telegram' : 'В опенкарте', value: 'forwarded' },
  { label: props.withKind ? 'Не в Telegram' : 'Не в опенкарте', value: 'not_forwarded' },
]
const kindItems = [
  { label: 'Все типы', value: 'all' },
  ...Object.entries(leadKindLabels).map(([value, label]) => ({ label, value })),
]

function pick(key: string, value: string) {
  emit('update', { [key]: value === 'all' ? undefined : value, page: undefined })
}

async function download() {
  exporting.value = true
  try {
    const response = await api.raw<Blob>(props.exportPath, { query: props.exportQuery, responseType: 'blob' })
    const name = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? 'export.xlsx'
    const url = URL.createObjectURL(response._data!)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
    URL.revokeObjectURL(url)
  } catch (error) {
    const body = apiErrorBody<{ error?: string }>(error)
    const tooMany = body?.error === 'too_many_rows' || (error as { statusCode?: number }).statusCode === 413
    toast.add({
      title: tooMany
        ? `${props.withKind ? 'Заявок' : 'Заказов'} слишком много для одного файла, выберите период короче`
        : 'Не получилось выгрузить файл, попробуйте ещё раз',
      color: 'error',
    })
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <div class="orders-filter-bar">
    <UInput
      v-model="search"
      icon="i-lucide-search"
      :placeholder="placeholder"
      aria-label="Поиск"
      class="orders-filter-bar__search"
    />
    <UInput
      :model-value="from"
      type="date"
      aria-label="Дата от"
      class="orders-filter-bar__date"
      @update:model-value="emit('update', { from: String($event), page: undefined })"
    />
    <UInput
      :model-value="to"
      type="date"
      aria-label="Дата до"
      class="orders-filter-bar__date"
      @update:model-value="emit('update', { to: String($event), page: undefined })"
    />
    <USelect
      :model-value="status || 'all'"
      :items="statusItems"
      aria-label="Статус"
      class="orders-filter-bar__select"
      @update:model-value="pick('status', $event)"
    />
    <USelect
      v-if="withKind"
      :model-value="kind || 'all'"
      :items="kindItems"
      aria-label="Тип заявки"
      class="orders-filter-bar__select"
      @update:model-value="pick('kind', $event)"
    />
    <UButton
      v-if="hasFilters"
      label="Сбросить фильтры"
      icon="i-lucide-x"
      color="neutral"
      variant="ghost"
      @click="emit('reset')"
    />
    <UTooltip
      text="Выгружает в Excel все строки под текущими фильтрами и выбранными сайтами, со всех страниц"
      :delay-duration="0"
    >
      <UButton
        icon="i-lucide-download"
        :label="`Выгрузить ${total}`"
        :loading="exporting"
        :disabled="total === 0"
        color="neutral"
        variant="outline"
        class="orders-filter-bar__export"
        @click="download"
      />
    </UTooltip>
  </div>
</template>

<style scoped>
.orders-filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.orders-filter-bar__search {
  width: 260px;
}

.orders-filter-bar__date {
  width: 180px;
}

.orders-filter-bar__select {
  width: 190px;
}

@media (max-width: 767px) {
  .orders-filter-bar__search,
  .orders-filter-bar :deep(.orders-filter-bar__select) {
    flex: 1 1 100%;
    width: 100%;
  }

  .orders-filter-bar__date {
    width: calc(50% - 0.375rem);
  }

  .orders-filter-bar__export {
    width: 100%;
  }
}
</style>
