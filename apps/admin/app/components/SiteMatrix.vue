<script setup lang="ts">
import { sectionsText } from '@limans/domain/site-settings'

export type MatrixRange = { min: number; max: number }
export type MatrixAddress = { name: string; line: string }
export type MatrixValue = number | string | MatrixRange | MatrixAddress[] | string[] | null
export type MatrixMark = { level: 'error' | 'warning'; text: string }
export type MatrixSite = { slug: string; title: string }
export type MatrixRow = {
  key: string
  label: string
  hint?: string
  kind: 'number' | 'range' | 'text' | 'addresses' | 'sections'
  suffix?: string
  normalize?: (text: string) => string
  display?: (text: string) => string
  wide?: boolean
  common: MatrixValue
  sites: Record<string, MatrixValue | undefined>
  isSiteOnly?: boolean
  isCommonOnly?: boolean
  marks?: Record<string, MatrixMark>
}

const props = defineProps<{ rows: MatrixRow[]; sites: MatrixSite[] }>()
const emit = defineEmits<{
  common: [key: string, value: MatrixValue]
  site: [key: string, site: string, value: MatrixValue | undefined]
}>()

const tooltipUi = { content: 'h-auto max-w-72 py-2 text-sm', text: 'whitespace-normal overflow-visible' }

const isNarrow = useIsNarrow()
const hasCommon = computed(() => props.rows.some(row => !row.isSiteOnly))

const narrowOptions = computed(() => [
  ...(hasCommon.value ? [{ label: 'Общее', value: 'common' }] : []),
  ...props.sites.map(site => ({ label: site.title, value: site.slug })),
])
const narrowColumn = ref(narrowOptions.value[0]?.value ?? '')
const shownSites = computed(() =>
  isNarrow.value ? props.sites.filter(site => site.slug === narrowColumn.value) : props.sites
)
const showsCommon = computed(() => hasCommon.value && (!isNarrow.value || narrowColumn.value === 'common'))

watch(narrowOptions, options => {
  if (!options.some(option => option.value === narrowColumn.value)) {
    narrowColumn.value = options[0]?.value ?? ''
  }
})

function format(row: MatrixRow, value: MatrixValue | undefined) {
  if (value === null || value === undefined) {
    return '-'
  }
  if (row.kind === 'sections') {
    return sectionsText(value as string[])
  }
  if (Array.isArray(value)) {
    const addresses = value as MatrixAddress[]
    return addresses.length ? addresses.map(address => `${address.name} - ${address.line}`).join('; ') : 'пусто'
  }
  if (typeof value === 'object') {
    return `${value.min}-${value.max}${row.suffix ?? ''}`
  }
  return value === ''
    ? 'пусто'
    : `${typeof value === 'string' && row.display ? row.display(value) : value}${row.suffix ?? ''}`
}

function fullLines(value: MatrixValue | undefined): string[] {
  if (Array.isArray(value)) {
    const addresses = value as MatrixAddress[]
    return addresses.length ? addresses.map(address => `${address.name} - ${address.line}`) : ['пусто']
  }
  return [typeof value === 'string' ? (value === '' ? 'пусто' : value) : '']
}

function onOwnUpdate(row: MatrixRow, site: string, value: MatrixValue) {
  emit('site', row.key, site, value === null && !row.isSiteOnly ? undefined : value)
}

const editing = ref<string | null>(null)

function finishEdit(row: MatrixRow, site: string, value: MatrixValue) {
  editing.value = null
  onOwnUpdate(row, site, value)
}
</script>

