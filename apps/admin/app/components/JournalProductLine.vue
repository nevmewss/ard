<script setup lang="ts">
import type { JournalChange, JournalProduct } from '@limans/contracts/admin-journal'

const props = defineProps<{ product: JournalProduct; scope?: string; match?: boolean }>()

const { siteTitle } = useSites()

const INHERITED = /^как в общем \((.*)\)$/

function photoSide(value: string | undefined, own: boolean, empty: string) {
  const inherited = INHERITED.exec(value ?? '')
  const path = inherited ? inherited[1] : value
  const src = path && path !== '-' ? `/images/360/${path}` : null
  if (inherited) {
    return { prefix: 'как в общем', src, empty: '(фото нет)' }
  }
  return { prefix: src && own ? 'своё' : '', src, empty }
}

function photoScope(change: JournalChange) {
  const scope = change.scope ?? props.scope
  return scope && scope !== 'common' ? scope : null
}

function photoSides(change: JournalChange) {
  const own = photoScope(change) !== null
  return [photoSide(change.before, own, 'не было'), photoSide(change.after, own, 'нет фото')]
}
</script>

<template>
  <li
    class="journal-product-line"
    :class="{ match }"
  >
    <span class="journal-product-line__sku">{{ product.sku }}</span>
    <span class="journal-product-line__title">{{ product.title }}</span>
    <span
      v-if="product.changes.length"
      class="journal-product-line-changes"
    >
      <span
        v-for="change in product.changes"
        :key="`${change.scope}:${change.field}`"
        class="journal-product-line-changes-item"
      >
        <template v-if="change.field === 'фото'">
          <span class="journal-product-line-changes-item__scope">
            {{ photoScope(change) ? `${siteTitle(photoScope(change)!)}, фото:` : 'Общее фото:' }}
          </span>
          <template
            v-for="(side, index) in photoSides(change)"
            :key="index"
          >
            <UIcon
              v-if="index"
              name="i-lucide-arrow-right"
              class="journal-product-line-changes-item__arrow"
            />
            <span class="journal-product-line-photos-side">
              <span v-if="side.prefix">{{ side.prefix }}</span>
              <img
                v-if="side.src"
                :src="side.src"
                loading="lazy"
                alt=""
                class="journal-product-line-photos-side__image"
              />
              <span v-else>{{ side.empty }}</span>
            </span>
          </template>
        </template>
        <template v-else>
          <span
            v-if="change.scope"
            class="journal-product-line-changes-item__scope"
          >
            {{ siteTitle(change.scope) }}
          </span>
          {{ change.field }}
          <template v-if="change.after !== undefined">
            {{ change.before }} →
            <b>{{ change.after }}</b>
          </template>
        </template>
      </span>
    </span>
  </li>
</template>

<style scoped>
.journal-product-line {
  display: grid;
  grid-template-columns: 64px 296px minmax(0, 1fr);
  justify-content: start;
  align-items: center;
  column-gap: 16px;
  padding: 4px 10px;
  font-size: 13px;
}

@media (max-width: 767px) {
  .journal-product-line {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
  }
}

.journal-product-line.match {
  background: var(--admin-changed-bg);
}

.journal-product-line__sku {
  flex-shrink: 0;
  min-width: 32px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.journal-product-line__title {
  flex: 1 1 240px;
  color: var(--ui-text-muted);
  overflow-wrap: anywhere;
  white-space: pre-line;
}

.journal-product-line-changes {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-variant-numeric: tabular-nums;
}

.journal-product-line-changes-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 6px;
}

.journal-product-line-changes-item__arrow {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  color: var(--ui-text-muted);
}

.journal-product-line-photos-side {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.journal-product-line-photos-side__image {
  width: 32px;
  height: 32px;
  object-fit: contain;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius);
  background: var(--ui-bg-muted);
}

.journal-product-line-changes-item__scope {
  color: var(--ui-text-muted);
}
</style>
