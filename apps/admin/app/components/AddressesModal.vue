<script setup lang="ts">
import { ADDRESSES_MAX, settingProblem, type Address } from '@limans/domain/site-settings'

const props = defineProps<{ open: boolean; title: string; addresses: Address[] }>()
const emit = defineEmits<{ close: []; apply: [addresses: Address[]] }>()

type Row = Address & { key: number }

const rows = ref<Row[]>([])
const touched = ref(false)
let nextKey = 0

function withKey(address: Address): Row {
  nextKey += 1
  return { ...address, key: nextKey }
}

watch(
  () => props.open,
  isOpen => {
    if (isOpen) {
      touched.value = false
      rows.value = props.addresses.map(address => withKey(address))
    }
  },
  { immediate: true }
)

const problemTexts: Record<string, string> = {
  type: 'Заполните названия и адреса',
  empty: 'Название и адрес не могут быть пустыми',
  too_long: 'Слишком длинное название или адрес',
  format: 'Лишние пробелы или недопустимые символы',
  too_many: `Не больше ${ADDRESSES_MAX} адресов`,
  duplicate: 'Названия адресов не должны повторяться',
}

const trimmed = computed(() => rows.value.map(row => ({ name: row.name.trim(), line: row.line.trim() })))
const problem = computed(() => settingProblem('contacts.addresses', trimmed.value))
const shownProblem = computed(() => (problem.value === 'empty' && !touched.value ? null : problem.value))

function apply() {
  if (!problem.value) {
    emit('apply', trimmed.value)
  }
}
</script>

<template>
  <UModal
    :open="open"
    :title="title"
    description="Порядок строк здесь - порядок адресов на сайте, сверху вниз. Меняйте его, перетаскивая строку за ручку слева, или стрелками"
    @update:open="value => !value && emit('close')"
  >
    <template #body>
      <div class="addresses-modal">
        <p
          v-if="!rows.length"
          class="addresses-modal__empty"
        >
          Адресов нет
        </p>
        <SortableList
          v-model:items="rows"
          :item-key="item => item.key"
          class="addresses-modal-list"
        >
          <template #default="{ item, index, move }">
            <UInput
              v-model="item.name"
              :aria-label="`Название, адрес ${index + 1}`"
              placeholder="Название"
              size="sm"
              class="addresses-modal-list__name"
              @blur="touched = true"
            />
            <UInput
              v-model="item.line"
              :aria-label="`Адрес ${index + 1}`"
              placeholder="Адрес"
              size="sm"
              class="addresses-modal-list__line"
              @blur="touched = true"
            />
            <UTooltip
              text="Выше"
              :delay-duration="0"
            >
              <UButton
                icon="i-lucide-arrow-up"
                color="neutral"
                variant="ghost"
                size="xs"
                :aria-label="`Выше, адрес ${index + 1}`"
                :disabled="index === 0"
                @click="move(-1)"
              />
            </UTooltip>
            <UTooltip
              text="Ниже"
              :delay-duration="0"
            >
              <UButton
                icon="i-lucide-arrow-down"
                color="neutral"
                variant="ghost"
                size="xs"
                :aria-label="`Ниже, адрес ${index + 1}`"
                :disabled="index === rows.length - 1"
                @click="move(1)"
              />
            </UTooltip>
            <UButton
              icon="i-lucide-trash-2"
              color="neutral"
              variant="ghost"
              size="xs"
              :aria-label="`Убрать, адрес ${index + 1}`"
              @click="rows.splice(index, 1)"
            />
          </template>
        </SortableList>
        <UButton
          label="Добавить адрес"
          icon="i-lucide-plus"
          color="neutral"
          variant="outline"
          size="sm"
          class="addresses-modal__add"
          @click="rows.push(withKey({ name: '', line: '' }))"
        />
        <p
          v-if="shownProblem"
          class="addresses-modal__problem"
        >
          {{ problemTexts[shownProblem] }}
        </p>
      </div>
    </template>
    <template #footer>
      <UButton
        label="Применить"
        :disabled="problem !== null"
        @click="apply"
      />
      <UButton
        label="Отмена"
        color="neutral"
        variant="soft"
        @click="emit('close')"
      />
    </template>
  </UModal>
</template>

<style scoped>
.addresses-modal {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.addresses-modal-list {
  --sortable-handle-icon: 16px;
  gap: 8px;
}

.addresses-modal-list :deep(.sortable-list__row) {
  gap: 4px;
}

.addresses-modal-list__name {
  width: 160px;
}

.addresses-modal-list__line {
  flex: 1;
}

.addresses-modal__add {
  align-self: flex-start;
}

.addresses-modal__empty {
  color: var(--ui-text-muted);
  font-size: 13px;
}

.addresses-modal__problem {
  color: var(--ui-error);
  font-size: 13px;
}

@media (max-width: 767px) {
  .addresses-modal-list :deep(.sortable-list__row) {
    display: grid;
    grid-template-columns: 32px minmax(0, 1fr) auto auto auto;
    gap: 4px;
  }

  .addresses-modal-list__name {
    width: auto;
  }

  .addresses-modal-list__line {
    grid-column: 2 / -1;
    grid-row: 2;
  }
}
</style>
