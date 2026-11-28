<script setup lang="ts">
const ACCEPT = 'image/jpeg,image/png,image/webp'

const props = withDefaults(
  defineProps<{
    label: string
    path: string | null
    isOwn: boolean
    showReset: boolean
    inheritedPath?: string | null
    size?: 'large' | 'thumb'
    isUploading?: boolean
  }>(),
  { size: 'thumb', inheritedPath: null, isUploading: false }
)
const emit = defineEmits<{
  replace: [file: File]
  reset: []
}>()

const isDragging = ref(false)
const picked = ref<File | null>(null)
const root = ref<HTMLElement | null>(null)
const source = computed(() => (props.path ? `/images/360/${props.path}` : null))

function onFile(value: File | null | undefined) {
  if (value) {
    emit('replace', value)
  }
}

watch(picked, file => {
  if (file) {
    onFile(file)
    picked.value = null
    const input = root.value?.querySelector<HTMLInputElement>('input[type=file]')
    if (input) {
      input.value = ''
    }
  }
})

function onDrop(event: DragEvent) {
  isDragging.value = false
  onFile([...(event.dataTransfer?.files ?? [])][0])
}
</script>

<template>
  <div
    ref="root"
    class="photo-input"
    :class="{ large: size === 'large' }"
  >
    <p class="photo-input__label">{{ label }}</p>
    <div
      class="photo-input__preview"
      :class="{
        inherited: !isOwn,
        own: isOwn && size === 'thumb',
        large: size === 'large',
        dragging: isDragging,
      }"
      @dragover.prevent="isDragging = true"
      @dragleave="isDragging = false"
      @drop.prevent="onDrop"
    >
      <img
        v-if="source"
        :src="source"
        :alt="label"
        class="photo-input__image"
      />
      <span
        v-else
        class="photo-input__placeholder"
      >
        нет фото
      </span>
      <span
        v-if="isDragging || isUploading"
        class="photo-input__drop"
      >
        <UIcon
          :name="isUploading ? 'i-lucide-loader-circle' : 'i-lucide-upload'"
          class="photo-input__drop-icon"
          :class="{ spinning: isUploading }"
        />
        <template v-if="size === 'large' && !isUploading">Отпустите, чтобы заменить</template>
      </span>
    </div>
    <div class="photo-input__actions">
      <UFileUpload
        v-slot="{ open }"
        v-model="picked"
        :accept="ACCEPT"
      >
        <UButton
          label="Заменить"
          icon="i-lucide-upload"
          color="neutral"
          variant="outline"
          size="xs"
          :disabled="isUploading"
          @click="open()"
        />
      </UFileUpload>
      <UPopover v-if="showReset">
        <UButton
          icon="i-lucide-undo-2"
          color="neutral"
          variant="ghost"
          size="xs"
          :aria-label="`Вернуть фото к общему, ${label}`"
        />
        <template #content="{ close }">
          <div class="photo-input__confirm">
            <p>Сейчас своё фото</p>
            <p>Станет {{ inheritedPath ? 'общее фото' : 'без фото' }}, общее</p>
            <UButton
              label="Вернуть к общему"
              size="sm"
              @click="
                () => {
                  emit('reset')
                  close()
                }
              "
            />
          </div>
        </template>
      </UPopover>
    </div>
  </div>
</template>

<style scoped>
.photo-input {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}

.photo-input.large {
  width: 100%;
}

.photo-input__label {
  font-size: 13px;
  font-weight: 500;
  color: var(--ui-text-muted);
}

.photo-input__preview {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  overflow: hidden;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius);
}

.photo-input__preview.large {
  width: 100%;
  max-width: 240px;
  height: auto;
  aspect-ratio: 1 / 1;
  background: var(--ui-bg);
}

.photo-input__preview.inherited {
  opacity: 0.6;
}

.photo-input__preview.own {
  box-shadow: 0 0 0 2px var(--admin-accent);
}

.photo-input__preview.dragging {
  opacity: 1;
  box-shadow: 0 0 0 2px var(--ui-primary);
}

.photo-input__drop {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px;
  background: color-mix(in oklch, var(--ui-bg) 85%, transparent);
  color: var(--ui-primary);
  font-size: 13px;
  font-weight: 600;
  text-align: center;
  pointer-events: none;
}

.photo-input__drop-icon {
  width: 20px;
  height: 20px;
}

.photo-input__drop-icon.spinning {
  animation: photo-input-spin 1s linear infinite;
}

@keyframes photo-input-spin {
  to {
    transform: rotate(360deg);
  }
}

.photo-input__actions {
  display: flex;
  align-items: center;
  gap: 2px;
}

.photo-input__image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.photo-input__preview.large .photo-input__image {
  object-fit: contain;
}

.photo-input__placeholder {
  font-size: 12px;
  color: var(--ui-text-dimmed);
}

.photo-input__confirm {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  font-size: 13px;
}
</style>
