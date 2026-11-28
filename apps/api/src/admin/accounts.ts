import { loginProblem, nameProblem, normalizeLogin, passwordProblem } from '@limans/domain/admin-account'
import type { AdminAccountProblems, AdminAccountRow } from '@limans/contracts/admin-accounts'
import type { AdminAccountView } from '@limans/contracts/admin-auth'
import { asc, eq } from 'drizzle-orm'
import { db } from '../db/client.ts'
import { adminAccounts } from '../db/schema.ts'
import { hashPassword, verifyPassword } from './password.ts'
import { closeSessionsOf } from './sessions.ts'

export type NewAccount = { login: string; name: string; password: string; isOwner: boolean; isBuyer?: boolean }
export type AccountProblems = AdminAccountProblems
export type CreateResult = { ok: true; account: AdminAccountView } | { ok: false; problems: AccountProblems }
export type AccountPatch = { name?: string; isOwner?: boolean; isBuyer?: boolean; isActive?: boolean }
export type Account = {
  id: number
  login: string
  name: string
  isOwner: boolean
  isBuyer: boolean
}

const UNIQUE_VIOLATION = '23505'

const dummyHash = hashPassword('no such account')

function isUniqueViolation(error: unknown): boolean {
  const cause = error instanceof Error && 'cause' in error ? error.cause : error
  return typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === UNIQUE_VIOLATION
}

export function accountView(account: Account): AdminAccountView {
  return {
    login: account.login,
    name: account.name,
    isOwner: account.isOwner,
    ...(account.isBuyer ? { isBuyer: true as const } : {}),
  }
}

async function isLoginTaken(login: string): Promise<boolean> {
  const [taken] = await db.select({ id: adminAccounts.id }).from(adminAccounts).where(eq(adminAccounts.login, login))
  return Boolean(taken)
}

export async function createAccount(input: NewAccount): Promise<CreateResult> {
  const login = normalizeLogin(input.login)
  const problems: AccountProblems = {}
  const loginIssue = loginProblem(login) ?? ((await isLoginTaken(login)) ? 'taken' : null)
  const nameIssue = nameProblem(input.name)
  const passwordIssue = passwordProblem(input.password)
  if (loginIssue) {
    problems.login = loginIssue
  }
  if (nameIssue) {
    problems.name = nameIssue
  }
  if (passwordIssue) {
    problems.password = passwordIssue
  }
  if (loginIssue || nameIssue || passwordIssue) {
    return { ok: false, problems }
  }

  const name = input.name.trim()
  try {
    await db.insert(adminAccounts).values({
      login,
      name,
      passwordHash: await hashPassword(input.password),
      isOwner: input.isOwner,
      isBuyer: input.isBuyer ?? false,
    })
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, problems: { login: 'taken' } }
    }
    throw error
  }
  return {
    ok: true,
    account: { login, name, isOwner: input.isOwner, ...(input.isBuyer ? { isBuyer: true as const } : {}) },
  }
}

export async function accountByCredentials(login: string, password: string): Promise<Account | null> {
  const [found] = await db
    .select({
      id: adminAccounts.id,
      login: adminAccounts.login,
      name: adminAccounts.name,
      isOwner: adminAccounts.isOwner,
      isBuyer: adminAccounts.isBuyer,
      isActive: adminAccounts.isActive,
      passwordHash: adminAccounts.passwordHash,
    })
    .from(adminAccounts)
    .where(eq(adminAccounts.login, normalizeLogin(login)))
  if (!found) {
    await verifyPassword(password, await dummyHash)
    return null
  }
  const matches = await verifyPassword(password, found.passwordHash)
  if (!matches || !found.isActive) {
    return null
  }
  return {
    id: found.id,
    login: found.login,
    name: found.name,
    isOwner: found.isOwner,
    isBuyer: found.isBuyer,
  }
}

const rowColumns = {
  login: adminAccounts.login,
  name: adminAccounts.name,
  isOwner: adminAccounts.isOwner,
  isActive: adminAccounts.isActive,
  isBuyer: adminAccounts.isBuyer,
}

export function accountRow({
  isBuyer,
  ...row
}: Omit<AdminAccountRow, 'isBuyer'> & { isBuyer: boolean }): AdminAccountRow {
  return { ...row, ...(isBuyer ? { isBuyer: true as const } : {}) }
}

export async function listAccounts(): Promise<AdminAccountRow[]> {
  const rows = await db
    .select(rowColumns)
    .from(adminAccounts)
    .orderBy(asc(adminAccounts.createdAt), asc(adminAccounts.id))
  return rows.map(accountRow)
}

export async function accountRowByLogin(login: string): Promise<(AdminAccountRow & { id: number }) | null> {
  const [found] = await db
    .select({ id: adminAccounts.id, ...rowColumns })
    .from(adminAccounts)
    .where(eq(adminAccounts.login, normalizeLogin(login)))
  return found ? { ...accountRow(found), id: found.id } : null
}

export async function updateAccount(
  id: number,
  patch: AccountPatch
): Promise<{ ok: true; account: AdminAccountRow } | { ok: false; problems: AccountProblems }> {
  const nameIssue = patch.name === undefined ? null : nameProblem(patch.name)
  if (nameIssue) {
    return { ok: false, problems: { name: nameIssue } }
  }
  const [account] = await db
    .update(adminAccounts)
    .set({ name: patch.name?.trim(), isOwner: patch.isOwner, isBuyer: patch.isBuyer, isActive: patch.isActive })
    .where(eq(adminAccounts.id, id))
    .returning(rowColumns)
  if (!account) {
    throw new Error(`Admin account ${id} vanished during update`)
  }
  if (patch.isActive === false) {
    await closeSessionsOf(id)
  }
  return { ok: true, account: accountRow(account) }
}

export async function setPassword(
  id: number,
  password: string,
  keepToken?: string
): Promise<{ ok: true } | { ok: false; problems: AccountProblems }> {
  const passwordIssue = passwordProblem(password)
  if (passwordIssue) {
    return { ok: false, problems: { password: passwordIssue } }
  }
  await db
    .update(adminAccounts)
    .set({ passwordHash: await hashPassword(password) })
    .where(eq(adminAccounts.id, id))
  await closeSessionsOf(id, keepToken)
  return { ok: true }
}
