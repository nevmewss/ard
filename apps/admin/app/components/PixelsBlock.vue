<script setup lang="ts">
import { parsePixelIds, settingProblem, type PixelKey, type SettingProblem } from '@limans/domain/site-settings'

export type PixelRow = { key: PixelKey; label: string; hint: string; sites: Record<string, string[] | undefined> }
export type PixelSite = { slug: string; title: string }

const props = defineProps<{
  rows: PixelRow[]
  sites: PixelSite[]
  describe: (key: PixelKey, problem: SettingProblem) => string
}>()
const emit = defineEmits<{ change: [key: PixelKey, site: string, ids: string[]] }>()

const tooltipUi = { content: 'h-auto max-w-72 py-2 text-sm', text: 'whitespace-normal overflow-visible' }

const lists = reactive<Record<string, string[]>>({})

function cell(key: PixelKey, site: string): string {
  return `${key}:${site}`
}

function idsOf(key: PixelKey, values: string[]): string[] {
  return parsePixelIds(key, values.join(' '))
}

function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index])
}

watch(
  () => [props.rows, props.sites] as const,
  ([rows, sites]) => {
    for (const row of rows) {
      for (const site of sites) {
        const ids = row.sites[site.slug] ?? []
        const name = cell(row.key, site.slug)
        if (!sameIds(idsOf(row.key, lists[name] ?? []), ids)) {
          lists[name] = [...ids]
        }
      }
    }
  },
  { deep: true, immediate: true }
)

function publish(key: PixelKey, site: string) {
  emit('change', key, site, idsOf(key, lists[cell(key, site)] ?? []))
}

function onInput(key: PixelKey, site: string, index: number, value: string | number) {
  const list = lists[cell(key, site)]!
  const text = key === 'pixels.meta' ? String(value) : String(value).toUpperCase()
  const pasted = parsePixelIds(key, text)
  list.splice(index, 1, ...(pasted.length > 1 ? pasted : [text]))
  publish(key, site)
}

function onBlur(key: PixelKey, site: string, index: number) {
  const list = lists[cell(key, site)]!
  list[index] = list[index]!.trim()
}

function remove(key: PixelKey, site: string, index: number) {
  lists[cell(key, site)]!.splice(index, 1)
  publish(key, site)
}

async function add(key: PixelKey, site: string) {
  const list = lists[cell(key, site)]!
  list.push('')
  await nextTick()
  document.getElementById(`pixels-${key}-${site}-${list.length - 1}`)?.focus()
}

function fieldError(key: PixelKey, list: string[], index: number): string | undefined {
  const id = parsePixelIds(key, list[index]!)[0]
  if (id === undefined) {
    return undefined
  }
  const problem = settingProblem(key, [id])
  if (problem) {
    return props.describe(key, problem)
  }
  const earlier = list.slice(0, index).some(other => parsePixelIds(key, other)[0] === id)
  return earlier ? props.describe(key, 'duplicate') : undefined
}
</script>

<template>
  <div class="pixels-block">
    <div
      v-for="site in sites"
      :key="site.slug"
      class="pixels-block__site"
    >
      <h3 class="pixels-block__name">{{ site.title }}</h3>
      <div class="pixels-block__fields">
        <div
          v-for="row in rows"
          :id="`field-${row.key}-${site.slug}`"
          :key="row.key"
          class="pixels-block__field"
        >
          <span class="pixels-block__label">
            {{ row.label }}
            <UTooltip
              :text="row.hint"
              :delay-duration="0"
              :ui="tooltipUi"
            >
              <UIcon
                name="i-lucide-circle-help"
                class="pixels-block__hint"
                tabindex="0"
                :aria-label="`Что это, ${row.label}`"
              />
            </UTooltip>
          </span>
          <div
            v-for="(value, index) in lists[cell(row.key, site.slug)]"
            :key="index"
            class="pixels-block__item"
          >
            <div class="pixels-block__line">
              <UInput
                :id="`pixels-${row.key}-${site.slug}-${index}`"
                :model-value="value"
                :aria-label="`${row.label}, ${site.title}, номер ${index + 1}`"
                size="md"
                :color="fieldError(row.key, lists[cell(row.key, site.slug)]!, index) ? 'error' : undefined"
                :highlight="Boolean(fieldError(row.key, lists[cell(row.key, site.slug)]!, index))"
                class="pixels-block__input"
                @update:model-value="text => onInput(row.key, site.slug, index, text)"
                @blur="onBlur(row.key, site.slug, index)"
              />
              <UButton
                icon="i-lucide-trash-2"
                color="neutral"
                variant="ghost"
                :aria-label="`Убрать номер ${index + 1}, ${row.label}, ${site.title}`"
                @click="remove(row.key, site.slug, index)"
              />
            </div>
            <p
              v-if="fieldError(row.key, lists[cell(row.key, site.slug)]!, index)"
              class="pixels-block__error"
            >
              {{ fieldError(row.key, lists[cell(row.key, site.slug)]!, index) }}
            </p>
          </div>
          <p
            v-if="!lists[cell(row.key, site.slug)]?.length"
            class="pixels-block__empty"
          >
            {{ row.key === 'pixels.gtm' ? 'контейнера нет' : 'пикселя нет' }}
          </p>
          <UButton
            icon="i-lucide-plus"
            :label="row.key === 'pixels.gtm' ? 'Добавить контейнер' : 'Добавить пиксель'"
            color="neutral"
            variant="ghost"
            size="sm"
            class="pixels-block__add"
            @click="add(row.key, site.slug)"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pixels-block {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.pixels-block__site {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pixels-block__name {
  font-size: 14px;
  font-weight: 600;
}

.pixels-block__fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 12px;
}

.pixels-block__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.pixels-block__label {
  color: var(--ui-text-muted);
  font-size: 13px;
}

.pixels-block__hint {
  width: 14px;
  height: 14px;
  margin-left: 4px;
  vertical-align: -2px;
  color: var(--ui-text-dimmed);
  cursor: help;
}

.pixels-block__item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.pixels-block__line {
  display: flex;
  align-items: center;
  gap: 4px;
}

.pixels-block__input {
  flex: 1;
  min-width: 0;
}

.pixels-block__error {
  color: var(--ui-error);
  font-size: 13px;
}

.pixels-block__empty {
  color: var(--ui-text-dimmed);
  font-size: 13px;
}

.pixels-block__add {
  align-self: flex-start;
}
</style>
