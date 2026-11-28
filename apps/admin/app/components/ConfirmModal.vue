<script setup lang="ts">
export type ConfirmChange = { title: string; before: string; after: string }

export type ConfirmOptions = {
  title: string
  description?: string
  changes?: ConfirmChange[]
  confirmLabel: string
  cancelLabel?: string
  danger?: boolean
}

const props = defineProps<ConfirmOptions>()
const emit = defineEmits<{
  close: [value: boolean]
}>()
</script>

<template>
  <UModal
    :title="props.title"
    :description="props.description"
  >
    <template
      v-if="props.changes"
      #body
    >
      <dl
        v-for="change in props.changes"
        :key="change.title"
        class="confirm-modal-change"
      >
        <dt class="confirm-modal-change__title">{{ change.title }}</dt>
        <dd class="confirm-modal-change__row before">
          <span class="confirm-modal-change__tag">было</span>
          <span class="confirm-modal-change__value">{{ change.before }}</span>
        </dd>
        <dd class="confirm-modal-change__row after">
          <span class="confirm-modal-change__tag">станет</span>
          <span class="confirm-modal-change__value">{{ change.after }}</span>
        </dd>
      </dl>
    </template>
    <template #footer>
      <UButton
        :label="props.confirmLabel"
        :color="props.danger ? 'error' : 'primary'"
        @click="emit('close', true)"
      />
      <UButton
        :label="props.cancelLabel ?? 'Отмена'"
        color="neutral"
        variant="soft"
        @click="emit('close', false)"
      />
    </template>
  </UModal>
</template>

<style scoped>
.confirm-modal-change + .confirm-modal-change {
  margin-top: 16px;
}

.confirm-modal-change__title {
  margin-bottom: 4px;
  color: var(--ui-text-highlighted);
  font-weight: 600;
}

.confirm-modal-change__row {
  display: flex;
  gap: 12px;
}

.confirm-modal-change__row.before {
  color: var(--ui-text-muted);
}

.confirm-modal-change__row.after {
  color: var(--ui-text-highlighted);
  font-weight: 700;
}

.confirm-modal-change__tag {
  width: 64px;
  flex-shrink: 0;
}

.confirm-modal-change__value {
  font-family: ui-monospace, monospace;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
</style>
