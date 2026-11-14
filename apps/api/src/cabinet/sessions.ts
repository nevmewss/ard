import { createHash, randomBytes } from 'node:crypto'
import { and, eq, gt, lte } from 'drizzle-orm'
import { db } from '../db/client.ts'
import { cabinetSessions } from '../db/schema.ts'

// 400 days is the longest a browser keeps a cookie; the OpenCart token lives 5 years from the last /orders call, so the session never outlives it
export const CABINET_SESSION_MAX_AGE_S = 400 * 24 * 60 * 60

export type CabinetSession = { id: number; siteId: number; phone9: string; opencartToken: string }

function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

function expiry(): Date {
  return new Date(Date.now() + CABINET_SESSION_MAX_AGE_S * 1000)
}

export async function openCabinetSession(input: {
  siteId: number
  phone9: string
  opencartToken: string
}): Promise<string> {
  const token = randomBytes(32).toString('base64url')
  await db.delete(cabinetSessions).where(lte(cabinetSessions.expiresAt, new Date()))
  await db.insert(cabinetSessions).values({ ...input, tokenHash: tokenHash(token), expiresAt: expiry() })
  return token
}

export async function findCabinetSession(token: string, siteId: number): Promise<CabinetSession | null> {
  const [found] = await db
    .select({
      id: cabinetSessions.id,
      siteId: cabinetSessions.siteId,
      phone9: cabinetSessions.phone9,
      opencartToken: cabinetSessions.opencartToken,
    })
    .from(cabinetSessions)
    .where(
      and(
        eq(cabinetSessions.tokenHash, tokenHash(token)),
        eq(cabinetSessions.siteId, siteId),
        gt(cabinetSessions.expiresAt, new Date())
      )
    )
  return found ?? null
}

export async function extendCabinetSession(id: number): Promise<void> {
  await db.update(cabinetSessions).set({ expiresAt: expiry() }).where(eq(cabinetSessions.id, id))
}

export async function closeCabinetSession(token: string): Promise<void> {
  await db.delete(cabinetSessions).where(eq(cabinetSessions.tokenHash, tokenHash(token)))
}

export async function closeCabinetSessionById(id: number): Promise<void> {
  await db.delete(cabinetSessions).where(eq(cabinetSessions.id, id))
}
