<script setup lang="ts">
const props = defineProps<{ groups: string[] }>()
const model = defineModel<string[]>({ required: true })

const session = useSessionStore()
const added = ref<string[]>([])
const isAdding = ref(false)
const newGroup = ref('')

const collator = new Intl.Collator('uk')
const known = computed(() => [...new Set([...props.groups, ...added.value])])
const sortedGroups = computed(() => [...known.value].sort(collator.compare))

function toggle(group: string) {
  const picked = new Set(model.value)
  if (picked.has(group)) {
    picked.delete(group)
  } else {
    picked.add(group)
  }
  model.value = known.value.filter(item => picked.has(item))
}

function addGroup() {
  const value = newGroup.value.trim()
  if (!value) {
    return
  }
  const existing = known.value.find(group => group.toLowerCase() === value.toLowerCase())
  if (!existing) {
    added.value = [...added.value, value]
  }
  const group = existing ?? value
  if (!model.value.includes(group)) {
    toggle(group)
  }
  closeAdding()
}

function closeAdding() {
  newGroup.value = ''
  isAdding.value = false
}
</script>

<template>
  <div class="aroma-groups-input">
    <div
      class="aroma-groups-input__chips"
      role="group"
      aria-label="Группы аромата"
    >
      <button
        v-for="group in sortedGroups"
        :key="group"
        type="button"
        class="aroma-groups-input__chip"
        :class="{ active: model.includes(group) }"
        :aria-pressed="model.includes(group)"
        @click="toggle(group)"
      >
        {{ group }}
      </button>
    </div>
    <template v-if="session.account?.isOwner">
      <UButton
        v-if="!isAdding"
        label="Новая группа"
        color="neutral"
        variant="ghost"
        size="xs"
        icon="i-lucide-plus"
        aria-label="Новая группа аромата"
        class="aroma-groups-input__add"
        @click="isAdding = true"
      />
      <div
        v-else
        class="aroma-groups-input-form"
      >
        <UInput
          v-model="newGroup"
          placeholder="Название группы"
          aria-label="Название новой группы"
          size="sm"
          autofocus
          @keyup.enter="addGroup"
          @keyup.esc="closeAdding"
        />
        <UButton
          label="Добавить"
          size="sm"
          aria-label="Добавить новую группу аромата"
          @click="addGroup"
        />
        <UButton
          label="Отмена"
          color="neutral"
          variant="ghost"
          size="sm"
          aria-label="Не добавлять группу"
          @click="closeAdding"
        />
      </div>
    </template>
    <p
      v-else
      class="aroma-groups-input__note"
    >
      Новую группу может добавить только владелец
    </p>
  </div>
</template>

<style scoped>
.aroma-groups-input {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.aroma-groups-input__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.aroma-groups-input__chip {
  padding: 5px 12px;
  border: 1px solid var(--ui-border-accented);
  border-radius: calc(var(--ui-radius) * 3);
  background: transparent;
  color: var(--ui-text);
  font-size: 13px;
  cursor: pointer;
}

.aroma-groups-input__chip.active {
  border-color: var(--ui-primary);
  background: var(--ui-primary);
  color: var(--ui-text-inverted);
}

.aroma-groups-input__note {
  font-size: 13px;
  color: var(--ui-text-muted);
}

.aroma-groups-input-form {
  display: flex;
  align-items: center;
  gap: 6px;
}

@media (max-width: 767px) {
  .aroma-groups-input-form {
    flex-wrap: wrap;
  }

  .aroma-groups-input-form :deep(> div:first-child) {
    flex: 1 1 100%;
  }
}
</style>
