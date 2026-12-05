<script setup lang="ts">
import type { AdminSectionsList, AdminSectionsProblem, AdminSiteSection } from '@limans/contracts/admin-sections'

const problemTexts: Record<AdminSectionsProblem, string> = {
  unknown_site: 'Такого сайта нет',
  unknown_section: 'Такого раздела нет',
  duplicate_section: 'Раздел добавлен дважды',
  slug_format: 'Код раздела - латинские буквы, цифры и дефис, от 2 до 30 знаков, начинается с буквы',
  slug_taken: 'Раздел с таким кодом уже есть',
  title_empty: 'Название не может быть пустым',
  title_too_long: 'Название длиннее 40 символов',
}

const sectionsApi = useAdminSections()
const { siteTitle } = useSites()
const sitesStore = useSitesStore()
const toast = useToast()
const confirm = useConfirm()

const { data } = await useAsyncData('admin-sections', async () => {
  const result = await sectionsApi.load()
  return result.ok ? result.value : null
})

const list = ref<AdminSectionsList | null>(data.value ?? null)
const draft = reactive<Record<string, AdminSiteSection[]>>({})
const saving = reactive<Record<string, boolean>>({})
const adding = reactive<Record<string, string | undefined>>({})
const newSection = reactive({ slug: '', title: '' })
const isCreating = ref(false)
const pruning = ref<string | null>(null)

function reset(from: AdminSectionsList) {
  list.value = from
  for (const site of from.sites) {
    draft[site.site] = site.items.map(item => ({ ...item }))
  }
}
if (data.value) {
  reset(data.value)
}

const sites = computed(() =>
  (list.value?.sites ?? []).filter(site => sitesStore.selected.length === 0 || sitesStore.selected.includes(site.site))
)

function titleOf(slug: string): string {
  return list.value?.sections.find(section => section.slug === slug)?.title ?? slug
}

function partsOf(slug: string): string {
  const parts = list.value?.sections.find(section => section.slug === slug)?.parts ?? []
  return parts.map(titleOf).join(', ')
}

function isDirty(site: string): boolean {
  const saved = list.value?.sites.find(entry => entry.site === site)?.items ?? []
  return JSON.stringify(saved) !== JSON.stringify(draft[site] ?? [])
}

const anyDirty = computed(() => sites.value.some(site => isDirty(site.site)))
useUnsavedGuard(() => anyDirty.value, 'Изменения разделов пропадут.')

function move(site: string, index: number, step: -1 | 1) {
  const items = draft[site]!
  const target = index + step
  if (target < 0 || target >= items.length) {
    return
  }
  ;[items[index], items[target]] = [items[target]!, items[index]!]
}

function freeSections(site: string) {
  const taken = new Set(draft[site]!.map(item => item.section))
  return (list.value?.sections ?? [])
    .filter(section => !taken.has(section.slug))
    .map(section => ({ label: `${section.title} (${section.slug})`, value: section.slug }))
}

function addToSite(site: string, slug: string | undefined) {
  if (!slug) {
    return
  }
  const title = titleOf(slug)
  const volume = /\d+\s*мл/u.exec(title)?.[0] ?? ''
  draft[site]!.push({
    section: slug,
    enabled: false,
    menuTitle: title.replace(volume, '').trim() || title,
    menuVolume: volume,
    menuNote: '',
    pageTitle: title.toUpperCase(),
  })
  adding[site] = undefined
}

function removeFromSite(site: string, index: number) {
  draft[site]!.splice(index, 1)
}

async function save(site: string) {
  saving[site] = true
  const result = await sectionsApi.save({ site, items: draft[site]! })
  saving[site] = false
  if (!result.ok) {
    const where = result.section ? ` (${titleOf(result.section)})` : ''
    toast.add({
      title: result.problem ? `${problemTexts[result.problem]}${where}` : 'Не получилось сохранить, попробуйте ещё раз',
      color: 'error',
    })
    return
  }
  reset(result.value)
  toast.add({ title: 'Сохранено. На сайте изменения видны в течение минуты', color: 'success' })
}

function discard(site: string) {
  const saved = list.value?.sites.find(entry => entry.site === site)
  draft[site] = (saved?.items ?? []).map(item => ({ ...item }))
}

