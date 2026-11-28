<script setup lang="ts">
const props = defineProps<{ count: number; query: Record<string, string | undefined> }>()
const open = defineModel<boolean>('open', { required: true })

const api = useAdminApi()
const toast = useToast()
const exporting = ref(false)

async function download() {
  exporting.value = true
  try {
    const response = await api.raw<Blob>('/products/export', {
      query: { ...props.query, format: 'xlsx' },
      responseType: 'blob',
    })
    const url = URL.createObjectURL(response._data!)
    const link = document.createElement('a')
    link.href = url
    link.download = 'products.xlsx'
    link.click()
    URL.revokeObjectURL(url)
    open.value = false
  } catch (error) {
    toast.add({
      title:
        (error as { statusCode?: number }).statusCode === 413
          ? 'Товаров слишком много для одного файла, сузьте фильтры'
          : 'Не получилось выгрузить файл, попробуйте ещё раз',
      color: 'error',
    })
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Выгрузить товары"
  >
    <template #body>
      <div class="products-export-modal">
        <p class="products-export-modal__count">
          В файл попадут {{ plural(props.count, 'товар', 'товара', 'товаров') }} - по текущим фильтрам раздела, поиска и
          "Топовые"
        </p>
        <div class="products-export-modal__buttons">
          <UButton
            label="Скачать Excel"
            icon="i-lucide-file-spreadsheet"
            :loading="exporting"
            @click="download"
          />
        </div>
        <p class="products-export-modal__hint">В файле все колонки сайтов, даже если в списке выбраны не все.</p>
      </div>
    </template>
  </UModal>
</template>

<style scoped>
.products-export-modal {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.products-export-modal__count {
  font-size: 14px;
}

.products-export-modal__buttons {
  display: flex;
  gap: 8px;
}

.products-export-modal__hint {
  font-size: 13px;
  color: var(--ui-text-muted);
}
</style>
