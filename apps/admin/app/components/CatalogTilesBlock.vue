<script setup lang="ts">
import type { AdminCatalogTile } from '@limans/contracts/admin-catalog-tiles'
import { CATALOG_TILE_LABELS, TILE_IMAGE_SIZE, TILE_PRICE_TEXT_MAX } from '@limans/domain/catalog-tiles'

const props = defineProps<{
  site: { slug: string; title: string }
  tiles: AdminCatalogTile[]
}>()

const ACCEPT = 'image/jpeg,image/png,image/webp'

const tilesApi = useAdminCatalogTiles()
const toast = useToast()

const saved = ref<AdminCatalogTile[]>(props.tiles.map(tile => ({ ...tile })))
const rows = ref<AdminCatalogTile[]>(props.tiles.map(tile => ({ ...tile })))
const uploading = ref<string[]>([])
const picked = ref<File | null>(null)
const pickedFor = ref<string | null>(null)

const isUploading = computed(() => uploading.value.length > 0)
const isDirty = computed(() => JSON.stringify(rows.value) !== JSON.stringify(saved.value))
const tooLong = (tile: AdminCatalogTile) => [...tile.priceText.trim()].length > TILE_PRICE_TEXT_MAX
const hasProblem = computed(() => rows.value.some(tooLong))

async function upload(key: string, file: File) {
  uploading.value = [...uploading.value, key]
  try {
    const response = await tilesApi.uploadImage(file)
    if ('path' in response) {
      rows.value.find(row => row.key === key)!.image = response.path
    }
  } catch (error) {
    const code = apiErrorBody<{ error?: string }>(error)?.error
    toast.add({
      title:
        code === 'too_large'
          ? 'Картинка больше 5 МБ'
          : code === 'invalid_image'
            ? 'Нужна картинка JPEG, PNG или WebP'
            : 'Не получилось загрузить картинку, попробуйте ещё раз',
      color: 'error',
    })
  } finally {
    uploading.value = uploading.value.filter(item => item !== key)
  }
}

function choose(tile: AdminCatalogTile, pick: () => void) {
  pickedFor.value = tile.key
  pick()
}

watch(picked, file => {
  const key = pickedFor.value
  picked.value = null
  pickedFor.value = null
  if (file && key) {
    void upload(key, file)
  }
})

async function save(): Promise<boolean> {
  if (hasProblem.value) {
    toast.add({ title: `Красный текст плитки не длиннее ${TILE_PRICE_TEXT_MAX} знаков`, color: 'error' })
    return false
  }
  const result = await tilesApi.save(
    props.site.slug,
    rows.value.map(tile => ({ ...tile, priceText: tile.priceText.trim() }))
  )
  if (!result) {
    toast.add({ title: 'Не получилось сохранить плитки каталога, попробуйте ещё раз', color: 'error' })
    return false
  }
  if ('missingImage' in result) {
    toast.add({
      title: `Плитка "${CATALOG_TILE_LABELS[result.missingImage]}": файла картинки на сервере нет, загрузите её заново`,
      color: 'error',
    })
    return false
  }
  saved.value = result.tiles.map(tile => ({ ...tile }))
  rows.value = result.tiles.map(tile => ({ ...tile }))
  return true
}

function discard() {
  rows.value = saved.value.map(tile => ({ ...tile }))
}

defineExpose({ isDirty, isUploading, save, discard })
</script>

<template>
  <section class="catalog-tiles-block">
    <div class="catalog-tiles-block__heading">
      <h2 class="catalog-tiles-block__title">
        Плитки каталога
        <UBadge
          :label="site.title"
          color="neutral"
          variant="subtle"
        />
      </h2>
      <p class="catalog-tiles-block__description">
        Плитки меню "Каталог" в нижней панели телефона. У каждой плитки своя картинка и красный текст под названием,
        например "Від 129 грн". Пустой красный текст значит, что под названием ничего не пишется. Пока своей картинки
        нет, показывается стандартная.
      </p>
      <p class="catalog-tiles-block__size">
        Размер картинки: квадрат {{ TILE_IMAGE_SIZE }} на {{ TILE_IMAGE_SIZE }} пикселей. Если картинка другого размера
        или не квадратная, сайт сам обрежет её по центру до квадрата, поэтому лучше сразу загружать квадратную, не
        меньше {{ TILE_IMAGE_SIZE }} на {{ TILE_IMAGE_SIZE }}. Подходят JPEG, PNG и WebP, до 5 МБ.
      </p>
    </div>
    <ul class="catalog-tiles-block__list">
      <li
        v-for="tile in rows"
        :key="tile.key"
        class="catalog-tiles-block__item"
      >
        <div class="catalog-tiles-block__picture">
          <img
            v-if="tile.image"
            :src="tile.image"
            :alt="CATALOG_TILE_LABELS[tile.key]"
            class="catalog-tiles-block__preview"
          />
          <span
            v-else
            class="catalog-tiles-block__standard"
          >
            Стандартная
          </span>
        </div>
        <div class="catalog-tiles-block__fields">
          <span class="catalog-tiles-block__name">{{ CATALOG_TILE_LABELS[tile.key] }}</span>
          <UFormField
            :error="tooLong(tile) ? `Не длиннее ${TILE_PRICE_TEXT_MAX} знаков` : undefined"
            class="catalog-tiles-block__price"
          >
            <UInput
              v-model="tile.priceText"
              :aria-label="`Красный текст, ${CATALOG_TILE_LABELS[tile.key]}`"
              placeholder="Красный текст, например Від 129 грн"
              class="w-full"
            />
          </UFormField>
          <div class="catalog-tiles-block__actions">
            <UFileUpload
              v-slot="{ open: pick }"
              v-model="picked"
              :accept="ACCEPT"
            >
              <UButton
                :label="tile.image ? 'Заменить картинку' : 'Загрузить картинку'"
                icon="i-lucide-upload"
                color="neutral"
                variant="outline"
                size="sm"
                :loading="uploading.includes(tile.key)"
                @click="choose(tile, pick)"
              />
            </UFileUpload>
            <UButton
              v-if="tile.image"
              label="Вернуть стандартную"
              icon="i-lucide-x"
              color="neutral"
              variant="ghost"
              size="sm"
              @click="tile.image = null"
            />
          </div>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.catalog-tiles-block {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 24px 0;
  border-top: 1px solid var(--ui-border);
}

.catalog-tiles-block__heading {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.catalog-tiles-block__title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
}

.catalog-tiles-block__description,
.catalog-tiles-block__size {
  color: var(--ui-text-muted);
  font-size: 13px;
}

.catalog-tiles-block__size {
  color: var(--ui-text);
  font-weight: 600;
}

.catalog-tiles-block__list {
  display: flex;
  flex-direction: column;
}

.catalog-tiles-block__item {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: var(--admin-row-pad) 0;
  border-top: 1px solid var(--ui-border);
}

.catalog-tiles-block__picture {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 72px;
  height: 72px;
  overflow: hidden;
  background: var(--ui-bg-muted);
  border: 1px solid var(--ui-border);
  border-radius: 6px;
}

.catalog-tiles-block__preview {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.catalog-tiles-block__standard {
  padding: 4px;
  color: var(--ui-text-muted);
  font-size: 11px;
  text-align: center;
}

.catalog-tiles-block__fields {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  min-width: 0;
}

.catalog-tiles-block__name {
  flex: 0 0 160px;
  font-size: 14px;
  font-weight: 600;
}

.catalog-tiles-block__price {
  flex: 1 1 220px;
  max-width: 320px;
}

.catalog-tiles-block__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
