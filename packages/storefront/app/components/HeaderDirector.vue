<script setup lang="ts">
const {
  name = '',
  portrait = '',
  role = '',
  portraitAlt = 'Директор',
  caption = 'Маєте пропозиції або скаргу? Залиште повідомлення Директору',
} = defineProps<{ name?: string; portrait?: string; role?: string; portraitAlt?: string; caption?: string }>()

const isOpen = ref(false)
const root = useTemplateRef('root')
const toast = useTemplateRef('toast')

function closeOutside(event: MouseEvent) {
  if (isOpen.value && !root.value?.contains(event.target as Node)) {
    isOpen.value = false
  }
}

function onSent() {
  isOpen.value = false
  toast.value?.show('Дякуємо! Повідомлення надіслано.')
}

onMounted(() => document.addEventListener('click', closeOutside))
onBeforeUnmount(() => document.removeEventListener('click', closeOutside))
</script>

<template>
  <div
    ref="root"
    class="header-director"
  >
    <figure
      v-if="portrait"
      class="header-director-person"
    >
      <img
        class="header-director-person__portrait"
        :src="portrait"
        width="128"
        height="128"
        :alt="portraitAlt"
      />
      <figcaption class="header-director-person-caption">
        <span class="header-director-person-caption__name">{{ name }}</span>
        <span
          v-if="role"
          class="header-director-person-caption__role"
        >
          {{ role }}
        </span>
      </figcaption>
    </figure>
    <div class="header-director-copy">
      <div class="header-director-copy-anchor">
        <button
          type="button"
          class="header-director-copy__message"
          :aria-expanded="isOpen"
          @click="isOpen = !isOpen"
        >
          ПОВІДОМЛЕННЯ
        </button>
        <div
          v-if="isOpen"
          class="header-director-panel"
        >
          <HeaderLeadForm
            kind="director"
            with-message
            @sent="onSent"
          />
        </div>
      </div>
      <p
        v-if="caption || $slots.caption"
        class="header-director-copy__caption"
      >
        <slot name="caption">{{ caption }}</slot>
      </p>
    </div>
    <HeaderToast ref="toast" />
  </div>
</template>

<style scoped>
.header-director {
  --director-scale: 1.28;
  display: flex;
  align-items: flex-start;
  gap: calc(6px * var(--director-scale));
  min-width: 0;
  margin-top: 10px;
}

.header-director-person {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  align-items: center;
  gap: calc(2px * var(--director-scale));
  margin: 0;
}

.header-director-person__portrait {
  width: calc(38px * var(--director-scale));
  height: calc(38px * var(--director-scale));
  border: 2px solid var(--color-accent);
  object-fit: cover;
}

.header-director-person-caption {
  display: grid;
  justify-items: center;
  gap: 1px;
  white-space: nowrap;
}

.header-director-person-caption__name {
  color: var(--color-text);
  font-size: calc(6px * var(--director-scale));
  font-weight: 600;
  line-height: 1.2;
}

.header-director-person-caption__role {
  color: var(--color-accent);
  font-size: calc(5.5px * var(--director-scale));
  font-style: italic;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: 0.08em;
}

.header-director-copy {
  width: min-content;
  min-width: 0;
}

.header-director-copy-anchor {
  display: contents;
}

.header-director-copy__message {
  min-height: calc(27px * var(--director-scale));
  padding: calc(5px * var(--director-scale)) calc(8px * var(--director-scale));
  background: var(--color-action);
  border: 0;
  border-radius: var(--radius-sm);
  color: var(--color-action-text);
  font-family: inherit;
  font-size: calc(8.5px * var(--director-scale));
  font-weight: 700;
  letter-spacing: 0.03em;
  cursor: pointer;
}

.header-director-copy__message:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.header-director-copy__caption {
  margin: calc(5px * var(--director-scale)) 0 0;
  color: var(--color-text);
  font-size: calc(7px * var(--director-scale));
  font-weight: 600;
  line-height: 1.25;
}

.header-director-panel {
  position: absolute;
  top: 100%;
  right: 0;
  left: 0;
  z-index: 51;
  max-height: 70vh;
  margin-top: 6px;
  padding: 8px;
  overflow-y: auto;
  overscroll-behavior: contain;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-floating);
}

@media (max-width: 374px) {
  .header-director {
    --director-scale: 1.255;
  }
}

@media (min-width: 640px) {
  .header-director-person__portrait {
    width: calc(42px * var(--director-scale));
    height: calc(42px * var(--director-scale));
  }

  .header-director-person-caption__name {
    font-size: calc(7px * var(--director-scale));
  }

  .header-director-person-caption__role {
    font-size: calc(6.5px * var(--director-scale));
  }

  .header-director-copy__message {
    padding: calc(6px * var(--director-scale)) calc(14px * var(--director-scale));
    font-size: calc(9.5px * var(--director-scale));
  }

  .header-director-copy__caption {
    font-size: calc(8px * var(--director-scale));
  }

  .header-director-panel {
    right: 50%;
  }
}
</style>
