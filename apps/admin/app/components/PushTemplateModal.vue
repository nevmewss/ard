<script setup lang="ts">
import type { AdminPushImageResponse, AdminPushTemplate, AdminPushTemplateResponse } from '@limans/contracts/admin-pwa'
import { GIFT_VOLUMES } from '@limans/domain/cabinet'
import { kyivInstant } from '@limans/domain/push-schedule'
import {
  PUSH_BODY_MAX,
  PUSH_DELAY_HOURS_MAX,
  PUSH_TITLE_MAX,
  pushTemplateProblems,
  pushTextLength,
  type PushOfferKind,
  type PushScheduleKind,
  type PushTemplateField,
  type PushTemplateProblem,
} from '@limans/domain/push-template'

const props = defineProps<{ open: boolean; template: AdminPushTemplate | null }>()
const emit = defineEmits<{ close: []; saved: [] }>()

const ACCEPT = 'image/jpeg,image/png,image/webp'

const offerItems: { label: string; value: PushOfferKind }[] = [
  { label: 'Подарок', value: 'gift' },
  { label: 'Скидка', value: 'discount' },
  { label: 'Бесплатная доставка', value: 'delivery' },
  { label: 'Барабан', value: 'wheel' },
  { label: 'Просто открыть сайт', value: 'none' },
]

const scheduleItems: { label: string; value: PushScheduleKind }[] = [
  { label: 'Один раз', value: 'once' },
  { label: 'Каждый день', value: 'daily' },
  { label: 'Через N часов после подписки', value: 'after_consent' },
]

const problemTexts: Record<PushTemplateField, Partial<Record<PushTemplateProblem, string>> & { invalid: string }> = {
  title: { empty: 'Введите название', too_long: `Не больше ${PUSH_TITLE_MAX} символов`, invalid: 'Введите название' },
  body: { empty: 'Введите текст', too_long: `Не больше ${PUSH_BODY_MAX} символов`, invalid: 'Введите текст' },
  image: { invalid: 'Этой картинки нет на сервере, загрузите её заново' },
  offerKind: { invalid: 'Выберите, что даёт пуш' },
  giftMl: { required: 'Выберите объём подарка', invalid: 'Выберите объём подарка' },
  discountPercent: { required: 'Введите процент скидки', invalid: 'Нужно целое число от 1 до 99' },
  scheduleKind: { invalid: 'Выберите, когда уходит пуш' },
  sendAt: { required: 'Укажите дату и время', in_past: 'Время должно быть в будущем', invalid: 'Укажите дату и время' },
  dailyTime: { required: 'Укажите время', invalid: 'Укажите время' },
  delayHours: { required: 'Введите число часов', invalid: `Нужно целое число от 0 до ${PUSH_DELAY_HOURS_MAX}` },
  enabled: { invalid: 'Выберите значение' },
}

const EMOJIS = [
  '🎁',
  '🔥',
  '⏰',
  '⚠️',
  '👍',
  '❤️',
  '🎉',
  '✨',
  '💥',
  '💸',
  '🧴',
  '🫙',
  '🧪',
  '⚗️',
  '💐',
  '🌸',
  '🌹',
  '🌷',
  '🌿',
  '💄',
  '💎',
  '🎀',
  '🛍️',
  '1️⃣',
  '2️⃣',
  '3️⃣',
  '4️⃣',
  '5️⃣',
  '6️⃣',
  '7️⃣',
  '8️⃣',
  '9️⃣',
]

const tooltipUi = { content: 'h-auto max-w-72 py-2 text-sm', text: 'whitespace-normal overflow-visible' }

const api = useAdminApi()
const toast = useToast()

