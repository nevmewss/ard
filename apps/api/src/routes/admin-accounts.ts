import type { AdminAccountResponse, AdminAccountRow, AdminAccountsListResponse } from '@limans/contracts/admin-accounts'
import { Hono } from 'hono'
import { z } from 'zod'
import { accountRowByLogin, createAccount, listAccounts, setPassword, updateAccount } from '../admin/accounts.ts'
import { writeJournal } from '../admin/journal.ts'
import { requireAccount, requireOwner, type AdminEnv } from '../middleware/admin-session.ts'

const newAccountSchema = z.object({
  login: z.string(),
  name: z.string(),
  password: z.string(),
  isOwner: z.boolean(),
  isBuyer: z.boolean().optional(),
})

const patchSchema = z
  .object({
    name: z.string().optional(),
    isOwner: z.boolean().optional(),
    isBuyer: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    patch =>
      patch.name !== undefined ||
      patch.isOwner !== undefined ||
      patch.isBuyer !== undefined ||
      patch.isActive !== undefined
  )

const passwordSchema = z.object({ password: z.string() })

const invalidRequest = { error: 'invalid_request' } as const
const notFound = { error: 'account_not_found' } as const
const notForSelf = { error: 'not_for_self' } as const

function changeActions(before: AdminAccountRow, after: AdminAccountRow): string[] {
  return [
    after.name !== before.name ? `Переименовал аккаунт ${before.name} в ${after.name}` : null,
    after.isActive !== before.isActive ? `${after.isActive ? 'Включил' : 'Отключил'} аккаунт ${before.name}` : null,
    after.isOwner !== before.isOwner
      ? after.isOwner
        ? `Сделал владельцем ${before.name}`
        : `Снял владельца у ${before.name}`
      : null,
    Boolean(after.isBuyer) !== Boolean(before.isBuyer)
      ? after.isBuyer
        ? `Сделал байером ${before.name}`
        : `Снял байера у ${before.name}`
      : null,
  ].filter(action => action !== null)
}

export const accountsRoute = new Hono<AdminEnv>()
  .use(requireAccount, requireOwner)
  .get('/', async c => c.json({ accounts: await listAccounts() } satisfies AdminAccountsListResponse))
  .post('/', async c => {
    const parsed = newAccountSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json(invalidRequest satisfies AdminAccountResponse, 400)
    }
    if (parsed.data.isOwner && parsed.data.isBuyer) {
      return c.json(invalidRequest satisfies AdminAccountResponse, 400)
    }
    const result = await createAccount(parsed.data)
    if (!result.ok) {
      return c.json({ error: 'invalid_account', problems: result.problems } satisfies AdminAccountResponse, 422)
    }
    await writeJournal({
      accountId: c.get('account').id,
      action: `Завёл аккаунт ${result.account.name}`,
      scope: { kind: 'none' },
    })
    return c.json({ account: { ...result.account, isActive: true } } satisfies AdminAccountResponse, 201)
  })
  .patch('/:login', async c => {
    const parsed = patchSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json(invalidRequest satisfies AdminAccountResponse, 400)
    }
    const target = await accountRowByLogin(c.req.param('login'))
    if (!target) {
      return c.json(notFound satisfies AdminAccountResponse, 404)
    }
    if (
      target.id === c.get('account').id &&
      (parsed.data.isOwner !== undefined || parsed.data.isBuyer !== undefined || parsed.data.isActive !== undefined)
    ) {
      return c.json(notForSelf satisfies AdminAccountResponse, 403)
    }
    if ((parsed.data.isOwner ?? target.isOwner) && (parsed.data.isBuyer ?? Boolean(target.isBuyer))) {
      return c.json(invalidRequest satisfies AdminAccountResponse, 400)
    }
    const result = await updateAccount(target.id, parsed.data)
    if (!result.ok) {
      return c.json({ error: 'invalid_account', problems: result.problems } satisfies AdminAccountResponse, 422)
    }
    for (const action of changeActions(target, result.account)) {
      await writeJournal({ accountId: c.get('account').id, action, scope: { kind: 'none' } })
    }
    return c.json({ account: result.account } satisfies AdminAccountResponse)
  })
  .put('/:login/password', async c => {
    const parsed = passwordSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json(invalidRequest satisfies AdminAccountResponse, 400)
    }
    const target = await accountRowByLogin(c.req.param('login'))
    if (!target) {
      return c.json(notFound satisfies AdminAccountResponse, 404)
    }
    if (target.id === c.get('account').id) {
      return c.json(notForSelf satisfies AdminAccountResponse, 403)
    }
    const result = await setPassword(target.id, parsed.data.password)
    if (!result.ok) {
      return c.json({ error: 'invalid_account', problems: result.problems } satisfies AdminAccountResponse, 422)
    }
    await writeJournal({
      accountId: c.get('account').id,
      action: `Поставил пароль для ${target.name}`,
      scope: { kind: 'none' },
    })
    return c.body(null, 204)
  })
