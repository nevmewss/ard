<script setup lang="ts">
import type { EditorToolbarItem } from '@nuxt/ui'

const model = defineModel<string>({ required: true })
defineProps<{ label: string }>()

// UEditor answers an outside value with its own normalized HTML and records setContent in the undo history, so an outside value remounts the editor and its normalized start stands for the original text
const revision = ref(0)
const root = ref<{ editor?: { getHTML: () => string } } | null>(null)
const start = ref(model.value)
let startHtml: string | null = null
let emitted = model.value

watch(model, value => {
  if (value !== emitted) {
    start.value = value
    emitted = value
    startHtml = null
    revision.value++
  }
})

watch(
  () => root.value?.editor,
  editor => {
    if (editor) {
      startHtml = editor.getHTML()
    }
  }
)

function onEditorUpdate(value: string) {
  emitted = value === startHtml ? start.value : value
  model.value = emitted
}

const items: EditorToolbarItem[][] = [
  [
    { kind: 'undo', icon: 'i-lucide-undo', 'aria-label': 'Отменить' },
    { kind: 'redo', icon: 'i-lucide-redo', 'aria-label': 'Повторить' },
  ],
  [
    { kind: 'heading', level: 3, icon: 'i-lucide-heading-3', 'aria-label': 'Заголовок' },
    { kind: 'mark', mark: 'bold', icon: 'i-lucide-bold', 'aria-label': 'Жирный' },
    { kind: 'mark', mark: 'italic', icon: 'i-lucide-italic', 'aria-label': 'Курсив' },
  ],
  [
    { kind: 'bulletList', icon: 'i-lucide-list', 'aria-label': 'Список' },
    { kind: 'orderedList', icon: 'i-lucide-list-ordered', 'aria-label': 'Нумерованный список' },
    { kind: 'link', icon: 'i-lucide-link', 'aria-label': 'Ссылка' },
    { kind: 'clearFormatting', icon: 'i-lucide-remove-formatting', 'aria-label': 'Убрать оформление' },
  ],
]
</script>

<template>
  <UEditor
    ref="root"
    :key="revision"
    v-slot="{ editor }"
    :model-value="start"
    :editor-props="{ attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': label } }"
    content-type="html"
    :ui="{ base: 'sm:px-0' }"
    class="rich-editor"
    @update:model-value="onEditorUpdate"
  >
    <UEditorToolbar
      :editor="editor"
      :items="items"
      class="rich-editor__toolbar"
    />
  </UEditor>
</template>

<style scoped>
.rich-editor {
  width: 100%;
  min-height: 220px;
  padding: 8px 12px;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius);
}

.rich-editor :deep(.ProseMirror) {
  min-height: 160px;
}

.rich-editor__toolbar {
  margin-bottom: 8px;
  border-bottom: 1px solid var(--ui-border);
}
</style>