const form = reactive({
  title: '',
  body: '',
  image: null as string | null,
  offerKind: 'gift' as PushOfferKind,
  giftMl: 5 as number | null,
  discountPercent: null as number | null,
  scheduleKind: 'daily' as PushScheduleKind,
  onceDate: '',
  onceTime: '',
  dailyTime: '',
  delayHours: null as number | null,
  enabled: false,
})
const picked = ref<File | null>(null)
const isUploading = ref(false)
const isSaving = ref(false)
const attempted = ref(false)
const serverProblems = ref<{ field: PushTemplateField; problem: PushTemplateProblem }[]>([])
const bodyField = useTemplateRef<{ textareaRef: HTMLTextAreaElement | null }>('bodyField')

function insertEmoji(emoji: string) {
  const textarea = bodyField.value!.textareaRef!
  const start = textarea.selectionStart
  form.body = form.body.slice(0, start) + emoji + form.body.slice(textarea.selectionEnd)
  const caret = start + emoji.length
  void nextTick(() => {
    textarea.focus()
    textarea.setSelectionRange(caret, caret)
  })
}

function fill(template: AdminPushTemplate | null) {
  attempted.value = false
  serverProblems.value = []
  form.title = template?.title ?? ''
  form.body = template?.body ?? ''
  form.image = template?.image ?? null
  form.offerKind = template?.offerKind ?? 'gift'
  form.giftMl = template?.giftMl ?? 5
  form.discountPercent = template?.discountPercent ?? null
  form.scheduleKind = template?.scheduleKind ?? 'daily'
  form.onceDate = template?.sendAt ? kyivDateInput(template.sendAt) : ''
  form.onceTime = template?.sendAt ? kyivTimeInput(template.sendAt) : ''
  form.dailyTime = template?.dailyTime ?? ''
  form.delayHours = template?.delayHours ?? null
  form.enabled = template?.enabled ?? false
}

watch(
  () => props.open,
  isOpen => {
    if (isOpen) {
      fill(props.template)
    }
  },
  { immediate: true }
)

const request = computed(() => ({
  title: form.title,
  body: form.body,
  image: form.image,
  offerKind: form.offerKind,
  giftMl: form.offerKind === 'gift' ? form.giftMl : null,
  discountPercent: form.offerKind === 'discount' ? form.discountPercent : null,
  scheduleKind: form.scheduleKind,
  sendAt:
    form.scheduleKind === 'once' && form.onceDate && form.onceTime
      ? kyivInstant(form.onceDate, form.onceTime).toISOString()
      : null,
  dailyTime: form.scheduleKind === 'daily' && form.dailyTime ? form.dailyTime : null,
  delayHours: form.scheduleKind === 'after_consent' ? form.delayHours : null,
  enabled: form.enabled,
}))

const problems = computed(() => [...pushTemplateProblems(request.value), ...serverProblems.value])

// a field shows its error only after the first press of the save button, so a fresh window is not red
function errorOf(field: PushTemplateField): string | undefined {
  if (!attempted.value) {
    return undefined
  }
  const found = problems.value.find(item => item.field === field)
  return found ? (problemTexts[field][found.problem] ?? problemTexts[field].invalid) : undefined
}

watch(request, () => {
  serverProblems.value = []
})

async function upload(file: File) {
  isUploading.value = true
  const body = new FormData()
  body.set('file', file)
  try {
    const response = await api<AdminPushImageResponse>('/pwa/templates/image', { method: 'POST', body })
    if ('path' in response) {
      form.image = response.path
    }
  } catch (error) {
    const code = apiErrorBody<{ error?: string }>(error)?.error
    toast.add({
      title:
        code === 'too_large'
          ? 'Картинка больше 5 МБ'
          : code === 'invalid_image'
            ? 'Нужна картинка JPEG, PNG или WebP'
            : 'Не получилось загрузить картинку, попробуйте ещё раз',
      color: 'error',
    })
  } finally {
    isUploading.value = false
  }
}

watch(picked, file => {
  if (file) {
    picked.value = null
    void upload(file)
  }
})

