import type { AdminTickerSwitch } from '@limans/contracts/admin-ticker'
import { asc, eq } from 'drizzle-orm'
import { db } from '../db/client.ts'
import { sites } from '../db/schema.ts'
import { writeJournal } from './journal.ts'

export async function listTickerSwitches(): Promise<AdminTickerSwitch[]> {
  return db.select({ site: sites.slug, enabled: sites.tickerEnabled }).from(sites).orderBy(asc(sites.id))
}

export async function setTickerSwitch(site: string, enabled: boolean, accountId: number): Promise<boolean> {
  return db.transaction(async tx => {
    const [row] = await tx
      .select({ id: sites.id, enabled: sites.tickerEnabled })
      .from(sites)
      .where(eq(sites.slug, site))
      .for('update')
    if (!row) {
      return false
    }
    if (row.enabled !== enabled) {
      await tx.update(sites).set({ tickerEnabled: enabled }).where(eq(sites.id, row.id))
      await writeJournal(
        {
          accountId,
          action: `${enabled ? 'Включил' : 'Выключил'} ленту "ТОП розділу"`,
          scope: { kind: 'site', siteId: row.id },
        },
        tx
      )
    }
    return true
  })
}
