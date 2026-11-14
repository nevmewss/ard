<script setup lang="ts">
export type DiffRow = {
  sku: string
  title: string
  scope?: string
  before: string
  after: string
  error?: string
}

const props = defineProps<{
  open: boolean
  rows: DiffRow[]
  isSaving?: boolean
}>()
const emit = defineEmits<{
  'update:open': [value: boolean]
  apply: []
}>()

const isNarrow = useIsNarrow()

const productCount = computed(() => new Set(props.rows.map(row => row.sku)).size)
const hasErrors = computed(() => props.rows.some(row => row.error))

function apply() {
  if (hasErrors.value || props.isSaving) {
    return
  }
  emit('apply')
}
</script>

<template>
  <UModal
    :open="props.open"
    title="Сохранение изменений"
    :fullscreen="isNarrow"
    @update:open="value => emit('update:open', value)"
  >
    <template #body>
      <div class="diff-modal">
        <p class="diff-modal__count">Изменится {{ plural(productCount, 'товар', 'товара', 'товаров') }}</p>
        <p
          v-if="hasErrors"
          class="diff-modal__alert"
        >
          Исправьте цены в строках с красной меткой
        </p>
        <ul class="diff-modal__list">
          <li
            v-for="(row, index) in props.rows"
            :key="`${row.sku}:${index}`"
            class="diff-modal__row"
            :class="{ error: row.error }"
          >
            <span class="diff-modal__sku">{{ row.sku }}</span>
            <span class="diff-modal__name">{{ row.title }}</span>
            <span
              v-if="row.scope"
              class="diff-modal__scope"
            >
              {{ row.scope }}
            </span>
            <span class="diff-modal__change">{{ row.before }} -> {{ row.after }}</span>
            <span
              v-if="row.error"
              class="diff-modal__error"
            >
              <UIcon
                name="i-lucide-triangle-alert"
                class="diff-modal__error-icon"
              />
              {{ row.error }}
            </span>
          </li>
        </ul>
      </div>
    </template>
    <template #footer>
      <UButton
        label="Применить"
        :disabled="hasErrors"
        :loading="isSaving"
        @click="apply"
      />
      <UButton
        label="Отмена"
        color="neutral"
        variant="soft"
        @click="emit('update:open', false)"
      />
    </template>
  </UModal>
</template>

<style scoped>
.diff-modal {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 60vh;
}

.diff-modal__count {
  font-size: 14px;
  color: var(--ui-text-muted);
}

.diff-modal__list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow-y: auto;
}

.diff-modal__alert {
  font-size: 14px;
  color: var(--ui-error);
}

.diff-modal__row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
  padding: 6px 0;
  border-top: 1px solid var(--ui-border);
  font-size: 13px;
}

.diff-modal__row:first-child {
  border-top: none;
}

.diff-modal__sku {
  color: var(--ui-text-dimmed);
  white-space: nowrap;
}

.diff-modal__name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.diff-modal__scope {
  padding: 1px 6px;
  border-radius: var(--ui-radius);
  background: var(--ui-bg-accented);
  color: var(--ui-text-highlighted);
  font-size: 12px;
  white-space: nowrap;
}

.diff-modal__change {
  white-space: nowrap;
  font-weight: 500;
}

.diff-modal__error {
  display: flex;
  flex-basis: 100%;
  align-items: center;
  gap: 6px;
  color: var(--ui-error);
}

.diff-modal__error-icon {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
}

@media (max-width: 767px) {
  .diff-modal {
    max-height: none;
  }

  .diff-modal__list {
    overflow-y: visible;
  }

  .diff-modal__name {
    flex-basis: 100%;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .diff-modal__change {
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
</style>
