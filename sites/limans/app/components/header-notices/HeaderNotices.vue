<script setup lang="ts">
type Panel = 'replace' | 'callback' | 'payment'

const open = ref<Panel | null>(null)
const thanks = ref('')

function toggle(panel: Panel) {
  open.value = open.value === panel ? null : panel
  thanks.value = ''
}

function onSent() {
  thanks.value =
    open.value === 'payment' ? 'Дякуємо! Повідомлення про оплату прийнято.' : 'Дякуємо! Ми скоро з вами зв’яжемося.'
  open.value = null
}
</script>

<template>
  <div class="header-notices">
    <div class="header-notices-main">
      <SearchPicker
        kind="brand"
        class="header-notices__brand"
      />
      <button
        type="button"
        class="header-notices__replace"
        :aria-expanded="open === 'replace'"
        @click="toggle('replace')"
      >
        Залишити повідомлення
      </button>
      <p class="header-notices__caption">Не сподобався аромат, залиш повідомлення - замінимо аромат за свій рахунок</p>
    </div>
    <div class="header-notices-links">
      <button
        type="button"
        class="header-notices__link"
        :aria-expanded="open === 'payment'"
        @click="toggle('payment')"
      >
        Повідомити про оплату
      </button>
      <button
        type="button"
        class="header-notices__link"
        :aria-expanded="open === 'callback'"
        @click="toggle('callback')"
      >
        Зворотний дзвінок
      </button>
    </div>
    <div
      v-if="open"
      class="header-notices-panel"
    >
      <HeaderLeadForm
        v-if="open === 'replace'"
        kind="replace"
        with-message
        @sent="onSent"
      />
      <HeaderLeadForm
        v-else-if="open === 'callback'"
        kind="callback"
        @sent="onSent"
      />
      <HeaderLeadForm
        v-else
        kind="payment"
        @sent="onSent"
      />
    </div>
    <p
      v-if="thanks"
      class="header-notices__thanks"
      role="status"
    >
      {{ thanks }}
    </p>
  </div>
</template>

<style scoped>
.header-notices {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  align-items: start;
  gap: 10px 14px;
}

.header-notices-main {
  display: grid;
  gap: 8px;
  min-width: 0;
}

.header-notices-main :deep(.search-picker__toggle) {
  width: 100%;
  min-height: 43px;
  padding: 8px 10px;
  background: var(--lm-orange);
  border: 0;
  border-radius: 10px;
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  text-transform: none;
}

.header-notices__replace {
  min-height: 32px;
  padding: 6px 8px;
  background: var(--lm-blue);
  border: 0;
  border-radius: 10px;
  color: #fff;
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.2;
  cursor: pointer;
}

.header-notices__caption {
  margin: 0;
  padding: 0 22px;
  color: #6c6c6c;
  font-size: 10px;
  line-height: 1.5;
}

.header-notices-links {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  padding-top: 10px;
}

.header-notices__link {
  padding: 0 0 2px;
  background: none;
  border: 0;
  border-bottom: 1px dotted var(--lm-orange);
  color: var(--lm-orange);
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.3;
  text-align: center;
  cursor: pointer;
}

.header-notices-panel,
.header-notices__thanks {
  grid-column: 1 / -1;
}

.header-notices-panel {
  padding: 10px;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-sm);
}

.header-notices__thanks {
  margin: 0;
  color: var(--color-success);
  font-size: 14px;
  font-weight: 600;
  text-align: center;
}

@media (min-width: 960px) {
  .header-notices {
    grid-template-columns: minmax(0, 360px) auto;
    justify-content: start;
    gap: 14px 64px;
  }

  .header-notices-links {
    flex-direction: row;
    align-items: flex-start;
    gap: 60px;
    padding-top: 12px;
  }
}
</style>
