import type { AdminSettingChange, AdminSettingEntry } from '@limans/contracts/admin-settings'
import {
  formatSettingValue,
  isPixelKey,
  isSettingKey,
  pixelChangeJournal,
  sectionsChangeJournal,
  settingChangeJournal,
  settingDefinition,
  SETTINGS,
  settingProblem,
  type SettingKey,
  type SettingProblem,
  type PlainSettingValue,
  type SettingValue,
} from '@limans/domain/site-settings'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { db, type Tx } from '../db/client.ts'
import { siteSettings, sites } from '../db/schema.ts'
import { writeJournal } from './journal.ts'

type Executor = Pick<Tx, 'select'>

export type SaveSettingsResult =
  | { ok: true; settings: AdminSettingEntry[] }
  | { ok: false; error: 'invalid_request' }
  | {
      ok: false
      error: 'invalid_settings'
      problems: { key: SettingKey; site: string | null; problem: SettingProblem }[]
    }

export async function readSettings(executor: Executor = db): Promise<AdminSettingEntry[]> {
  const rows = await executor
    .select({ key: siteSettings.key, slug: sites.slug, value: siteSettings.value })
    .from(siteSettings)
    .leftJoin(sites, eq(sites.id, siteSettings.siteId))
    .orderBy(sites.id)
  return SETTINGS.map(({ key, scope }) => {
    const forKey = rows.filter(row => row.key === key)
    const common = scope === 'site' ? undefined : forKey.find(row => row.slug === null)
    if (scope !== 'site' && !common) {
      throw new Error(`Common value of setting ${key} is missing`)
    }
    return {
      key,
      common: common?.value ?? null,
      sites: Object.fromEntries(
        scope === 'common' ? [] : forKey.flatMap(row => (row.slug === null ? [] : [[row.slug, row.value]]))
      ),
    }
  })
}

function sameValue(a: unknown, b: unknown): boolean {
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    return a === b
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, index) => sameValue(item, b[index]))
    )
  }
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length &&
    keys.every(key => sameValue((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
  )
}

export async function saveSettings(changes: AdminSettingChange[], accountId: number): Promise<SaveSettingsResult> {
  const pairs = new Set<string>()
  for (const change of changes) {
    const pair = JSON.stringify([change.key, change.site])
    if (!isSettingKey(change.key) || pairs.has(pair)) {
      return { ok: false, error: 'invalid_request' }
    }
    const { scope } = settingDefinition(change.key)
    if (
      (scope === 'common' && (change.site !== null || change.value === null)) ||
      (scope === 'site' && (change.site === null || change.value === null)) ||
      (scope === 'both' && change.site === null && change.value === null)
    ) {
      return { ok: false, error: 'invalid_request' }
    }
    pairs.add(pair)
  }

  const siteRows = await db.select({ id: sites.id, slug: sites.slug }).from(sites)
  const siteId = new Map(siteRows.map(site => [site.slug, site.id]))
  if (changes.some(change => change.site !== null && !siteId.has(change.site))) {
    return { ok: false, error: 'invalid_request' }
  }

  const siteKeys = changes.filter(
    change =>
      change.site !== null && settingDefinition(change.key as SettingKey).scope === 'site' && !isPixelKey(change.key)
  )
  if (siteKeys.length > 0) {
    const existing = await db
      .select({ key: siteSettings.key, siteId: siteSettings.siteId })
      .from(siteSettings)
      .where(
        inArray(
          siteSettings.key,
          siteKeys.map(change => change.key)
        )
      )
    const have = new Set(existing.map(row => JSON.stringify([row.key, row.siteId])))
    if (siteKeys.some(change => !have.has(JSON.stringify([change.key, siteId.get(change.site!)])))) {
      return { ok: false, error: 'invalid_request' }
    }
  }

  const problems = changes.flatMap(change => {
    const problem = change.value === null ? null : settingProblem(change.key as SettingKey, change.value)
    return problem ? [{ key: change.key as SettingKey, site: change.site, problem }] : []
  })
  if (problems.length > 0) {
    return { ok: false, error: 'invalid_settings', problems }
  }

  await db.transaction(async tx => {
    const commonRows = await tx
      .select({ key: siteSettings.key, value: siteSettings.value })
      .from(siteSettings)
      .where(isNull(siteSettings.siteId))
    const commonBefore = new Map<string, SettingValue>(commonRows.map(row => [row.key, row.value]))
    for (const change of changes) {
      const key = change.key as SettingKey
      const id = change.site === null ? null : siteId.get(change.site)!
      const cell = and(
        eq(siteSettings.key, key),
        id === null ? isNull(siteSettings.siteId) : eq(siteSettings.siteId, id)
      )
      const [own] = await tx.select({ value: siteSettings.value }).from(siteSettings).where(cell).for('update')
      const before = own?.value ?? (id === null ? undefined : commonBefore.get(key))
      const label = settingDefinition(key).label
      const scope = id === null ? ({ kind: 'common' } as const) : ({ kind: 'site', siteId: id } as const)
      if (change.value === null) {
        if (!own) {
          continue
        }
        await tx.delete(siteSettings).where(cell)
        await writeJournal(
          { accountId, action: `Вернул "${label}" к общему, было ${formatSettingValue(own.value, key)}`, scope },
          tx
        )
        continue
      }
      if (own && sameValue(own.value, change.value)) {
        continue
      }
      if (own) {
        await tx.update(siteSettings).set({ value: change.value }).where(cell)
      } else {
        await tx
          .insert(siteSettings)
          .values({ key, siteId: id, value: change.value })
          .onConflictDoUpdate({ target: [siteSettings.key, siteSettings.siteId], set: { value: change.value } })
      }
      const kind = settingDefinition(key).kind
      const entry = isPixelKey(key)
        ? pixelChangeJournal(label, (before ?? []) as string[], change.value as string[])
        : kind === 'sections'
          ? sectionsChangeJournal(label, (before ?? []) as string[], change.value as string[])
          : settingChangeJournal(label, (before ?? '') as PlainSettingValue, change.value as PlainSettingValue)
      if (entry) {
        await writeJournal({ accountId, ...entry, scope }, tx)
      }
    }
  })
  return { ok: true, settings: await readSettings() }
}