async function create() {
  isCreating.value = true
  const result = await sectionsApi.create(newSection.slug.trim(), newSection.title)
  isCreating.value = false
  if (!result.ok) {
    toast.add({
      title: result.problem ? problemTexts[result.problem] : 'Не получилось создать раздел',
      color: 'error',
    })
    return
  }
  const keep = Object.fromEntries(Object.entries(draft).map(([site, items]) => [site, items]))
  list.value = result.value
  for (const [site, items] of Object.entries(keep)) {
    draft[site] = items
  }
  toast.add({ title: `Раздел "${newSection.title}" создан. Добавьте его сайту ниже и включите`, color: 'success' })
  newSection.slug = ''
  newSection.title = ''
}

async function prune(section: string) {
  const count = list.value?.noPhoto[section] ?? 0
  const ok = await confirm({
    title: `Удалить ${count} товаров без фото из раздела "${titleOf(section)}"?`,
    description:
      'Товары без фото и так не видны ни на одном сайте. Они пропадут и из списка товаров админки, как после кнопки "Удалить" в карточке. Остатки опенкарта это не трогает.',
    confirmLabel: 'Удалить',
    danger: true,
  })
  if (!ok) {
    return
  }
  pruning.value = section
  const result = await sectionsApi.prune(section)
  pruning.value = null
  if (!result.ok) {
    toast.add({ title: 'Не получилось удалить, попробуйте ещё раз', color: 'error' })
    return
  }
  toast.add({ title: `Удалено товаров: ${result.value.removed}`, color: 'success' })
  const reloaded = await sectionsApi.load()
  if (reloaded.ok && list.value) {
    list.value = { ...list.value, noPhoto: reloaded.value.noPhoto }
  }
}

const pruneRows = computed(() =>
  Object.entries(list.value?.noPhoto ?? {})
    .filter(([, count]) => count > 0)
    .map(([section, count]) => ({ section, count }))
)
</script>

