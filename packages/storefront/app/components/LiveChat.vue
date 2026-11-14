<script setup lang="ts">
import { isValidPhone, PHONE_MASK, phoneDigits } from '@limans/domain/phone'
import { vMaska } from 'maska/vue'
import { chatScript, type ChatPair } from '../utils/chatScript'

const FAST_QUESTIONS = 8
const FAST = { answerMs: 4000, pauseMs: 3000 }
const SLOW = { answerMs: 8000, pauseMs: 6000 }
const PAUSE_AFTER_OWN_MS = 20_000
const PEOPLE = { min: 30, max: 50, everyMs: 3000 }
const KEEP = 30
const OWN_REPLY = "Дякуємо! Ми отримали ваше питання, менеджер зв'яжеться з вами протягом 5 хвилин."

type Message = { id: number; fromShop: boolean; mine: boolean; name: string; text: string; mention?: string }

const { sending, send } = useLeadSubmit('chat')
const { rates } = useCart()
const { liveChat } = useSiteConfig()
const feed = useTemplateRef('feed')
const phoneInput = useTemplateRef('phoneInput')
const questionInput = useTemplateRef('questionInput')
const messages = ref<Message[]>([])
const name = ref('')
const phone = ref('')
const question = ref('')
const error = ref('')
const people = ref(PEOPLE.min)
let nextId = 0
let asked = 0
let queue: ChatPair[] = []
let lastPair: ChatPair | undefined
let askTimer: ReturnType<typeof setTimeout> | undefined
let peopleTimer: ReturnType<typeof setInterval> | undefined
const pendingAnswers = new Map<ReturnType<typeof setTimeout>, Omit<Message, 'id'>>()

function shuffled(pairs: ChatPair[]): ChatPair[] {
  const result = [...pairs]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i)
    ;[result[i], result[j]] = [result[j]!, result[i]!]
  }
  if (result[0] === lastPair) {
    result.push(result.shift()!)
  }
  return result
}

function push(message: Omit<Message, 'id'>) {
  messages.value = [...messages.value.slice(1 - KEEP), { ...message, id: nextId++ }]
  void nextTick(() => feed.value?.scrollTo({ top: feed.value.scrollHeight, behavior: 'smooth' }))
}

function author(message: Message): string {
  if (message.mine) {
    return message.fromShop ? 'Відповідь вам (Магазин)' : 'Ваше запитання'
  }
  return `${message.fromShop ? 'Відповідь' : 'Запитання'} (${message.name})`
}

function answerLater(delay: number, text: string, mine = false, mention?: string) {
  const reply = { fromShop: true, mine, name: 'Магазин', text, mention }
  const timer = setTimeout(() => {
    pendingAnswers.delete(timer)
    push(reply)
  }, delay)
  pendingAnswers.set(timer, reply)
}

function answerPendingNow() {
  pendingAnswers.forEach((reply, timer) => {
    clearTimeout(timer)
    push(reply)
  })
  pendingAnswers.clear()
}

function scheduleAsk(delay: number) {
  clearTimeout(askTimer)
  askTimer = setTimeout(ask, delay)
}

function nextRound(): ChatPair[] {
  const opening = liveChat?.opening ?? []
  const common = chatScript(rates.value.fopDiscountPercent)
  return asked === 0 ? [...opening, ...shuffled(common)] : shuffled([...opening, ...common])
}

function ask() {
  if (!queue.length) {
    queue = nextRound()
  }
  const pair = queue.shift()!
  lastPair = pair
  push({ fromShop: false, mine: false, name: pair.name, text: pair.question })
  const timing = asked < FAST_QUESTIONS ? FAST : SLOW
  asked += 1
  answerLater(timing.answerMs, pair.answer)
  scheduleAsk(timing.answerMs + timing.pauseMs)
}

function changePeople() {
  people.value = randomIntExcept(PEOPLE.min, PEOPLE.max, people.value)
}

function prefillPhone() {
  if (!phone.value) {
    phone.value = '+38 ('
  }
}

function validationError(): string {
  if (!isValidPhone(phoneDigits(phone.value))) {
    phoneInput.value?.focus()
    return 'Введіть коректний номер телефону.'
  }
  if (!question.value.trim()) {
    questionInput.value?.focus()
    return 'Напишіть, будь ласка, ваше питання.'
  }
  return ''
}

async function submit() {
  if (sending.value) {
    return
  }
  error.value = validationError()
  if (error.value) {
    return
  }
  const text = question.value.trim()
  const buyer = name.value.trim()
  if (!(await send({ name: buyer, phone: phone.value, message: text }))) {
    error.value = 'Не вдалося надіслати. Спробуйте ще раз або зателефонуйте нам.'
    return
  }
  question.value = ''
  answerPendingNow()
  push({ fromShop: false, mine: true, name: buyer, text })
  answerLater(FAST.answerMs, OWN_REPLY, true, buyer || undefined)
  scheduleAsk(PAUSE_AFTER_OWN_MS)
}

onMounted(() => {
  ask()
  changePeople()
  peopleTimer = setInterval(changePeople, PEOPLE.everyMs)
})
onBeforeUnmount(() => {
  clearTimeout(askTimer)
  clearInterval(peopleTimer)
  pendingAnswers.forEach((_, timer) => clearTimeout(timer))
})
</script>

