<script setup lang="ts">
import ProductEditor from '~/components/ProductEditor.vue'

const route = useRoute()
const productCard = useProductCard()
const previous = useRouter().options.history.state.back
const backTo = typeof previous === 'string' && /^\/products(\?|$)/.test(previous) ? previous : '/products'

const sku = computed(() => String(route.params.sku))
const isNew = computed(() => sku.value === 'new')
const { data, error, refresh, status } = await useAsyncData(
  () => `admin-product-${sku.value}`,
  () => (isNew.value ? productCard.loadNew() : productCard.load(sku.value)),
  { watch: [sku] }
)

const editorRef = ref<InstanceType<typeof ProductEditor> | null>(null)

const title = computed(() => {
  if (isNew.value) {
    return 'Новый товар'
  }
  if (!data.value) {
    return 'Товар'
  }
  return editorRef.value?.commonTitle || data.value.product.title
})
const subtitle = computed(() => (data.value && !isNew.value ? `Артикул ${sku.value}` : undefined))

useUnsavedGuard(() => Boolean(editorRef.value?.isDirty), 'Правки в карточке товара пропадут.')
</script>

<template>
  <AdminPanel
    :title="title"
    :subtitle="subtitle"
    :back-to="backTo"
    back-label="Товары"
  >
    <UEmpty
      v-if="error"
      icon="i-lucide-triangle-alert"
      title="Не получилось открыть товар"
      :actions="[{ label: 'Повторить', color: 'neutral', variant: 'outline', onClick: () => refresh() }]"
    />
    <UEmpty
      v-else-if="!data && status === 'success'"
      icon="i-lucide-package-x"
      title="Товар не найден"
      description="Такого артикула нет в каталоге"
    >
      <template #actions>
        <UButton
          label="К списку товаров"
          to="/products"
        />
      </template>
    </UEmpty>
    <template v-else-if="data">
      <ProductEditor
        :key="sku"
        ref="editorRef"
        :product="data.product"
        :options="data.options"
        :is-new="isNew"
        :sources="data.sources"
      />
      <SaveBar
        v-if="editorRef?.isDirty"
        message="Есть несохранённые изменения"
        :save-label="isNew ? 'Создать товар' : undefined"
        :can-save="editorRef?.canSave"
        @save="editorRef?.save()"
        @discard="editorRef?.cancel()"
      />
    </template>
  </AdminPanel>
</template>
