<script setup lang="ts">
import type { JournalEntry, JournalProduct } from '@limans/contracts/admin-journal'

const props = defineProps<{ entry: JournalEntry; open: boolean; sku?: string }>()
const emit = defineEmits<{ toggle: [] }>()

const { siteTitle } = useSites()
const isNarrow = useIsNarrow()

const expandable = computed(() => hasDetails(props.entry))

const scopeLabel = computed(() => {
  if (props.entry.scope === 'common') {
    return 'Общее'
  }
  return props.entry.site ? siteTitle(props.entry.site) : ''
})

const changeScope = computed(() => {
  if (props.entry.scope === 'common') {
    return 'common'
  }
  return props.entry.site ?? undefined
})

function isMatch(product: JournalProduct): boolean {
  return Boolean(props.sku) && mentionsSku(product, props.sku!)
}

const shownProducts = computed(() =>
  props.sku
    ? [...props.entry.products.filter(isMatch), ...props.entry.products.filter(product => !isMatch(product))]
    : props.entry.products
)

const time = computed(() => {
  const date = new Date(props.entry.at)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
})
</script>

<template>
  <li
    v-if="isNarrow"
    class="journal-entry-item"
  >
    <component
      :is="expandable ? 'button' : 'div'"
      :type="expandable ? 'button' : undefined"
      :aria-expanded="expandable ? open : undefined"
      class="journal-entry-item-row"
      :class="{ expandable }"
      @click="expandable && emit('toggle')"
    >
      <span class="journal-entry-item-row__time">{{ time }}</span>
      <span class="journal-entry-item-row__name">{{ entry.name }}</span>
      <span class="journal-entry-item-row__action">{{ entry.action }}</span>
      <span
        v-if="scopeLabel"
        class="journal-entry-item-row__site"
      >
        {{ scopeLabel }}
      </span>
      <UIcon
        v-if="expandable"
        name="i-lucide-chevron-down"
        class="journal-entry-item-row__chevron"
        :class="{ open }"
      />
      <span
        v-else
        class="journal-entry-item-row__chevron"
      />
    </component>
    <ul
      v-if="expandable && open"
      class="journal-entry-item-products"
    >
      <JournalChangeLine
        v-for="(change, index) in entry.changes"
        :key="index"
        :change="change"
      />
      <JournalProductLine
        v-for="product in shownProducts"
        :key="product.sku"
        :product="product"
        :scope="changeScope"
        :match="isMatch(product)"
      />
    </ul>
  </li>
  <template v-else>
    <tr
      class="journal-entry-item-tr"
      :class="{ expandable, open: expandable && open }"
      @click="expandable && emit('toggle')"
    >
      <td class="muted nowrap">{{ time }}</td>
      <td class="strong nowrap">{{ entry.name }}</td>
      <td class="muted nowrap">{{ scopeLabel }}</td>
      <td>{{ entry.action }}</td>
      <td class="chevron-col">
        <button
          v-if="expandable"
          type="button"
          class="journal-entry-item-tr__toggle"
          :aria-expanded="open"
          :aria-label="`Что изменилось, ${entry.action}`"
          @click.stop="emit('toggle')"
        >
          <UIcon
            name="i-lucide-chevron-down"
            class="journal-entry-item-row__chevron"
            :class="{ open }"
          />
        </button>
      </td>
    </tr>
    <tr
      v-if="expandable && open"
      class="journal-entry-item-tr-details"
    >
      <td colspan="5">
        <ul class="journal-entry-item-products wide">
          <JournalChangeLine
            v-for="(change, index) in entry.changes"
            :key="index"
            :change="change"
          />
          <JournalProductLine
            v-for="product in shownProducts"
            :key="product.sku"
            :product="product"
            :scope="changeScope"
            :match="isMatch(product)"
          />
        </ul>
      </td>
    </tr>
  </template>
</template>

<style scoped>
.journal-entry-item {
  border-top: 1px solid var(--ui-border);
}

.journal-entry-item:first-child {
  border-top: none;
}

.journal-entry-item-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  width: 100%;
  padding: var(--admin-row-pad) 4px;
  font-size: 14px;
  text-align: left;
}

.journal-entry-item-row.expandable {
  cursor: pointer;
  border-radius: calc(var(--ui-radius) * 1.5);
}

.journal-entry-item-row.expandable:hover {
  background: var(--ui-bg-elevated);
}

.journal-entry-item-row.expandable:focus-visible {
  outline: 2px solid var(--admin-accent);
  outline-offset: -2px;
}

.journal-entry-item-row__time {
  flex-shrink: 0;
  width: 44px;
  color: var(--ui-text-muted);
}

.journal-entry-item-row__name {
  flex-shrink: 0;
  font-weight: 600;
}

.journal-entry-item-row__action {
  flex: 1;
}

.journal-entry-item-row__site {
  flex-shrink: 0;
  color: var(--ui-text-muted);
  font-size: 13px;
}

.journal-entry-item-row__chevron {
  flex-shrink: 0;
  align-self: center;
  width: 16px;
  height: 16px;
  color: var(--ui-text-muted);
  transition: transform 0.15s;
}

.journal-entry-item-row__chevron.open {
  transform: rotate(180deg);
}

.journal-entry-item-tr.expandable {
  cursor: pointer;
}

.journal-entry-item-tr.expandable:hover > td,
.journal-entry-item-tr.open > td {
  background: var(--ui-bg-elevated);
}

.journal-entry-item-tr__toggle {
  display: flex;
  padding: 4px;
  border-radius: var(--ui-radius);
  cursor: pointer;
}

.journal-entry-item-tr__toggle:focus-visible {
  outline: 2px solid var(--admin-accent);
}

.journal-entry-item-tr-details > td {
  padding: 0 0 10px 12px;
}

.journal-entry-item-products {
  display: flex;
  flex-direction: column;
  max-height: 320px;
  margin: 0 0 var(--admin-row-pad) 58px;
  overflow-y: auto;
  border-left: 2px solid var(--ui-border);
}

.journal-entry-item-products.wide {
  margin-left: 0;
}
</style>
