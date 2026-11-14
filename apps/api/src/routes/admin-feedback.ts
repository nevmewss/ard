import type { AdminFeedbackResponse } from '@limans/contracts/admin-feedback'
import { Hono } from 'hono'
import { z } from 'zod'
import { feedbackLimited, sendFeedbackToTelegram } from '../admin/feedback.ts'
import { writeJournal } from '../admin/journal.ts'
import { requireAccount, type AdminEnv } from '../middleware/admin-session.ts'

const TEXT_MAX_LENGTH = 2000
const PAGE_MAX_LENGTH = 200

const requestSchema = z.strictObject({
  text: z
    .string()
    .trim()
    .min(1)
    .refine(value => [...value].length <= TEXT_MAX_LENGTH),
  page: z
    .string()
    .trim()
    .refine(value => [...value].length <= PAGE_MAX_LENGTH),
})

export const feedbackRoute = new Hono<AdminEnv>().use(requireAccount).post('/', async c => {
  const parsed = requestSchema.safeParse(await c.req.json().catch(() => undefined))
  if (!parsed.success) {
    return c.json({ error: 'invalid_request' } satisfies AdminFeedbackResponse, 400)
  }
  const account = c.get('account')
  if (feedbackLimited(account.id)) {
    return c.json({ error: 'too_many_requests' } satisfies AdminFeedbackResponse, 429)
  }
  const { text, page } = parsed.data
  await writeJournal({
    accountId: account.id,
    action: 'Оставил отзыв',
    scope: { kind: 'none' },
    products: [{ sku: '-', title: text, changes: [{ field: 'страница', after: page || '-' }] }],
  })
  await sendFeedbackToTelegram({ login: account.login, name: account.name, page: page || '-', text })
  return c.json({ ok: true } satisfies AdminFeedbackResponse)
})
