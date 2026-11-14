<script setup lang="ts">
import type { AdminProductRow } from '@limans/contracts/admin-products'
import { matchPhotoFiles } from '@limans/domain/admin-photo-batch'
import type { PhotoLinked } from '~/composables/useProductPhotos'

export type PhotoBatchApplied = PhotoLinked & { site: string | null; count: number }

const UPLOAD_PARALLEL = 4
const tooltipUi = { content: 'h-auto max-w-72 py-2 text-sm', text: 'whitespace-normal overflow-visible' }

const props = defineProps<{ products: AdminProductRow[] }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ applied: [payload: PhotoBatchApplied] }>()

const sitesStore = useSitesStore()
const productPhotos = useProductPhotos()
const toast = useToast()
const isNarrow = useIsNarrow()

const files = ref<File[] | null>(null)
const target = ref('common')
const guideOpen = ref(false)
const isWorking = ref(false)
const progress = ref({ done: 0, total: 0 })
const failures = ref(new Map<File, string>())
const previews = new Map<File, string>()

const targetOptions = computed(() => [
  { label: 'Общее', value: 'common' },
  ...sitesStore.sites.map(site => ({ label: site.title, value: site.slug })),
])

const titles = computed(() => new Map(props.products.map(product => [product.sku, product.title])))
const match = computed(() =>
  matchPhotoFiles(
    (files.value ?? []).map(file => file.name),
    titles.value.keys()
  )
)
const entries = computed(() => (files.value ?? []).map((file, index) => ({ file, row: match.value.rows[index]! })))
const progressText = computed(() =>
  progress.value.done < progress.value.total
    ? `Загружено ${progress.value.done} из ${progress.value.total}`
    : 'Прикрепляю фото к товарам'
)

function previewOf(file: File) {
  const known = previews.get(file)
  if (known) {
    return known
  }
  const url = URL.createObjectURL(file)
  previews.set(file, url)
  return url
}

function clear() {
  for (const url of previews.values()) {
    URL.revokeObjectURL(url)
  }
  previews.clear()
  files.value = null
  failures.value = new Map()
}

watch(open, isOpen => {
  if (isOpen) {
    target.value = 'common'
  } else {
    clear()
  }
})

watch(files, () => {
  failures.value = new Map()
})

function statusText(row: { problem: string | null }, file: File) {
  if (failures.value.has(file)) {
    return failures.value.get(file)
  }
  return row.problem === 'duplicate' ? 'два файла на один артикул, ни один не загрузится' : undefined
}