<template>
  <section
    class="live-chat"
    aria-label="Онлайн-чат"
  >
    <h2 class="live-chat-title">
      Спілкування з Магазином
      <span class="live-chat-title__live">Live</span>
    </h2>
    <p class="live-chat__people">зараз в чаті {{ people }} чол.</p>
    <div class="live-chat-box">
      <div
        ref="feed"
        class="live-chat-feed"
        role="log"
        aria-live="off"
      >
        <p
          v-for="message in messages"
          :key="message.id"
          :class="['live-chat-feed-message', { shop: message.fromShop, mine: message.mine }]"
        >
          <span class="live-chat-feed-message__text">
            <strong v-if="message.mention">@{{ message.mention }}</strong>
            {{ message.text }}
          </span>
          <span class="live-chat-feed-message__author">{{ author(message) }}</span>
        </p>
      </div>
      <form
        class="live-chat-form"
        novalidate
        @submit.prevent="submit"
      >
        <input
          v-model="name"
          class="live-chat-form__name"
          type="text"
          autocomplete="given-name"
          maxlength="100"
          placeholder="Ім'я"
          aria-label="Ім'я"
        />
        <input
          ref="phoneInput"
          v-model="phone"
          v-maska="PHONE_MASK"
          class="live-chat-form__phone"
          type="tel"
          inputmode="tel"
          autocomplete="tel"
          placeholder="Телефон"
          aria-label="Номер телефону"
          @focus="prefillPhone"
        />
        <input
          ref="questionInput"
          v-model="question"
          class="live-chat-form__question"
          type="text"
          maxlength="2000"
          placeholder="Ваше питання"
          aria-label="Ваше питання"
        />
        <button
          type="submit"
          class="live-chat-form__send"
          :disabled="sending"
          :aria-busy="sending"
        >
          Відправити
        </button>
        <p
          v-if="error"
          class="live-chat-form__error"
          role="alert"
        >
          {{ error }}
        </p>
      </form>
    </div>
  </section>
</template>

<style scoped>
.live-chat {
  max-width: 760px;
  margin: 12px auto 0;
}

.live-chat-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px 12px;
  margin: 0 0 8px;
  color: var(--color-text);
  font-size: 18px;
  font-weight: 800;
  text-align: center;
}

.live-chat-title__live {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--color-success);
  animation: live-chat-shimmer 1.2s ease-in-out infinite;
}

.live-chat-title__live::before {
  width: 12px;
  height: 12px;
  background: var(--color-success);
  border-radius: 50%;
  content: '';
}

.live-chat__people {
  margin: -4px 0 4px;
  color: var(--color-success);
  font-size: 12px;
  font-weight: 700;
  text-align: right;
  animation: live-chat-shimmer 1.2s ease-in-out infinite;
}

.live-chat-box {
  display: grid;
  background: var(--color-bg);
  border: 1.5px solid var(--color-text);
}

.live-chat-feed {
  height: 116px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.live-chat-feed-message {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 6px 8px 6px 18px;
  position: relative;
  border-bottom: 1px solid var(--color-line-strong);
  color: var(--color-text);
  font-size: 12.5px;
  line-height: 1.3;
  animation: live-chat-in 0.3s ease-out;
}

.live-chat-feed-message::before {
  position: absolute;
  top: 12px;
  left: 7px;
  width: 6px;
  height: 6px;
  background: var(--color-accent);
  border-radius: 50%;
  content: '';
}

.live-chat-feed-message.shop::before {
  background: var(--color-success);
}

.live-chat-feed-message.shop .live-chat-feed-message__text,
.live-chat-feed-message.shop .live-chat-feed-message__author {
  animation: live-chat-answer-blink 1s ease-in-out infinite;
}

.live-chat-feed-message.mine {
  background: color-mix(in srgb, var(--color-action) 18%, var(--color-bg));
  box-shadow: inset 4px 0 0 var(--color-action);
}

.live-chat-feed-message.mine .live-chat-feed-message__author {
  color: var(--color-text);
  font-weight: 800;
}

.live-chat-feed-message__author {
  color: var(--color-text-muted);
  font-size: 10.5px;
  font-weight: 600;
  text-align: right;
  white-space: nowrap;
}

.live-chat-form {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 2fr) auto;
  gap: 6px;
  padding: 8px;
  border-top: 1.5px solid var(--color-text);
}

.live-chat-form__name,
.live-chat-form__phone,
.live-chat-form__question {
  min-width: 0;
  height: 38px;
  padding: 6px 9px;
  background: var(--color-bg);
  border: 1px solid var(--color-line-strong);
  outline: none;
  color: var(--color-text);
}

.live-chat-form__name:focus,
.live-chat-form__phone:focus,
.live-chat-form__question:focus {
  border-color: var(--color-text);
}

.live-chat-form__phone {
  grid-column: 2 / -1;
}

.live-chat-form__question {
  grid-column: 1 / 3;
}

.live-chat-form__send {
  min-height: 40px;
  padding: 8px 12px;
  background: var(--color-send);
  border: 0;
  outline: 1px solid var(--color-send-line);
  outline-offset: -4px;
  color: var(--color-send-text);
  font-family: inherit;
  font-size: 16px;
  font-weight: 800;
  cursor: pointer;
}

.live-chat-form__send:hover {
  filter: brightness(0.92);
}

.live-chat-form__send:disabled {
  cursor: default;
  opacity: 0.7;
}

.live-chat-form__send:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.live-chat-form__error {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--color-accent);
  font-size: 12.5px;
  font-weight: 700;
}

@keyframes live-chat-answer-blink {
  50% {
    opacity: 0.1;
  }
}

@keyframes live-chat-shimmer {
  50% {
    opacity: 0.5;
  }
}

@keyframes live-chat-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
}

@media (min-width: 640px) {
  .live-chat-title {
    font-size: 24px;
  }

  .live-chat__people {
    font-size: 14px;
  }

  .live-chat-box {
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  }

  .live-chat-feed {
    height: auto;
    contain: size;
  }

  .live-chat-form {
    border-top: 0;
    border-left: 1.5px solid var(--color-text);
  }

  .live-chat-form__question,
  .live-chat-form__send {
    grid-column: 1 / -1;
  }
}
</style>
