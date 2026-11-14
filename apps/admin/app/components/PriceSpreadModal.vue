<script setup lang="ts">
import { spreadPrices } from '@limans/domain/price-spread'
import { settingProblem } from '@limans/domain/site-settings'

export type SpreadTarget = { slug: string; title: string; before: number }

const props = defineProps<{ open: boolean; targets: SpreadTarget[] }>()
const emit = defineEmits<{ close: []; apply: [prices: Record<string, number>] }>()

const isNarrow = useIsNarrow()

const from = ref<number | string>('')
const to = ref<number | string>('')
const values = ref<number[]>([])
const touched = ref(false)

const isValid = computed(
  () => settingProblem('cart.setPrice', from.value) === null && settingProblem('cart.setPrice', to.value) === null
)

function roll() {
  values.value = isValid.value
    ? spreadPrices(Number(from.value), Number(to.value), props.targets.length, Math.random)
    : []
}

watch(
  () => props.open,
  isOpen => {
    if (isOpen) {
      const befores = props.targets.map(target => target.before)
      touched.value = false
      from.value = befores.length ? Math.min(...befores) : ''
      to.value = befores.length ? Math.max(...befores) : ''
    }
  }
)
watch([() => props.open, from, to, () => props.targets.length], () => {
  if (props.open) {
    roll()
  }
})

const preview = computed(() =>
  props.targets.flatMap((target, index) => {
    const after = values.value[index]
    return after === undefined ? [] : [{ ...target, after }]
  })
)

function apply() {
  emit('apply', Object.fromEntries(preview.value.map(item => [item.slug, item.after])))
}
</script>

<template>
  <UModal
    :open="open"
    title="Раскидать цену набора по сайтам"
    :fullscreen="isNarrow"
    @update:open="value => !value && emit('close')"
  >
    <template #body>
      <div class="spread-modal">
        <div class="spread-modal__range">
          <UInput
            v-model.number="from"
            type="number"
            aria-label="Цена набора, от"
            size="sm"
            class="spread-modal__number"
            @input="touched = true"
          />
          <span>-</span>
          <UInput
            v-model.number="to"
            type="number"
            aria-label="Цена набора, до"
            size="sm"
            class="spread-modal__number"
            @input="touched = true"
          />
          <span>грн</span>
          <UTooltip
            text="Раскидать заново"
            :delay-duration="0"
          >
            <UButton
              icon="i-lucide-dices"
              color="neutral"
              variant="ghost"
              size="sm"
              aria-label="Раскидать заново"
              :disabled="!isValid"
              @click="roll"
            />
          </UTooltip>
        </div>
        <p
          v-if="!isValid && touched"
          class="spread-modal__hint"
        >
          Укажите "от" и "до" целыми гривнами от 1 до 100000
        </p>
        <ul class="spread-modal__list">
          <li
            v-for="item in preview"
            :key="item.slug"
            class="spread-modal__row"
          >
            <span class="spread-modal__site">{{ item.title }}</span>
            <span>было {{ item.before }} грн</span>
            <UIcon name="i-lucide-arrow-right" />
            <span>станет {{ item.after }} грн</span>
          </li>
        </ul>
      </div>
    </template>
    <template #footer>
      <UButton
        label="Раскидать"
        :disabled="!preview.length"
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
.spread-modal {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.spread-modal__range {
  display: flex;
  align-items: center;
  gap: 8px;
}

.spread-modal__number {
  width: 84px;
}

.spread-modal__hint {
  color: var(--ui-error);
  font-size: 13px;
}

.spread-modal__list {
  display: grid;
  grid-template-columns: repeat(4, max-content);
  gap: 6px 8px;
}

.spread-modal__row {
  display: grid;
  grid-template-columns: subgrid;
  grid-column: 1 / -1;
  align-items: center;
  font-size: 13px;
}

.spread-modal__site {
  padding-right: 16px;
  font-weight: 500;
  white-space: nowrap;
}

@media (max-width: 767px) {
  .spread-modal__list {
    grid-template-columns: minmax(0, 1fr);
  }

  .spread-modal__row {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 8px;
  }

  .spread-modal__site {
    flex-basis: 100%;
    padding-right: 0;
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
</style>