async function apply() {
  const site = target.value === 'common' ? null : target.value
  const jobs = entries.value.filter(entry => entry.row.problem === null)
  const uploaded: { sku: string; path: string; file: File }[] = []
  const failed = new Map<File, string>()
  progress.value = { done: 0, total: jobs.length }
  isWorking.value = true
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(UPLOAD_PARALLEL, jobs.length) }, async () => {
      while (next < jobs.length) {
        const { file, row } = jobs[next++]!
        const result = await productPhotos.upload(row.sku!, site, file)
        if ('path' in result) {
          uploaded.push({ sku: row.sku!, path: result.path, file })
        } else {
          failed.set(file, photoFailureText(result.failure))
        }
        progress.value.done++
      }
    })
  )
  const { linked, failed: unlinked } = await productPhotos.linkChunked(
    site,
    uploaded.map(({ sku, path }) => ({ sku, path })),
    false
  )
  isWorking.value = false
  const unlinkedSkus = new Set(unlinked.map(({ sku }) => sku))
  for (const { sku, file } of uploaded) {
    if (unlinkedSkus.has(sku)) {
      failed.set(file, 'не прикрепилось к товару, попробуйте ещё раз')
    }
  }
  if (unlinked.length) {
    toast.add({ title: 'Часть фото не прикрепилась, они остались в окне', color: 'error' })
  }
  const anyLinked = linked.products.length > 0
  if (anyLinked) {
    emit('applied', { ...linked, site, count: uploaded.length - unlinked.length })
  }
  if (anyLinked) {
    const remaining = (files.value ?? []).filter(file => failed.has(file))
    if (!remaining.length) {
      open.value = false
      return
    }
    files.value = remaining
    await nextTick()
  }
  failures.value = failed
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Фото пачкой"
    :fullscreen="isNarrow"
  >
    <template #actions>
      <UButton
        label="Как пользоваться?"
        icon="i-lucide-circle-help"
        color="neutral"
        variant="ghost"
        size="sm"
        @click="guideOpen = true"
      />
    </template>
    <template #body>
      <UModal
        v-model:open="guideOpen"
        title="Как пользоваться"
        :fullscreen="isNarrow"
        :ui="{ content: 'sm:max-w-3xl' }"
      >
        <template #body>
          <ol class="photo-batch-guide">
            <li>
              Имя файла - артикул товара, например "2.jpg" или "0013.webp". Совпасть должно точь-в-точь, "013" и "0013"
              - разные товары.
            </li>
            <li>
              В поле "Куда" выберите "Общее" или сайт. Общее фото видно на всех сайтах, где нет своего, фото сайта -
              только на этом сайте.
            </li>
            <li v-if="isNarrow">Нажмите на поле в окне и выберите файлы, можно сразу много.</li>
            <li v-else>Перетащите файлы в окно, можно сразу много и прямо из скачанного архива.</li>
            <li>
              Проверьте таблицу, там видно, к какому товару ляжет каждое фото. Файлы с пометкой "не найден" и два файла
              на один артикул пропустятся.
            </li>
            <li>
              Нажмите "Применить". Фото у найденных товаров заменятся сразу, 10 секунд их можно вернуть кнопкой
              "Вернуть". Если какой-то файл не загрузился, он останется в окне с причиной, остальные применятся.
            </li>
          </ol>
        </template>
      </UModal>
      <div class="photo-batch-modal">
        <UFormField label="Куда">
          <USelect
            v-model="target"
            :items="targetOptions"
            aria-label="Куда применить фото"
            :ui="{ base: 'w-55' }"
          />
        </UFormField>
        <UFileUpload
          v-model="files"
          multiple
          :preview="false"
          :label="isNarrow ? 'Выберите файлы фото' : 'Перетащите файлы фото сюда'"
          description="Имя файла - артикул товара"
          aria-label="Файлы фото"
        />
        <div
          v-if="isWorking"
          class="photo-batch-modal-progress"
          role="status"
        >
          <p class="photo-batch-modal__summary">{{ progressText }}</p>
          <UProgress
            :model-value="progress.done"
            :max="progress.total"
            size="sm"
          />
        </div>
        <p
          v-else-if="entries.length"
          class="photo-batch-modal__summary"
        >
          Найдено {{ match.found }} из {{ entries.length }}
        </p>
        <div
          v-if="entries.length"
          class="photo-batch-modal-table__scroll"
        >
          <table class="photo-batch-modal-table">
            <thead>
              <tr>
                <th class="photo-batch-modal-table__head" />
                <th class="photo-batch-modal-table__head">Файл</th>
                <th class="photo-batch-modal-table__head">Товар</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="({ file, row }, index) in entries"
                :key="`${index}:${file.name}`"
              >
                <td class="photo-batch-modal-table__cell">
                  <img
                    :src="previewOf(file)"
                    :alt="file.name"
                    class="photo-batch-modal-table__preview"
                  />
                </td>
                <td class="photo-batch-modal-table__cell">{{ file.name }}</td>
                <td class="photo-batch-modal-table__cell">
                  <span
                    v-if="statusText(row, file)"
                    class="photo-batch-modal-table__not-found"
                  >
                    {{ row.sku ? `${row.sku}, ` : '' }}{{ statusText(row, file) }}
                  </span>
                  <span v-else-if="row.sku">{{ row.sku }}, {{ titles.get(row.sku) }}</span>
                  <span
                    v-else
                    class="photo-batch-modal-table__not-found"
                  >
                    не найден
                    <UTooltip
                      text="Товара с таким артикулом нет в каталоге. Имя файла должно быть артикулом товара, например 2.jpg. Этот файл будет пропущен"
                      :delay-duration="0"
                      :content="{ side: 'bottom' }"
                      :ui="tooltipUi"
                    >
                      <UIcon
                        name="i-lucide-circle-help"
                        class="photo-batch-modal-table__help"
                      />
                    </UTooltip>
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
    <template #footer>
      <UButton
        label="Применить"
        :disabled="match.found === 0 || isWorking"
        :loading="isWorking"
        @click="apply"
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
.photo-batch-guide {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-left: 20px;
  list-style: decimal;
  font-size: 14px;
}

.photo-batch-modal {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.photo-batch-modal__summary {
  font-size: 13px;
  color: var(--ui-text-muted);
}

.photo-batch-modal-progress {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.photo-batch-modal-table {
  border-collapse: collapse;
  width: 100%;
}

.photo-batch-modal-table__head {
  padding: 6px 8px;
  text-align: left;
  font-size: 13px;
  color: var(--ui-text-muted);
}

.photo-batch-modal-table__cell {
  padding: 4px 8px;
  border-top: 1px solid var(--ui-border);
  font-size: 13px;
}

.photo-batch-modal-table__preview {
  width: 36px;
  min-width: 36px;
  height: 36px;
  object-fit: cover;
  border-radius: 4px;
}

.photo-batch-modal-table__not-found {
  color: var(--ui-error);
}

.photo-batch-modal-table__help {
  vertical-align: text-bottom;
  color: var(--ui-text-muted);
}

.photo-batch-modal-table__scroll {
  max-height: 320px;
  overflow-y: auto;
}

@media (max-width: 767px) {
  .photo-batch-modal-table__cell {
    overflow-wrap: anywhere;
  }
}
</style>
