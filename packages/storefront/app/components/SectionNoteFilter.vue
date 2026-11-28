<script setup lang="ts">
import type { Gender } from '@limans/contracts/catalog'

defineProps<{ notes: string[]; withGender?: boolean }>()
const selected = defineModel<string>({ required: true })
const genders = defineModel<Gender[]>('genders', { default: () => [] })
const isOpen = ref(false)
const isGenderOpen = ref(false)
const genderOptions: { value: Gender; title: string }[] = [
  { value: 'women', title: 'Жіночі' },
  { value: 'men', title: 'Чоловічі' },
  { value: 'unisex', title: 'Унісекс' },
]

function choose(note: string) {
  selected.value = note
  isOpen.value = false
}

function toggleGender(gender: Gender, checked: boolean) {
  genders.value = checked ? [...genders.value, gender] : genders.value.filter(item => item !== gender)
}
</script>

<template>
  <div class="section-note-filter">
    <div class="section-note-filter__row">
      <button
        type="button"
        :class="['section-note-filter__toggle', { active: selected }]"
        :aria-expanded="isOpen"
        :aria-label="selected ? `Фільтр товару. Обрано: ${selected}` : 'Фільтр товару'"
        @click="isOpen = !isOpen"
      >
        <span>ФІЛЬТР ТОВАРУ</span>
        <span
          class="section-note-filter__arrow"
          aria-hidden="true"
        >
          ▾
        </span>
      </button>
      <button
        v-if="withGender"
        type="button"
        :class="['section-note-filter__toggle', { active: genders.length }]"
        :aria-expanded="isGenderOpen"
        aria-label="Фільтр по статі"
        @click="isGenderOpen = !isGenderOpen"
      >
        <span>ФІЛЬТР ПО СТАТІ</span>
        <span
          class="section-note-filter__arrow"
          aria-hidden="true"
        >
          ▾
        </span>
      </button>
    </div>
    <div
      v-if="isOpen"
      class="section-note-filter-panel"
      role="group"
      aria-label="Фільтр за нотами аромату"
    >
      <button
        type="button"
        class="section-note-filter-panel__item"
        :aria-pressed="!selected"
        @click="choose('')"
      >
        Усі ноти
      </button>
      <button
        v-for="note in notes"
        :key="note"
        type="button"
        class="section-note-filter-panel__item"
        :aria-pressed="note === selected"
        @click="choose(note)"
      >
        {{ note }}
      </button>
      <p
        v-if="!notes.length"
        class="section-note-filter-panel__empty"
      >
        Ноти ще не додані
      </p>
    </div>
    <div
      v-if="withGender && isGenderOpen"
      class="section-note-filter-panel"
      role="group"
      aria-label="Фільтр за статтю"
    >
      <label
        v-for="option in genderOptions"
        :key="option.value"
        class="section-note-filter-panel__item check"
      >
        <input
          type="checkbox"
          :checked="genders.includes(option.value)"
          @change="toggleGender(option.value, ($event.target as HTMLInputElement).checked)"
        />
        {{ option.title }}
      </label>
    </div>
  </div>
</template>

<style scoped>
.section-note-filter {
  width: min(100%, 420px);
  margin: 0 0 10px;
}

.section-note-filter__row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.section-note-filter__toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  max-width: 100%;
  min-height: 34px;
  padding: 8px 12px;
  background: var(--color-filter);
  border: 1px solid var(--color-filter);
  outline: 1px solid var(--color-filter-line);
  outline-offset: -4px;
  color: var(--color-filter-text);
  font-family: inherit;
  font-size: 12px;
  font-weight: 800;
  line-height: 1;
  text-transform: uppercase;
  cursor: pointer;
}

.section-note-filter__toggle:hover,
.section-note-filter__toggle.active {
  background: var(--color-accent);
  border-color: var(--color-accent);
}

.section-note-filter__toggle:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.section-note-filter__arrow {
  transition: transform 0.18s ease;
}

.section-note-filter__toggle[aria-expanded='true'] .section-note-filter__arrow {
  transform: rotate(180deg);
}

.section-note-filter-panel {
  display: grid;
  gap: 2px;
  max-height: 292px;
  margin-top: 6px;
  padding: 6px;
  overflow: auto;
  overscroll-behavior: contain;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  box-shadow: var(--shadow-raised);
}

.section-note-filter-panel__item {
  width: 100%;
  min-height: 34px;
  padding: 7px 9px;
  background: var(--color-bg);
  border: 0;
  border-bottom: 1px solid var(--color-line);
  color: var(--color-text);
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.25;
  text-align: left;
  cursor: pointer;
}

.section-note-filter-panel__item.check {
  display: flex;
  align-items: center;
  gap: 8px;
}

.section-note-filter-panel__item.check input {
  margin: 0;
  accent-color: var(--color-accent);
}

.section-note-filter-panel__item:last-of-type {
  border-bottom: 0;
}

.section-note-filter-panel__item:hover,
.section-note-filter-panel__item:focus-visible,
.section-note-filter-panel__item[aria-pressed='true'] {
  background: color-mix(in srgb, var(--color-bg-soft) 40%, var(--color-bg));
  outline: none;
  color: var(--color-accent);
}

.section-note-filter-panel__empty {
  margin: 0;
  padding: 10px 9px;
  color: var(--color-text-muted);
  font-size: 13px;
}
</style>
