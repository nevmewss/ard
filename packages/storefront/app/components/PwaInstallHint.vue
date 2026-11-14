<script setup lang="ts">
const { hint, platform, canInstall, installFromHint, closeHint } = usePwa()
const copied = ref<'idle' | 'done' | 'failed'>('idle')
const closeButton = useTemplateRef('closeButton')

const title = computed(() => (hint.value === 'inapp' ? 'Відкрийте сайт у браузері' : 'Як встановити додаток'))

async function copyLink() {
  try {
    await navigator.clipboard.writeText(location.href)
    copied.value = 'done'
  } catch {
    copied.value = 'failed'
  }
}

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    closeHint()
  }
}

watch(hint, async value => {
  if (value) {
    copied.value = 'idle'
    document.addEventListener('keydown', closeOnEscape)
    await nextTick()
    closeButton.value?.focus()
  } else {
    document.removeEventListener('keydown', closeOnEscape)
  }
})
</script>

<template>
  <div
    v-if="hint"
    class="pwa-install-hint"
    role="dialog"
    aria-modal="true"
    aria-labelledby="pwa-install-hint-title"
    @click.self="closeHint"
  >
    <div class="pwa-install-hint-card">
      <h2
        id="pwa-install-hint-title"
        class="pwa-install-hint-card__title"
      >
        {{ title }}
      </h2>

      <template v-if="hint === 'ios'">
        <svg
          class="pwa-install-hint-card__picture"
          viewBox="0 0 280 112"
          width="280"
          height="112"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <rect
            x="1"
            y="1"
            width="278"
            height="44"
            rx="14"
            class="pwa-install-hint-card__bar"
          />
          <rect
            x="14"
            y="12"
            width="192"
            height="22"
            rx="11"
            stroke-width="1"
          />
          <text
            x="110"
            y="27"
            text-anchor="middle"
            class="pwa-install-hint-card__caption"
          >
            Chrome
          </text>
          <circle
            cx="243"
            cy="23"
            r="17"
            class="pwa-install-hint-card__mark"
          />
          <path
            d="M238 21h-2.5v12h15V21H248M243 28V15m0 0-3.5 3.5M243 15l3.5 3.5"
            class="pwa-install-hint-card__mark"
          />
          <rect
            x="1"
            y="63"
            width="278"
            height="44"
            rx="14"
            class="pwa-install-hint-card__bar"
          />
          <path d="M30 85l-6 0m0 0 5-5m-5 5 5 5" />
          <rect
            x="52"
            y="74"
            width="150"
            height="22"
            rx="11"
            stroke-width="1"
          />
          <text
            x="127"
            y="89"
            text-anchor="middle"
            class="pwa-install-hint-card__caption"
          >
            Safari
          </text>
          <circle
            cx="243"
            cy="85"
            r="17"
            class="pwa-install-hint-card__mark"
          />
          <circle
            cx="234"
            cy="85"
            r="1.5"
            fill="currentColor"
            class="pwa-install-hint-card__mark"
          />
          <circle
            cx="243"
            cy="85"
            r="1.5"
            fill="currentColor"
            class="pwa-install-hint-card__mark"
          />
          <circle
            cx="252"
            cy="85"
            r="1.5"
            fill="currentColor"
            class="pwa-install-hint-card__mark"
          />
        </svg>
        <ol class="pwa-install-hint-card-steps">
          <li class="pwa-install-hint-card-steps__item">
            Знайдіть кнопку "Поділитися" внизу або вгорі екрана. Якщо її не видно, спершу натисніть "···"
          </li>
          <li class="pwa-install-hint-card-steps__item">Прокрутіть вниз і оберіть "На екран Додому"</li>
          <li class="pwa-install-hint-card-steps__item">Натисніть "Додати", і значок сайту з'явиться на екрані</li>
        </ol>
      </template>

      <template v-else-if="hint === 'inapp'">
        <p class="pwa-install-hint-card__text">
          З цього вікна додаток не встановлюється. Скопіюйте посилання та відкрийте його в
          {{ platform === 'ios' ? 'Safari або Chrome' : 'Chrome' }}
        </p>
        <button
          type="button"
          class="pwa-install-hint-card__action"
          @click="copyLink"
        >
          {{
            copied === 'done'
              ? 'Посилання скопійовано'
              : copied === 'failed'
                ? 'Не вдалося скопіювати'
                : 'Скопіювати посилання'
          }}
        </button>
      </template>

      <p
        v-else
        class="pwa-install-hint-card__text"
      >
        Натисніть у браузері Меню ⋮ → Додати на головний екран
      </p>

      <button
        v-if="hint === 'menu' && canInstall"
        type="button"
        class="pwa-install-hint-card__action"
        @click="installFromHint"
      >
        Встановити
      </button>

      <button
        ref="closeButton"
        type="button"
        class="pwa-install-hint-card__close"
        @click="closeHint"
      >
        Зрозуміло
      </button>
    </div>
  </div>
</template>

<style scoped>
.pwa-install-hint {
  position: fixed;
  inset: 0;
  z-index: 390;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 16px 16px calc(16px + env(safe-area-inset-bottom, 0px));
  background: var(--color-backdrop);
}

.pwa-install-hint-card {
  width: 100%;
  max-width: 440px;
  padding: 24px 20px 16px;
  background: var(--color-bg);
  border-radius: 16px;
  box-shadow: var(--shadow-floating);
  color: var(--color-text);
  text-align: center;
}

.pwa-install-hint-card__title {
  margin: 0 0 16px;
  font-size: 22px;
  font-weight: 800;
}

.pwa-install-hint-card__picture {
  display: block;
  width: 100%;
  max-width: 280px;
  height: auto;
  margin: 0 auto 16px;
  color: var(--color-text-muted);
}

.pwa-install-hint-card__bar {
  fill: var(--color-bg-soft);
}

.pwa-install-hint-card__mark {
  color: var(--color-accent);
  stroke: var(--color-accent);
}

.pwa-install-hint-card__caption {
  fill: var(--color-text-muted);
  stroke: none;
  font: 12px var(--font-body);
}

.pwa-install-hint-card-steps {
  margin: 0 0 16px;
  padding-left: 22px;
  font-size: 16px;
  line-height: 1.4;
  text-align: left;
}

.pwa-install-hint-card-steps__item {
  margin-bottom: 8px;
}

.pwa-install-hint-card__text {
  margin: 0 0 16px;
  font-size: 16px;
  line-height: 1.4;
}

.pwa-install-hint-card__action {
  display: block;
  width: 100%;
  margin: 0 0 8px;
  padding: 14px 12px;
  background: var(--color-action);
  border: 1px solid var(--color-action-line);
  border-radius: 10px;
  color: var(--color-action-text);
  font: 800 16px/1.2 var(--font-body);
  cursor: pointer;
}

.pwa-install-hint-card__close {
  padding: 10px;
  background: none;
  border: 0;
  color: var(--color-text-muted);
  font-size: 15px;
  text-decoration: underline;
  cursor: pointer;
}
</style>
