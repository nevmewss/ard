<script setup lang="ts">
const OPEN_KEY = 'debug-panel'

const { reset } = useGame()
const open = ref(false)
const pretendApp = ref(false)
const dev = import.meta.dev

onMounted(() => {
  open.value = localStorage.getItem(OPEN_KEY) === '1'
  pretendApp.value = localStorage.getItem(PWA_DEBUG_APP_KEY) === '1'
})

function toggle() {
  open.value = !open.value
  localStorage.setItem(OPEN_KEY, open.value ? '1' : '0')
}

function togglePretendApp() {
  localStorage.setItem(PWA_DEBUG_APP_KEY, pretendApp.value ? '0' : '1')
  location.reload()
}
</script>

<template>
  <aside :class="['debug-panel', { open }]">
    <button
      type="button"
      class="debug-panel__toggle"
      :aria-expanded="open"
      aria-label="Отладка"
      @click="toggle"
    />
    <div
      v-if="open"
      class="debug-panel__body"
    >
      <button
        type="button"
        class="debug-panel__action"
        @click="reset"
      >
        Сбросить игру
      </button>
      <button
        v-if="dev"
        type="button"
        class="debug-panel__action"
        :aria-pressed="pretendApp"
        @click="togglePretendApp"
      >
        Как приложение: {{ pretendApp ? 'да' : 'нет' }}
      </button>
    </div>
  </aside>
</template>

<style scoped>
.debug-panel {
  position: fixed;
  top: 0;
  right: 0;
  z-index: 1000;
}

.debug-panel.open {
  width: 140px;
  padding: 24px 8px 8px;
  background: #fff;
  border: 1px solid #000;
}

.debug-panel__toggle {
  position: absolute;
  top: 0;
  right: 0;
  width: 0;
  height: 0;
  padding: 0;
  background: none;
  border: 0;
  border-top: 22px solid #e5006e;
  border-left: 22px solid transparent;
  cursor: pointer;
}

.debug-panel__body {
  display: grid;
  gap: 6px;
}

.debug-panel__action {
  padding: 5px 6px;
  background: #f2f2f2;
  border: 1px solid #000;
  color: #000;
  font: 12px/1.2 var(--font-body);
  cursor: pointer;
}
</style>
