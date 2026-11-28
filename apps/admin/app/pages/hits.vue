<script setup lang="ts">
import type { AdminHitsOrder } from '@limans/contracts/admin-hits'
import type { AdminProductsResponse } from '@limans/contracts/admin-products'
import { orderHits } from '@limans/domain/hits'

const COMPACT_KEY = 'admin-hits-compact'

const api = useAdminApi()
const hitsApi = useAdminHits()
const toast = useToast()

const { data } = await useAsyncData('admin-hits', () =>
  Promise.all([api<AdminProductsResponse>('/products'), hitsApi.load()])
)
const products = computed(() => {
  const response = data.value?.[0]
  return response && 'products' in response ? response.products : []
})
const productOf = computed(() => new Map(products.value.map(product => [product.sku, product])))

const members = computed(() => products.value.filter(product => product.isTop).map(product => product.sku))

const baseline = ref<AdminHitsOrder>(data.value?.[1] ?? [])
const draft = ref<string[]>([])
const isSaving = ref(false)

function resetDraft() {
  draft.value = [...baseline.value]
}
resetDraft()

const items = computed(() => orderHits(members.value, draft.value))

function sameList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((sku, index) => sku === b[index])
}

const isDirty = computed(() => !sameList(items.value, orderHits(members.value, baseline.value)))
useUnsavedGuard(() => isDirty.value, 'Новый порядок хитов пропадёт.')

function readCompact(): boolean {
  try {
    return localStorage.getItem(COMPACT_KEY) === '1'
  } catch {
    return false
  }
}

function saveCompact(value: boolean): boolean {
  try {
    localStorage.setItem(COMPACT_KEY, value ? '1' : '0')
    return true
  } catch {
    return false
  }
}

const compact = ref(readCompact())
watch(compact, saveCompact)

const layout = computed({
  get: () => (compact.value ? 'compact' : 'full'),
  set: value => (compact.value = value === 'compact'),
})
const layoutTabs = [
  { label: 'Подробно', value: 'full', icon: 'i-lucide-rows-3' },
  { label: 'Компактно', value: 'compact', icon: 'i-lucide-align-justify' },
]

async function saveAll() {
  isSaving.value = true
  const saved = await hitsApi.save({ hits: items.value })
  isSaving.value = false
  if (!saved) {
    toast.add({ title: 'Не получилось сохранить порядок, попробуйте ещё раз', color: 'error' })
    return
  }
  baseline.value = saved
  resetDraft()
  toast.add({ title: 'Сохранено', color: 'success' })
}
</script>

<template>
  <AdminPanel title="Хиты">
    <div class="hits-page">
      <div class="hits-page__toolbar">
        <UTabs
          v-model="layout"
          :items="layoutTabs"
          :content="false"
          variant="pill"
          size="sm"
        />
        <span class="hits-page__layout-note">
          {{
            compact
              ? 'Короткие строки, весь список на одном экране. Тяните товар за любое место строки'
              : 'Название и артикул. Тяните товар за ручку слева или двигайте стрелками'
          }}
        </span>
      </div>
      <HitsList
        :items="items"
        :products="productOf"
        :compact="compact"
        @update:items="order => (draft = order)"
      />
    </div>

    <SaveBar
      v-if="isDirty"
      message="Порядок хитов изменён"
      :can-save="!isSaving"
      @save="saveAll"
      @discard="resetDraft"
    />
  </AdminPanel>
</template>

<style scoped>
.hits-page {
  max-width: 1200px;
}

.hits-page__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin-bottom: 12px;
}

.hits-page__layout-note {
  color: var(--ui-text-muted);
  font-size: 13px;
}
</style>