async function save() {
  attempted.value = true
  if (problems.value.length > 0) {
    return
  }
  isSaving.value = true
  try {
    await api<AdminPushTemplateResponse>(props.template ? `/pwa/templates/${props.template.id}` : '/pwa/templates', {
      method: props.template ? 'PUT' : 'POST',
      body: request.value,
    })
    emit('saved')
  } catch (error) {
    const body = apiErrorBody<AdminPushTemplateResponse>(error)
    if (body && 'problems' in body) {
      serverProblems.value = body.problems
    } else {
      toast.add({ title: 'Не получилось сохранить шаблон, попробуйте ещё раз', color: 'error' })
    }
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <UModal
    :open="open"
    :title="template ? 'Шаблон пуша' : 'Новый шаблон пуша'"
    description="Что отправить, что получит покупатель после нажатия и когда это уйдёт"
    @update:open="value => !value && emit('close')"
  >
    <template #body>
      <div class="push-template-modal">
        <UFormField
          label="Название для себя"
          required
          :error="errorOf('title')"
        >
          <UInput
            v-model="form.title"
            aria-label="Название шаблона для себя"
            placeholder="Например, Подарок 5 мл"
            class="push-template-modal__field"
          />
        </UFormField>

        <UFormField
          required
          :error="errorOf('body')"
        >
          <template #label>
            <span class="push-template-modal__label">
              Текст пуша
              <UTooltip
                text="Это видит покупатель. {site} заменится названием сайта, на котором он поставил приложение"
                :delay-duration="0"
                :ui="tooltipUi"
              >
                <UIcon
                  name="i-lucide-circle-help"
                  class="push-template-modal__hint"
                  tabindex="0"
                  aria-label="Что такое {site}"
                />
              </UTooltip>
            </span>
          </template>
          <UTextarea
            ref="bodyField"
            v-model="form.body"
            :rows="3"
            aria-label="Текст пуша"
            placeholder="Для вас подарунок у {site}. Натисніть, щоб забрати"
            class="push-template-modal__field"
          />
          <div
            class="push-template-modal__emojis"
            role="group"
            aria-label="Вставить эмодзи"
          >
            <button
              v-for="emoji in EMOJIS"
              :key="emoji"
              type="button"
              class="push-template-modal__emoji"
              :aria-label="`Вставить ${emoji}`"
              @click="insertEmoji(emoji)"
            >
              {{ emoji }}
            </button>
          </div>
          <p class="push-template-modal__count">{{ pushTextLength(form.body.trim()) }} из {{ PUSH_BODY_MAX }}</p>
        </UFormField>

        <UFormField
          label="Картинка"
          :error="errorOf('image')"
        >
          <div class="push-template-modal__image">
            <img
              v-if="form.image"
              :src="form.image"
              alt="Картинка пуша"
              class="push-template-modal__preview"
            />
            <div class="push-template-modal__image-actions">
              <UFileUpload
                v-slot="{ open: pick }"
                v-model="picked"
                :accept="ACCEPT"
              >
                <UButton
                  :label="form.image ? 'Заменить' : 'Выбрать картинку'"
                  icon="i-lucide-upload"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  :loading="isUploading"
                  @click="pick()"
                />
              </UFileUpload>
              <UButton
                v-if="form.image"
                label="Убрать"
                icon="i-lucide-x"
                color="neutral"
                variant="ghost"
                size="sm"
                @click="form.image = null"
              />
            </div>
            <p class="push-template-modal__note">Видно только на Android. На iPhone будет только значок сайта</p>
          </div>
        </UFormField>

        <UFormField
          label="Что даёт пуш"
          required
        >
          <USelect
            v-model="form.offerKind"
            :items="offerItems"
            aria-label="Что даёт пуш"
            class="push-template-modal__field"
          />
        </UFormField>

        <UFormField
          v-if="form.offerKind === 'gift'"
          label="Объём подарка"
          required
          :error="errorOf('giftMl')"
        >
          <UFieldGroup>
            <UButton
              v-for="volume in GIFT_VOLUMES"
              :key="volume"
              :label="`${volume} мл`"
              :color="form.giftMl === volume ? 'primary' : 'neutral'"
              :variant="form.giftMl === volume ? 'solid' : 'outline'"
              @click="form.giftMl = volume"
            />
          </UFieldGroup>
        </UFormField>

        <UFormField
          v-if="form.offerKind === 'discount'"
          label="Скидка, %"
          required
          :error="errorOf('discountPercent')"
        >
          <UInputNumber
            v-model="form.discountPercent"
            :min="1"
            :max="99"
            :increment="false"
            :decrement="false"
            aria-label="Процент скидки"
            placeholder="20"
            class="push-template-modal__number"
          />
        </UFormField>

        <UFormField
          label="Когда уходит"
          required
        >
          <USelect
            v-model="form.scheduleKind"
            :items="scheduleItems"
            aria-label="Когда уходит пуш"
            class="push-template-modal__field"
          />
        </UFormField>

        <div
          v-if="form.scheduleKind === 'once'"
          class="push-template-modal__when"
        >
          <UFormField
            label="Дата"
            required
            :error="errorOf('sendAt')"
          >
            <UInput
              v-model="form.onceDate"
              type="date"
              aria-label="Дата отправки"
              class="push-template-modal__date"
            />
          </UFormField>
          <UFormField
            label="Время по Киеву"
            required
          >
            <UInput
              v-model="form.onceTime"
              type="time"
              aria-label="Время отправки по Киеву"
              class="push-template-modal__date"
            />
          </UFormField>
        </div>

        <UFormField
          v-if="form.scheduleKind === 'daily'"
          label="Время по Киеву"
          required
          :error="errorOf('dailyTime')"
        >
          <UInput
            v-model="form.dailyTime"
            type="time"
            aria-label="Время отправки каждый день по Киеву"
            class="push-template-modal__date"
          />
        </UFormField>

        <UFormField
          v-if="form.scheduleKind === 'after_consent'"
          label="Через сколько часов после подписки"
          required
          :error="errorOf('delayHours')"
        >
          <UInputNumber
            v-model="form.delayHours"
            :min="0"
            :max="PUSH_DELAY_HOURS_MAX"
            :increment="false"
            :decrement="false"
            aria-label="Часов после подписки"
            placeholder="1"
            class="push-template-modal__number"
          />
        </UFormField>

        <USwitch
          v-model="form.enabled"
          :label="form.enabled ? 'Шаблон включён' : 'Шаблон выключен, пуш не уйдёт'"
          aria-label="Шаблон включён"
        />
      </div>
    </template>
    <template #footer>
      <UButton
        :label="template ? 'Сохранить' : 'Создать'"
        :loading="isSaving"
        @click="save"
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
.push-template-modal {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.push-template-modal__field {
  width: 100%;
}

.push-template-modal__label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.push-template-modal__hint {
  width: 14px;
  height: 14px;
  color: var(--ui-text-dimmed);
  cursor: help;
}

.push-template-modal__emojis {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  margin-top: 6px;
}

.push-template-modal__emoji {
  width: 32px;
  height: 32px;
  border: 1px solid var(--ui-border);
  border-radius: 6px;
  background: var(--ui-bg);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}

.push-template-modal__emoji:hover {
  background: var(--ui-bg-elevated);
}

.push-template-modal__count {
  margin-top: 4px;
  color: var(--ui-text-muted);
  font-size: 12px;
  text-align: right;
}

.push-template-modal__image {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.push-template-modal__preview {
  max-width: 100%;
  max-height: 140px;
  border: 1px solid var(--ui-border);
  border-radius: 8px;
}

.push-template-modal__image-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.push-template-modal__note {
  color: var(--ui-text-muted);
  font-size: 13px;
}

.push-template-modal__number {
  width: 140px;
}

.push-template-modal__when {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}

.push-template-modal__date {
  width: 180px;
}
</style>
