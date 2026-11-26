import { resolve } from 'node:path'
import { z } from 'zod'

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    PORT: z.coerce.number().int().positive(),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    IMAGES_DIR: z
      .string()
      .min(1)
      .transform(dir => resolve(dir)),
    OPENCART_STOCK_URL: z.url(),
    OPENCART_ACCOUNT_URL: z.url().default('https://crm.limans.shop/index.php?route=extension/order/ndr_account'),
    OPENCART_ACCOUNT_KEY: z.string().min(1).optional(),
    STOCK_TTL_SECONDS: z.coerce.number().int().nonnegative().default(60),
    GATEWAY_URL: z.url(),
    GATEWAY_LIVE: z.enum(['true', 'false']).optional(),
    EXPORT_MAX_ROWS: z.coerce.number().int().positive().default(20_000),
    PRODUCT_FILE_MAX_ROWS: z.coerce.number().int().positive().default(5000),
    GATEWAY_TIMEOUT_MS: z.coerce.number().int().positive().default(20_000),
    FEEDBACK_BOT_TOKEN: z.string().min(1).optional(),
    FEEDBACK_CHAT_ID: z.string().min(1).optional(),
    FEEDBACK_THREAD_ID: z.coerce.number().int().positive().optional(),
    VAPID_PUBLIC_KEY: z
      .string()
      .regex(/^[A-Za-z0-9_-]{87}$/)
      .optional(),
    VAPID_PRIVATE_KEY: z.string().min(1).optional(),
    VAPID_SUBJECT: z
      .string()
      .regex(/^(mailto:|https:\/\/)\S+$/)
      .optional(),
    PUSH_LIVE: z.enum(['true', 'false']).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.GATEWAY_LIVE === undefined && data.NODE_ENV === 'production') {
      ctx.addIssue({ code: 'custom', path: ['GATEWAY_LIVE'], message: 'required when NODE_ENV is production' })
    }
    if (data.GATEWAY_LIVE === 'true' && data.NODE_ENV === 'development') {
      ctx.addIssue({ code: 'custom', path: ['GATEWAY_LIVE'], message: 'must not be true when NODE_ENV is development' })
    }
    const vapid = [data.VAPID_PUBLIC_KEY, data.VAPID_PRIVATE_KEY, data.VAPID_SUBJECT]
    if (vapid.some(value => value === undefined) && vapid.some(value => value !== undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: ['VAPID_PUBLIC_KEY'],
        message: 'VAPID_* variables are set all together or none',
      })
    }
  })
  .transform(data => ({ ...data, GATEWAY_LIVE: data.GATEWAY_LIVE === 'true', PUSH_LIVE: data.PUSH_LIVE === 'true' }))

const parsed = schema.safeParse(process.env)

if (!parsed.success) {
  console.error(`Invalid environment:\n${z.prettifyError(parsed.error)}`)
  process.exit(1)
}

export const env = parsed.data