<template>
  <div class="site-matrix">
    <USelect
      v-if="isNarrow"
      v-model="narrowColumn"
      :items="narrowOptions"
      aria-label="Колонка"
      :ui="{ base: 'w-50' }"
    />
    <table
      class="site-matrix-table"
      :class="{ compact: !hasCommon }"
    >
      <thead>
        <tr>
          <th class="site-matrix-table__head" />
          <th
            v-if="showsCommon"
            class="site-matrix-table__head"
          >
            Общее
          </th>
          <th
            v-for="site in shownSites"
            :key="site.slug"
            class="site-matrix-table__head"
          >
            {{ site.title }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in rows"
          :id="`field-${row.key}`"
          :key="row.key"
        >
          <th class="site-matrix-table__label">
            {{ row.label }}
            <UTooltip
              v-if="row.hint"
              :text="row.hint"
              :delay-duration="0"
              :ui="tooltipUi"
            >
              <UIcon
                name="i-lucide-circle-help"
                class="site-matrix-table__hint"
                tabindex="0"
                :aria-label="`Что это, ${row.label}`"
              />
            </UTooltip>
          </th>
          <td
            v-if="showsCommon"
            class="site-matrix-table__cell"
          >
            <span
              v-if="row.isSiteOnly"
              class="site-matrix-table__none"
            >
              -
            </span>
            <template v-else>
              <div class="site-matrix-own">
                <MatrixValueInput
                  :kind="row.kind"
                  :model-value="row.common"
                  :label="`${row.label}, общее`"
                  :normalize="row.normalize"
                  :wide="row.wide"
                  :error="row.marks?.common?.level === 'error'"
                  @update:model-value="value => emit('common', row.key, value)"
                />
                <UTooltip
                  v-if="row.marks?.common"
                  :text="row.marks.common.text"
                  :delay-duration="0"
                  :ui="tooltipUi"
                >
                  <span
                    class="site-matrix-table__mark"
                    :class="row.marks.common.level"
                  >
                    <UIcon name="i-lucide-triangle-alert" />
                  </span>
                </UTooltip>
              </div>
              <p
                v-if="isNarrow && row.marks?.common"
                class="site-matrix-table__mark-text"
                :class="row.marks.common.level"
              >
                {{ row.marks.common.text }}
              </p>
            </template>
          </td>
          <td
            v-for="site in shownSites"
            :key="site.slug"
            :data-cell="`${row.key}:${site.slug}`"
            class="site-matrix-table__cell"
          >
            <div
              v-if="row.isCommonOnly || (row.isSiteOnly && row.sites[site.slug] === undefined)"
              class="site-matrix-own"
            />
            <template v-else-if="row.sites[site.slug] !== undefined">
              <div class="site-matrix-own">
                <MatrixValueInput
                  :kind="row.kind"
                  :model-value="row.sites[site.slug] ?? null"
                  :label="`${row.label}, ${site.title}`"
                  :normalize="row.normalize"
                  :wide="row.wide"
                  :tone="row.isSiteOnly ? 'common' : 'own'"
                  :error="row.marks?.[site.slug]?.level === 'error'"
                  @update:model-value="value => onOwnUpdate(row, site.slug, value)"
                />
                <UTooltip
                  v-if="row.marks?.[site.slug]"
                  :text="row.marks[site.slug]!.text"
                  :delay-duration="0"
                  :ui="tooltipUi"
                >
                  <span
                    class="site-matrix-table__mark"
                    :class="row.marks[site.slug]!.level"
                  >
                    <UIcon name="i-lucide-triangle-alert" />
                  </span>
                </UTooltip>
                <UPopover v-if="!row.isSiteOnly">
                  <UButton
                    icon="i-lucide-undo-2"
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    :aria-label="`Вернуть к общему, ${row.label}, ${site.title}`"
                  />
                  <template #content="{ close }">
                    <div class="site-matrix-reset">
                      <p>Сейчас {{ format(row, row.sites[site.slug]) }}</p>
                      <p>Станет {{ format(row, row.common) }}, общее</p>
                      <UButton
                        label="Вернуть к общему"
                        size="sm"
                        @click="
                          () => {
                            emit('site', row.key, site.slug, undefined)
                            close()
                          }
                        "
                      />
                    </div>
                  </template>
                </UPopover>
              </div>
              <p
                v-if="isNarrow && row.marks?.[site.slug]"
                class="site-matrix-table__mark-text"
                :class="row.marks[site.slug]!.level"
              >
                {{ row.marks[site.slug]!.text }}
              </p>
            </template>
            <MatrixValueInput
              v-else-if="editing === `${row.key}:${site.slug}`"
              :kind="row.kind"
              :model-value="row.common"
              :label="`${row.label}, ${site.title}`"
              :normalize="row.normalize"
              :wide="row.wide"
              tone="own"
              autofocus
              @update:model-value="value => finishEdit(row, site.slug, value)"
              @done="editing = null"
            />
            <button
              v-else
              type="button"
              class="site-matrix-table__inherited"
              :aria-label="`${format(row, row.common)}, ${row.label}, ${site.title}, задать своё для сайта`"
              @click="editing = `${row.key}:${site.slug}`"
            >
              <UTooltip
                v-if="row.kind === 'text' || row.kind === 'addresses'"
                :text="fullLines(row.common).join('\n')"
                :delay-duration="0"
                :ui="{ content: 'h-auto py-1.5', text: 'whitespace-pre-line' }"
              >
                <span class="site-matrix-table__inherited-value">{{ format(row, row.common) }}</span>
              </UTooltip>
              <span
                v-else
                class="site-matrix-table__inherited-value"
              >
                {{ format(row, row.common) }}
              </span>
              <UTooltip
                text="Задать своё для сайта"
                :delay-duration="0"
              >
                <UIcon
                  name="i-lucide-pencil"
                  class="site-matrix-table__inherited-icon"
                />
              </UTooltip>
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.site-matrix {
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-x: auto;
}

.site-matrix-table {
  border-collapse: collapse;
}

.site-matrix-table.compact {
  align-self: flex-start;
}

.site-matrix-table__head {
  padding: 6px 10px;
  color: var(--ui-text-muted);
  font-size: 13px;
  font-weight: 500;
  text-align: left;
}

.site-matrix-table__label {
  padding: 6px 10px;
  font-size: 14px;
  font-weight: 500;
  text-align: left;
  white-space: nowrap;
}

.site-matrix-table__hint {
  width: 14px;
  height: 14px;
  margin-left: 4px;
  vertical-align: -2px;
  color: var(--ui-text-dimmed);
  cursor: help;
}

.site-matrix-table__label,
.site-matrix-table__head:first-child {
  position: sticky;
  left: 0;
  z-index: 1;
  background: var(--ui-bg);
  box-shadow: inset -1px 0 0 var(--ui-border);
}

.site-matrix-table__cell {
  min-width: 120px;
  padding: var(--admin-row-pad) 10px;
  border-top: 1px solid var(--ui-border);
}

.site-matrix-table__none {
  color: var(--ui-text-dimmed);
}

.site-matrix-table__inherited {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  margin: -4px -6px;
  border-radius: var(--ui-radius);
  color: var(--ui-text-muted);
  font-size: 14px;
  text-align: left;
  cursor: pointer;
}

.site-matrix-table__inherited-value {
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.site-matrix-table__inherited-icon {
  opacity: 0;
  color: var(--ui-text-dimmed);
}

.site-matrix-table__inherited:hover {
  background: var(--ui-bg-muted);
}

.site-matrix-table__inherited:hover .site-matrix-table__inherited-icon,
.site-matrix-table__inherited:focus-visible .site-matrix-table__inherited-icon {
  opacity: 1;
}

.site-matrix-table__mark {
  display: inline-flex;
  color: var(--ui-color-warning-600);
}

.site-matrix-table__mark.error {
  color: var(--ui-error);
}

.site-matrix-table__mark-text {
  max-width: 220px;
  margin-top: 4px;
  font-size: 13px;
  color: var(--ui-color-warning-600);
}

.site-matrix-table__mark-text.error {
  color: var(--ui-error);
}

.site-matrix-own {
  display: flex;
  align-items: center;
  gap: 4px;
}

.site-matrix-reset {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  font-size: 13px;
}

@media (max-width: 767px) {
  .site-matrix-table,
  .site-matrix-table tbody,
  .site-matrix-table tr,
  .site-matrix-table th.site-matrix-table__label,
  .site-matrix-table td {
    display: block;
  }

  .site-matrix-table thead {
    display: none;
  }

  .site-matrix-table tr {
    padding: 10px 0;
    border-top: 1px solid var(--ui-border);
  }

  .site-matrix-table th.site-matrix-table__label {
    position: static;
    padding: 0 0 6px;
    white-space: normal;
    box-shadow: none;
  }

  .site-matrix-table__cell {
    min-width: 0;
    padding: 0;
    border-top: none;
  }

  .site-matrix-own {
    flex-wrap: wrap;
  }

  .site-matrix :deep(.matrix-text-input) {
    max-width: 100%;
  }
}
</style>