<template>
  <AdminPanel title="Разделы">
    <div class="sections-page">
      <p class="sections-page__lead">
        Какие разделы показывает сайт и в каком порядке они стоят в нижнем меню. Выключенный раздел пропадает с сайта
        целиком: из меню, каталога, поиска и корзины. Товары при этом остаются в админке, остатки из опенкарта приходят
        как раньше - раздел прячется только для покупателя. Сборный раздел (например, "Парфуми 100 мл") сам показывает
        товары своих разделов, даже если они выключены; включённые отдельно, они остаются и своими плитками. Здесь
        только сайты, у которых разделы ведутся в админке.
      </p>

      <p
        v-if="sites.length === 0"
        class="sections-page__empty"
      >
        Ни у одного выбранного сайта разделы не ведутся в админке.
      </p>

      <section
        v-for="site in sites"
        :key="site.site"
        class="sections-site"
      >
        <h2 class="sections-site__title">{{ siteTitle(site.site) }}</h2>
        <div class="sections-site-list">
          <div
            v-for="(item, index) in draft[site.site]"
            :key="item.section"
            class="sections-site-list-row"
            :class="{ off: !item.enabled }"
          >
            <div class="sections-site-list-row__order">
              <UButton
                icon="i-lucide-arrow-up"
                size="xs"
                color="neutral"
                variant="ghost"
                :disabled="index === 0"
                aria-label="Выше"
                @click="move(site.site, index, -1)"
              />
              <UButton
                icon="i-lucide-arrow-down"
                size="xs"
                color="neutral"
                variant="ghost"
                :disabled="index === draft[site.site]!.length - 1"
                aria-label="Ниже"
                @click="move(site.site, index, 1)"
              />
            </div>
            <USwitch
              v-model="item.enabled"
              :aria-label="`${titleOf(item.section)}, ${siteTitle(site.site)}`"
            />
            <div class="sections-site-list-row__name">
              <strong>{{ titleOf(item.section) }}</strong>
              <span class="sections-site-list-row__state">{{ item.enabled ? 'включён' : 'выключен' }}</span>
              <span
                v-if="partsOf(item.section)"
                class="sections-site-list-row__state"
              >
                сам собирает: {{ partsOf(item.section) }}
              </span>
            </div>
            <UFormField
              label="Плитка меню"
              size="sm"
            >
              <UInput
                v-model="item.menuTitle"
                size="sm"
              />
            </UFormField>
            <UFormField
              label="Объём на плитке"
              size="sm"
            >
              <UInput
                v-model="item.menuVolume"
                size="sm"
              />
            </UFormField>
            <UFormField
              label="Строка под плиткой"
              size="sm"
            >
              <UInput
                v-model="item.menuNote"
                size="sm"
                placeholder="Від ... грн"
              />
            </UFormField>
            <UFormField
              label="Заголовок раздела"
              size="sm"
            >
              <UInput
                v-model="item.pageTitle"
                size="sm"
              />
            </UFormField>
            <UButton
              icon="i-lucide-x"
              size="xs"
              color="neutral"
              variant="ghost"
              aria-label="Убрать раздел с сайта"
              @click="removeFromSite(site.site, index)"
            />
          </div>
        </div>
        <div class="sections-site__actions">
          <USelectMenu
            v-model="adding[site.site]"
            :items="freeSections(site.site)"
            value-key="value"
            placeholder="Добавить раздел на сайт"
            class="sections-site__add"
            @update:model-value="slug => addToSite(site.site, slug as string | undefined)"
          />
          <template v-if="isDirty(site.site)">
            <UButton
              label="Сохранить"
              :loading="saving[site.site]"
              @click="save(site.site)"
            />
            <UButton
              label="Отменить"
              color="neutral"
              variant="ghost"
              @click="discard(site.site)"
            />
          </template>
        </div>
      </section>

      <section class="sections-site">
        <h2 class="sections-site__title">Новая категория товаров</h2>
        <p class="sections-page__lead">
          Например "Гель для душу 250 мл". Раздел появляется для всех сайтов выключенным; дальше добавьте его нужному
          сайту выше и включите - он встанет плиткой в нижнее меню. Товары в раздел попадают файлом товаров или из
          карточки товара, раздел указывается его кодом.
        </p>
        <div class="sections-site__actions">
          <UInput
            v-model="newSection.title"
            placeholder="Название, например Гель для душу 250 мл"
            class="sections-site__add"
          />
          <UInput
            v-model="newSection.slug"
            placeholder="Код латиницей, например gel250"
          />
          <UButton
            label="Создать раздел"
            :loading="isCreating"
            :disabled="!newSection.slug || !newSection.title"
            @click="create"
          />
        </div>
      </section>

      <section
        v-if="pruneRows.length"
        class="sections-site"
      >
        <h2 class="sections-site__title">Товары без фото</h2>
        <p class="sections-page__lead">
          Товар без фото на сайте не показывается. Когда фото загружены, лишние товары раздела можно убрать одной
          кнопкой.
        </p>
        <div
          v-for="row in pruneRows"
          :key="row.section"
          class="sections-site__actions"
        >
          <span class="sections-site__prune-name">{{ titleOf(row.section) }} - без фото {{ row.count }}</span>
          <UButton
            label="Удалить товары без фото"
            color="error"
            variant="soft"
            :loading="pruning === row.section"
            @click="prune(row.section)"
          />
        </div>
      </section>
    </div>
  </AdminPanel>
</template>

<style scoped>
.sections-page {
  display: flex;
  flex-direction: column;
  gap: 24px;
  max-width: 1200px;
}

.sections-page__lead,
.sections-page__empty {
  color: var(--ui-text-muted);
  font-size: 14px;
}

.sections-site {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sections-site__title {
  font-size: 16px;
  font-weight: 700;
}

.sections-site-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sections-site-list-row {
  display: grid;
  grid-template-columns: auto auto minmax(140px, 1fr) repeat(4, minmax(110px, 1fr)) auto;
  align-items: end;
  gap: 8px 12px;
  padding: 10px 12px;
  border: 1px solid var(--ui-border);
  border-radius: 8px;
}

.sections-site-list-row.off {
  background: var(--ui-bg-muted);
}

.sections-site-list-row__order {
  display: flex;
  flex-direction: column;
}

.sections-site-list-row__name {
  display: flex;
  flex-direction: column;
  align-self: center;
}

.sections-site-list-row__state {
  color: var(--ui-text-muted);
  font-size: 12px;
}

.sections-site__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.sections-site__add {
  min-width: 280px;
}

.sections-site__prune-name {
  min-width: 280px;
}

@media (max-width: 900px) {
  .sections-site-list-row {
    grid-template-columns: auto auto 1fr;
  }
}
</style>
