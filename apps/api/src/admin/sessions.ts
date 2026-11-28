import { createHash, randomBytes } from 'node:crypto'
import { and, eq, lte, ne } from 'drizzle-orm'
import { db } from '../db/client.ts'
import { adminAccounts, adminSessions } from '../db/schema.ts'
import type { Account } from './accounts.ts'

const DAY_MS = 24 * 60 * 60 * 1000

export const SESSION_MAX_AGE_S = 30 * 24 * 60 * 60
const SESSION_MS = SESSION_MAX_AGE_S * 1000
const RENEW_BELOW_MS = SESSION_MS - DAY_MS

function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export async function openSession(accountId: number): Promise<string> {
  const token = randomBytes(32).toString('base64url')
  await db
    .delete(adminSessions)
    .where(and(eq(adminSessions.accountId, accountId), lte(adminSessions.expiresAt, new Date())))
  await db.insert(adminSessions).values({
    accountId,
    tokenHash: tokenHash(token),
    expiresAt: new Date(Date.now() + SESSION_MS),
  })
  return token
}

export async function sessionAccount(token: string): Promise<{ account: Account; renewed: boolean } | null> {
  const [found] = await db
    .select({
      sessionId: adminSessions.id,
      expiresAt: adminSessions.expiresAt,
      id: adminAccounts.id,
      login: adminAccounts.login,
      name: adminAccounts.name,
      isOwner: adminAccounts.isOwner,
      isBuyer: adminAccounts.isBuyer,
      isActive: adminAccounts.isActive,
    })
    .from(adminSessions)
    .innerJoin(adminAccounts, eq(adminAccounts.id, adminSessions.accountId))
    .where(eq(adminSessions.tokenHash, tokenHash(token)))
  const now = Date.now()
  if (!found || !found.isActive || found.expiresAt.getTime() <= now) {
    return null
  }

  const renewed = found.expiresAt.getTime() - now < RENEW_BELOW_MS
  if (renewed) {
    await db
      .update(adminSessions)
      .set({ expiresAt: new Date(now + SESSION_MS) })
      .where(eq(adminSessions.id, found.sessionId))
  }
  return {
    account: {
      id: found.id,
      login: found.login,
      name: found.name,
      isOwner: found.isOwner,
      isBuyer: found.isBuyer,
    },
    renewed,
  }
}

export async function closeSession(token: string): Promise<void> {
  await db.delete(adminSessions).where(eq(adminSessions.tokenHash, tokenHash(token)))
}

export async function closeSessionsOf(accountId: number, keepToken?: string): Promise<void> {
  await db
    .delete(adminSessions)
    .where(
      and(
        eq(adminSessions.accountId, accountId),
        keepToken ? ne(adminSessions.tokenHash, tokenHash(keepToken)) : undefined
      )
    )
}
