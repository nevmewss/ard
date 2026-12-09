import { randomInt, randomUUID } from 'node:crypto'
import type { StatsResponse } from '@limans/contracts/admin-stats'
import { afterAll, expect, test } from 'vitest'
import { createAccount } from '../src/admin/accounts.ts'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { sites, visits } from '../src/db/schema.ts'

afterAll(async () => {
  await db.$client.end()
})

const uid = () => randomUUID().slice(0, 8)

async function login() {
  const name = `st${uid()}`
  const created = await createAccount({ login: name, name: 'Влад', password: 'secret-pass-1', isOwner: true })
  if (!created.ok) {
    throw new Error('createAccount failed')
  }
  const res = await app.request('/admin/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Client-IP': `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`,
    },
    body: JSON.stringify({ login: name, password: 'secret-pass-1' }),
  })
  return res.headers
    .getSetCookie()
    .find(part => part.startsWith('admin_session='))!
    .split(';')[0]!
}

async function makeSite() {
  const slug = `st${uid()}`
  const [row] = await db.insert(sites).values({ slug, title: slug }).returning({ id: sites.id })
  return { id: row!.id, slug }
}

// noon in Kyiv of that day, active for the given seconds
async function addVisit(siteId: number, day: string, seconds: number) {
  const at = new Date(`${day}T10:00:00Z`)
  await db
    .insert(visits)
    .values({ siteId, browserId: randomUUID(), startedAt: at, lastMarkAt: at, activeSeconds: seconds })
}

async function stats(cookie: string, query: Record<string, string>) {
  const res = await app.request(`/admin/stats?${new URLSearchParams(query).toString()}`, {
    headers: { Cookie: cookie },
  })
  return { status: res.status, body: (await res.json()) as StatsResponse }
}

test('VT-20 any dates from - to: the table of those days, the period before as long, the chosen sites together', async () => {
  const cookie = await login()
  const first = await makeSite()
  const second = await makeSite()
  // the range 2025-02-11..2025-02-12, the period before is 2025-02-09..2025-02-10
  await addVisit(first.id, '2025-02-11', 60)
  await addVisit(first.id, '2025-02-12', 100)
  await addVisit(second.id, '2025-02-12', 200)
  await addVisit(second.id, '2025-02-13', 999)
  await addVisit(first.id, '2025-02-10', 40)
  // shorter than 5 seconds does not count (VT-11)
  await addVisit(first.id, '2025-02-11', 3)

  const { status, body } = await stats(cookie, {
    from: '2025-02-11',
    to: '2025-02-12',
    sites: `${first.slug},${second.slug}`,
  })
  expect(status).toBe(200)
  if (!('range' in body)) {
    throw new Error(JSON.stringify(body))
  }
  expect(body.range).toEqual({ from: '2025-02-11', to: '2025-02-12' })
  expect(body.current.days.map(day => day.day)).toEqual(['2025-02-11', '2025-02-12'])
  expect(body.previous.days.map(day => day.day)).toEqual(['2025-02-09', '2025-02-10'])
  expect(body.current.sites[first.slug]).toEqual({ visits: 2, medianSeconds: 80 })
  expect(body.current.sites[second.slug]).toEqual({ visits: 1, medianSeconds: 200 })
  // three visits of both sites together: 60, 100, 200, the median is 100, not a mean of 80 and 200
  expect(body.selected).toEqual({
    current: { visits: 3, medianSeconds: 100 },
    previous: { visits: 1, medianSeconds: 40 },
  })

  const one = await stats(cookie, { from: '2025-02-11', to: '2025-02-12', sites: second.slug })
  expect('selected' in one.body && one.body.selected.current).toEqual({ visits: 1, medianSeconds: 200 })
})

test('VT-20 a range ending after today, reversed or longer than a year, or with one end only, is invalid_request', async () => {
  const cookie = await login()
  const future = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10)
  const queries: Record<string, string>[] = [
    { from: '2025-02-12', to: '2025-02-11' },
    { from: '2025-02-11', to: future },
    { from: '2024-01-01', to: '2025-01-01' },
    { from: '2025-02-30', to: '2025-03-01' },
    { from: '2025-02-11' },
  ]
  for (const query of queries) {
    expect((await stats(cookie, query)).status, JSON.stringify(query)).toBe(400)
  }
  expect((await stats(cookie, { from: '2024-01-02', to: '2025-01-01' })).status).toBe(200)
})
