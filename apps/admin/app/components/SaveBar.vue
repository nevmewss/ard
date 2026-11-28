<script setup lang="ts">
withDefaults(defineProps<{ message: string; saveLabel?: string; canSave?: boolean }>(), {
  saveLabel: 'Сохранить',
  canSave: true,
})
const emit = defineEmits<{ save: []; discard: [] }>()
</script>

<template>
  <div
    class="save-bar"
    role="region"
    aria-label="Несохранённые изменения"
  >
    <span class="save-bar__message">
      <UIcon
        name="i-lucide-circle-dot"
        class="save-bar__icon"
      />
      {{ message }}
    </span>
    <div class="save-bar__actions">
      <button
        type="button"
        class="save-bar__discard"
        @click="emit('discard')"
      >
        Отменить
      </button>
      <button
        type="button"
        class="save-bar__save"
        :disabled="!canSave"
        @click="emit('save')"
      >
        {{ saveLabel }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.save-bar {
  position: sticky;
  bottom: 16px;
  z-index: 20;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  width: max-content;
  min-width: min(640px, 100%);
  max-width: min(880px, 100%);
  margin: 0 auto;
  padding: 10px 10px 10px 18px;
  border-radius: calc(var(--ui-radius) * 3);
  background: var(--ui-bg-inverted);
  color: var(--ui-text-inverted);
  box-shadow: 0 8px 24px oklch(0 0 0 / 0.18);
}

.save-bar__message {
  display: flex;
  flex: 1 1 240px;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 500;
}

.save-bar__icon {
  color: var(--admin-star);
}

.save-bar__actions {
  display: flex;
  gap: 8px;
  margin-left: auto;
}

.save-bar__discard,
.save-bar__save {
  padding: 8px 16px;
  border-radius: calc(var(--ui-radius) * 2);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.save-bar__discard {
  background: transparent;
  color: inherit;
  box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--ui-text-inverted) 35%, transparent);
}

.save-bar__discard:hover {
  background: color-mix(in oklch, var(--ui-text-inverted) 10%, transparent);
}

.save-bar__save {
  background: var(--ui-bg);
  color: var(--ui-text-highlighted);
}

.save-bar__save:hover {
  background: var(--ui-bg-elevated);
}

.save-bar__save:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.save-bar__discard:focus-visible,
.save-bar__save:focus-visible {
  outline: 2px solid var(--admin-star);
  outline-offset: 2px;
}
</style>
