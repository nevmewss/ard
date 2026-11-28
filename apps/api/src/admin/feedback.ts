import { env } from '../env.ts'

const TELEGRAM_TIMEOUT_MS = 5000
const LIMIT = 3
const WINDOW_MS = 60 * 1000

const sent = new Map<number, number[]>()

export function feedbackLimited(accountId: number, now = Date.now()): boolean {
  const recent = (sent.get(accountId) ?? []).filter(at => at > now - WINDOW_MS)
  if (recent.length >= LIMIT) {
    sent.set(accountId, recent)
    return true
  }
  recent.push(now)
  sent.set(accountId, recent)
  return false
}

export async function sendFeedbackToTelegram(message: {
  login: string
  name: string
  page: string
  text: string
}): Promise<void> {
  if (!env.FEEDBACK_BOT_TOKEN || !env.FEEDBACK_CHAT_ID) {
    return
  }
  try {
    const response = await fetch(`https://api.telegram.org/bot${env.FEEDBACK_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: env.FEEDBACK_CHAT_ID,
        message_thread_id: env.FEEDBACK_THREAD_ID,
        text: `Обратная связь от ${message.name} (${message.login})\nСтраница ${message.page}\n\n${message.text}`,
        link_preview_options: { is_disabled: true },
      }),
      signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
    })
    if (!response.ok) {
      console.error(`Feedback Telegram failed (${response.status})`)
    }
    await response.body?.cancel()
  } catch (error) {
    // the error message of a failed fetch can carry the request URL with the token
    console.error(`Feedback Telegram failed (${error instanceof Error ? error.name : 'unknown'})`)
  }
}
