import { randomInt, randomUUID } from 'node:crypto'
import { and, eq, sql } from 'drizzle-orm'
import { afterAll, expect, test } from 'vitest'
import { app } from '../src/app.ts'
import { db } from '../src/db/client.ts'
import { resendFailedLeads } from '../src/lead-resend.ts'
import { leads, sites } from '../src/db/schema.ts'

const GATEWAY_CONTROL_BASE = 'http://127.0.0.1:3191/control'
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

afterAll(async () => {
  await db.$client.end()
})

function uid() {
  return randomUUID().slice(0, 8)
}

function uniqueIp() {
  return `10.${randomInt(1, 255)}.${randomInt(1, 255)}.${randomInt(1, 255)}`
}

function firstId(rows: { id: number }[]) {
  const [row] = rows
  if (!row) {
    throw new Error('insert did not return a row')
  }
  return row.id
}

async function insertSite(slug: string) {
  const rows = await db.insert(sites).values({ slug, title: slug }).returning({ id: sites.id })
  return firstId(rows)
}

async function setGateway(project: string, mode: string, answer?: unknown) {
  await fetch(`${GATEWAY_CONTROL_BASE}/${encodeURIComponent(project)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(answer === undefined ? { mode } : { mode, answer }),
  })
}

async function gatewayBodies(project: string): Promise<Record<string, unknown>[]> {
  const res = await fetch(`${GATEWAY_CONTROL_BASE}/${encodeURIComponent(project)}`)
  return (await res.json()) as Record<string, unknown>[]
}

type PostLeadInput = {
  site?: string
  project?: string
  env?: string
  ip?: string
  body?: unknown
  rawBody?: string
}

async function postLead(input: PostLeadInput) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (input.site !== undefined) {
    headers['X-Site'] = input.site
  }
  if (input.project !== undefined) {
    headers['X-Gateway-Project'] = input.project
  }
  if (input.env !== undefined) {
    headers['X-Gateway-Env'] = input.env
  }
  headers['X-Client-IP'] = input.ip ?? uniqueIp()
  const payload = input.rawBody !== undefined ? input.rawBody : JSON.stringify(input.body)
  const res = await app.request('/leads', { method: 'POST', headers, body: payload })
  const body = (await res.json().catch(() => null)) as unknown
  return { status: res.status, body }
}

async function leadRowsByAttempt(attemptId: string) {
  return db.select().from(leads).where(eq(leads.attemptId, attemptId))
}

async function findLead(siteId: number, attemptId: string) {
  const rows = await db
    .select()
    .from(leads)
    .where(and(eq(leads.siteId, siteId), eq(leads.attemptId, attemptId)))
  return rows[0] ?? null
}

async function leadRowsForSite(siteId: number) {
  return db.select().from(leads).where(eq(leads.siteId, siteId))
}

function footerBody(overrides: Record<string, unknown> = {}) {
  return {
    attemptId: randomUUID(),
    kind: 'footer',
    phone: '+38 (063) 581-84-20',
    message: 'Питання з підвалу',
    pageUrl: 'https://shop.example/',
    ...overrides,
  }
}

function chatBody(overrides: Record<string, unknown> = {}) {
  return {
    attemptId: randomUUID(),
    kind: 'chat',
    phone: '+38 (063) 581-84-20',
    message: 'Питання з чату',
    pageUrl: 'https://shop.example/',
    ...overrides,
  }
}

test('AL-1 AL-2 a full chat lead is saved forwarded and the gateway receives the exact payload', async () => {
  const prefix = `al12-${uid()}`
  const siteId = await insertSite(`${prefix}-site`)
  const project = `${prefix}-project`
  const attemptId = randomUUID()

  const { status, body } = await postLead({
    site: `${prefix}-site`,
    project,
    body: chatBody({
      attemptId,
      name: ' Олена ',
      phone: '+38 (063) 581-84-20',
      message: ' У вас є діор саваж? ',
    }),
  })

  expect(status).toBe(200)
  expect(body).toEqual({ ok: true })

  const gatewayBodyList = await gatewayBodies(project)
  expect(gatewayBodyList).toHaveLength(1)
  expect(gatewayBodyList[0]).toEqual({
    type: 'message',
    subject: `${project} — Питання з чату`,
    name: 'Олена',
    phone: '0635818420',
    message: 'У вас є діор саваж?',
    project,
    source: 'https://shop.example/',
  })

  const lead = await findLead(siteId, attemptId)
  expect(lead).toMatchObject({
    status: 'forwarded',
    kind: 'chat',
    name: 'Олена',
    phone: '0635818420',
    message: 'У вас є діор саваж?',
    pageUrl: 'https://shop.example/',
  })
  const allForSite = await leadRowsForSite(siteId)
  expect(allForSite).toHaveLength(1)
})

type KindCase = { name: string; run: () => Promise<void> }

const kindCases: KindCase[] = [
  {
    name: 'AL-2 a footer lead is typed message with a fixed subject that carries no project name',
    run: async () => {
      const prefix = `al2-footer-${uid()}`
      await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`

      const { status } = await postLead({ site: `${prefix}-site`, project, body: footerBody() })

      expect(status).toBe(200)
      const [gatewayBody] = await gatewayBodies(project)
      expect(gatewayBody).toMatchObject({ type: 'message', subject: 'Повідомлення з підвалу' })
    },
  },
  {
    name: 'AL-2 a chat lead is typed message with a subject about a question from the chat',
    run: async () => {
      const prefix = `al2-chat-${uid()}`
      await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`

      const { status } = await postLead({ site: `${prefix}-site`, project, body: chatBody() })

      expect(status).toBe(200)
      const [gatewayBody] = await gatewayBodies(project)
      expect(gatewayBody).toMatchObject({ type: 'message', subject: `${project} — Питання з чату` })
    },
  },
]

test.each(kindCases)('$name', async ({ run }) => {
  await run()
})

test('AL-3 a phone with fewer than ten digits is rejected with 400 and reported in fields', async () => {
  const prefix = `al3-short-${uid()}`
  await insertSite(`${prefix}-site`)
  const project = `${prefix}-project`
  const attemptId = randomUUID()

  const { status, body } = await postLead({
    site: `${prefix}-site`,
    project,
    body: footerBody({ attemptId, phone: '063 581 84 2' }),
  })

  expect(status).toBe(400)
  const parsed = body as { error: string; fields: string[] }
  expect(parsed.error).toBe('invalid_lead')
  expect(parsed.fields).toContain('phone')
  expect(await leadRowsByAttempt(attemptId)).toEqual([])
  expect(await gatewayBodies(project)).toEqual([])
})

test('AL-3 a phone written with a leading country code is normalized to ten digits in the database and the gateway body', async () => {
  const prefix = `al3-intl-${uid()}`
  const siteId = await insertSite(`${prefix}-site`)
  const project = `${prefix}-project`
  const attemptId = randomUUID()

  const { status } = await postLead({
    site: `${prefix}-site`,
    project,
    body: footerBody({ attemptId, phone: '380635818420' }),
  })

  expect(status).toBe(200)
  const [gatewayBody] = await gatewayBodies(project)
  expect(gatewayBody).toMatchObject({ phone: '0635818420' })
  const lead = await findLead(siteId, attemptId)
  expect(lead).toMatchObject({ phone: '0635818420' })
})

type RejectionCase = { name: string; run: () => Promise<void> }

async function expectRejected(input: {
  site: string
  project: string
  body: Record<string, unknown>
  attemptId?: string
  expectedFields: string[]
}) {
  const { status, body } = await postLead({ site: input.site, project: input.project, body: input.body })

  expect(status).toBe(400)
  const parsed = body as { error: string; fields: string[] }
  expect(parsed.error).toBe('invalid_lead')
  for (const field of input.expectedFields) {
    expect(parsed.fields).toContain(field)
  }
  if (input.attemptId !== undefined) {
    expect(await leadRowsByAttempt(input.attemptId)).toEqual([])
  }
  expect(await gatewayBodies(input.project)).toEqual([])
}

const fieldRejectionCases: RejectionCase[] = [
  {
    name: 'AL-4 a footer lead without message is rejected with 400 and message in fields',
    run: async () => {
      const prefix = `al4-footer-msg-${uid()}`
      await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`
      const attemptId = randomUUID()
      await expectRejected({
        site: `${prefix}-site`,
        project,
        body: footerBody({ attemptId, message: undefined }),
        attemptId,
        expectedFields: ['message'],
      })
    },
  },
  {
    name: 'AL-4 a footer lead with a whitespace-only message is rejected as if the message were empty',
    run: async () => {
      const prefix = `al4-footer-blank-${uid()}`
      await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`
      const attemptId = randomUUID()
      await expectRejected({
        site: `${prefix}-site`,
        project,
        body: footerBody({ attemptId, message: '   ' }),
        attemptId,
        expectedFields: ['message'],
      })
    },
  },
  {
    name: 'AL-4 a chat lead without message is rejected with 400 and message in fields',
    run: async () => {
      const prefix = `al4-chat-msg-${uid()}`
      await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`
      const attemptId = randomUUID()
      await expectRejected({
        site: `${prefix}-site`,
        project,
        body: chatBody({ attemptId, message: undefined }),
        attemptId,
        expectedFields: ['message'],
      })
    },
  },
  {
    name: 'AL-4 a chat name longer than 100 characters is rejected with 400 and name in fields',
    run: async () => {
      const prefix = `al4-chat-name-long-${uid()}`
      await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`
      const attemptId = randomUUID()
      await expectRejected({
        site: `${prefix}-site`,
        project,
        body: chatBody({ attemptId, name: 'а'.repeat(101) }),
        attemptId,
        expectedFields: ['name'],
      })
    },
  },
  {
    name: 'AL-4 a message longer than 2000 characters is rejected with 400 and message in fields',
    run: async () => {
      const prefix = `al4-message-long-${uid()}`
      await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`
      const attemptId = randomUUID()
      await expectRejected({
        site: `${prefix}-site`,
        project,
        body: footerBody({ attemptId, message: 'а'.repeat(2001) }),
        attemptId,
        expectedFields: ['message'],
      })
    },
  },
  {
    name: 'AL-4 an unknown kind is rejected with 400 and kind in fields',
    run: async () => {
      const prefix = `al4-kind-${uid()}`
      await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`
      const attemptId = randomUUID()
      await expectRejected({
        site: `${prefix}-site`,
        project,
        body: footerBody({ attemptId, kind: 'order' }),
        attemptId,
        expectedFields: ['kind'],
      })
    },
  },
  {
    name: 'AL-4 an empty pageUrl is rejected with 400 and pageUrl in fields',
    run: async () => {
      const prefix = `al4-pageurl-${uid()}`
      await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`
      const attemptId = randomUUID()
      await expectRejected({
        site: `${prefix}-site`,
        project,
        body: footerBody({ attemptId, pageUrl: '' }),
        attemptId,
        expectedFields: ['pageUrl'],
      })
    },
  },
  {
    name: 'AL-4 a missing attemptId is rejected with 400 and attemptId in fields',
    run: async () => {
      const prefix = `al4-no-attemptid-${uid()}`
      await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`
      await expectRejected({
        site: `${prefix}-site`,
        project,
        body: footerBody({ attemptId: undefined }),
        expectedFields: ['attemptId'],
      })
    },
  },
  {
    name: 'AL-4 an attemptId that is not a dashed UUID is rejected with 400 and attemptId in fields',
    run: async () => {
      const prefix = `al4-bad-attemptid-${uid()}`
      await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`
      await expectRejected({
        site: `${prefix}-site`,
        project,
        body: footerBody({ attemptId: 'BP-LX3K9Q-7F2KA' }),
        expectedFields: ['attemptId'],
      })
    },
  },
  {
    name: 'AL-4 AL-5 a chat lead missing both message and phone reports both fields, not only the first',
    run: async () => {
      const prefix = `al45-both-${uid()}`
      await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`
      const attemptId = randomUUID()

      const { status, body } = await postLead({
        site: `${prefix}-site`,
        project,
        body: chatBody({ attemptId, message: undefined, phone: undefined }),
      })

      expect(status).toBe(400)
      const parsed = body as { error: string; fields: string[] }
      expect(parsed.error).toBe('invalid_lead')
      expect(parsed.fields).toEqual(expect.arrayContaining(['message', 'phone']))
      expect(parsed.fields).toHaveLength(2)
      expect(await leadRowsByAttempt(attemptId)).toEqual([])
      expect(await gatewayBodies(project)).toEqual([])
    },
  },
]

test.each(fieldRejectionCases)('$name', async ({ run }) => {
  await run()
})

type OptionalFieldCase = { name: string; run: () => Promise<void> }

const optionalFieldCases: OptionalFieldCase[] = [
  {
    name: 'AL-4 a footer lead without name is accepted since name is not required for this kind',
    run: async () => {
      const prefix = `al4-footer-optional-${uid()}`
      await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`

      const { status } = await postLead({
        site: `${prefix}-site`,
        project,
        body: footerBody({ name: undefined }),
      })

      expect(status).toBe(200)
    },
  },
  {
    name: 'AL-4 a chat lead without name is accepted since name is optional for this kind',
    run: async () => {
      const prefix = `al4-chat-optional-${uid()}`
      await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`

      const { status } = await postLead({
        site: `${prefix}-site`,
        project,
        body: chatBody({ name: undefined }),
      })

      expect(status).toBe(200)
    },
  },
]

test.each(optionalFieldCases)('$name', async ({ run }) => {
  await run()
})

type ExtraFieldCase = { name: string; run: () => Promise<void> }

const extraFieldCases: ExtraFieldCase[] = [
  {
    name: 'AL-4 an extra name on a footer lead is accepted but neither saved nor forwarded',
    run: async () => {
      const prefix = `al4-extra-footer-name-${uid()}`
      const siteId = await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`
      const attemptId = randomUUID()

      const { status } = await postLead({
        site: `${prefix}-site`,
        project,
        body: footerBody({ attemptId, name: 'Олена' }),
      })

      expect(status).toBe(200)
      const [gatewayBody] = await gatewayBodies(project)
      expect(gatewayBody).not.toHaveProperty('name')
      const lead = await findLead(siteId, attemptId)
      expect(lead?.name).toBeNull()
    },
  },
  {
    name: 'AL-4 an extra name longer than 100 characters on a footer lead is still accepted and not saved',
    run: async () => {
      const prefix = `al4-extra-footer-name-long-${uid()}`
      const siteId = await insertSite(`${prefix}-site`)
      const project = `${prefix}-project`
      const attemptId = randomUUID()

      const { status } = await postLead({
        site: `${prefix}-site`,
        project,
        body: footerBody({ attemptId, name: 'а'.repeat(101) }),
      })

      expect(status).toBe(200)
      const [gatewayBody] = await gatewayBodies(project)
      expect(gatewayBody).not.toHaveProperty('name')
      const lead = await findLead(siteId, attemptId)
      expect(lead?.name).toBeNull()
    },
  },
]

test.each(extraFieldCases)('$name', async ({ run }) => {
  await run()
})

test('AL-4 a non-empty name on a chat lead is saved and forwarded, unlike an extra field on other kinds', async () => {
  const prefix = `al4-chat-name-${uid()}`
  const siteId = await insertSite(`${prefix}-site`)
  const project = `${prefix}-project`
  const attemptId = randomUUID()

  const { status } = await postLead({
    site: `${prefix}-site`,
    project,
    body: chatBody({ attemptId, name: 'Олена' }),
  })

  expect(status).toBe(200)
  const [gatewayBody] = await gatewayBodies(project)
  expect(gatewayBody).toMatchObject({ name: 'Олена' })
  const lead = await findLead(siteId, attemptId)
  expect(lead?.name).toBe('Олена')
})

test('AL-6 project, env, type, subject and source from the request body are ignored in favor of the server own values', async () => {
  const prefix = `al6-${uid()}`
  await insertSite(`${prefix}-site`)
  const project = `${prefix}-project`
  const attemptId = randomUUID()

  const { status } = await postLead({
    site: `${prefix}-site`,
    project,
    body: footerBody({
      attemptId,
      project: 'FORGED-PROJECT',
      env: 'test',
      type: 'order',
      subject: 'x',
      source: 'x',
    }),
  })

  expect(status).toBe(200)
  const [gatewayBody] = await gatewayBodies(project)
  expect(gatewayBody).toMatchObject({
    project,
    type: 'message',
    subject: 'Повідомлення з підвалу',
    source: 'https://shop.example/',
  })
})

test('AL-7 X-Gateway-Env: test adds env to the gateway body, and its absence leaves the key out entirely', async () => {
  const prefix = `al7-${uid()}`
  await insertSite(`${prefix}-site`)
  const project = `${prefix}-project`

  const withoutHeader = await postLead({ site: `${prefix}-site`, project, body: footerBody() })
  expect(withoutHeader.status).toBe(200)
  const [firstBody] = await gatewayBodies(project)
  expect(firstBody).not.toHaveProperty('env')

  const withHeader = await postLead({ site: `${prefix}-site`, project, env: 'test', body: footerBody() })
  expect(withHeader.status).toBe(200)
  const bodies = await gatewayBodies(project)
  expect(bodies[1]).toMatchObject({ env: 'test' })
})

type GatewayResponseCase = {
  name: string
  mode: string
  answer?: unknown
  expectedStatus: number
  expectedBody: unknown
  expectedLeadStatus: string
}

const gatewayResponseCases: GatewayResponseCase[] = [
  {
    name: 'AL-8 a rejected answer leaves the lead failed and returns 502',
    mode: 'reject',
    expectedStatus: 502,
    expectedBody: { error: 'gateway_failed' },
    expectedLeadStatus: 'failed',
  },
  {
    name: 'AL-8 a 500 response from the gateway leaves the lead failed and returns 502',
    mode: 'fail',
    expectedStatus: 502,
    expectedBody: { error: 'gateway_failed' },
    expectedLeadStatus: 'failed',
  },
  {
    name: 'AL-8 a gateway that never answers within the timeout leaves the lead failed and returns 502',
    mode: 'silent',
    expectedStatus: 502,
    expectedBody: { error: 'gateway_failed' },
    expectedLeadStatus: 'failed',
  },
  {
    name: 'AL-8 a dropped connection leaves the lead failed and returns 502',
    mode: 'hangup',
    expectedStatus: 502,
    expectedBody: { error: 'gateway_failed' },
    expectedLeadStatus: 'failed',
  },
  {
    name: 'AL-8 a non-JSON 2xx body still marks the lead forwarded and returns ok true',
    mode: 'text',
    expectedStatus: 200,
    expectedBody: { ok: true },
    expectedLeadStatus: 'forwarded',
  },
]

test.each(gatewayResponseCases)('$name', async ({ mode, answer, expectedStatus, expectedBody, expectedLeadStatus }) => {
  const prefix = `al8-${uid()}`
  const siteId = await insertSite(`${prefix}-site`)
  const project = `${prefix}-project`
  await setGateway(project, mode, answer)
  const attemptId = randomUUID()

  const { status, body } = await postLead({
    site: `${prefix}-site`,
    project,
    body: footerBody({ attemptId }),
  })

  expect(status).toBe(expectedStatus)
  expect(body).toEqual(expectedBody)
  const lead = await findLead(siteId, attemptId)
  expect(lead).toMatchObject({ status: expectedLeadStatus })
})

test('AL-1 AL-8 a silent gateway leaves the lead visible with status new and its gateway_body set while the request is in flight', async () => {
  const prefix = `al8-silent-inflight-${uid()}`
  const siteId = await insertSite(`${prefix}-site`)
  const project = `${prefix}-project`
  await setGateway(project, 'silent')
  const attemptId = randomUUID()

  const pending = postLead({ site: `${prefix}-site`, project, body: footerBody({ attemptId }) })

  const deadline = Date.now() + 1000
  let sentBody: Record<string, unknown> | undefined
  while (Date.now() < deadline) {
    const bodies = await gatewayBodies(project)
    if (bodies.length > 0) {
      sentBody = bodies[0]
      break
    }
    await new Promise(resolve => setTimeout(resolve, 5))
  }
  expect(sentBody).toBeDefined()

  const inFlight = await findLead(siteId, attemptId)
  expect(inFlight).toMatchObject({ status: 'new', gatewayBody: sentBody })

  const { status } = await pending
  expect(status).toBe(502)
  const settled = await findLead(siteId, attemptId)
  expect(settled).toMatchObject({ status: 'failed' })
})

type HeaderRejectionCase = { name: string; run: () => Promise<void> }

const headerRejectionCases: HeaderRejectionCase[] = [
  {
    name: 'AL-9 a request without X-Site is rejected with 400 and nothing is saved or forwarded',
    run: async () => {
      const project = `al9-no-site-${uid()}`
      const attemptId = randomUUID()

      const { status, body } = await postLead({ project, body: footerBody({ attemptId }) })

      expect(status).toBe(400)
      expect(body).toEqual({ error: 'X-Site header is missing' })
      expect(await leadRowsByAttempt(attemptId)).toEqual([])
      expect(await gatewayBodies(project)).toEqual([])
    },
  },
  {
    name: 'AL-9 an unknown site slug is rejected with 404 and nothing is saved or forwarded',
    run: async () => {
      const prefix = `al9-unknown-${uid()}`
      const project = `${prefix}-project`
      const slug = `${prefix}-unknown-site`
      const attemptId = randomUUID()

      const { status, body } = await postLead({ site: slug, project, body: footerBody({ attemptId }) })

      expect(status).toBe(404)
      expect(body).toEqual({ error: `Unknown site ${slug}` })
      expect(await leadRowsByAttempt(attemptId)).toEqual([])
      expect(await gatewayBodies(project)).toEqual([])
    },
  },
  {
    name: 'AL-9 a request without X-Gateway-Project is rejected with 400 and nothing is saved',
    run: async () => {
      const prefix = `al9-no-project-${uid()}`
      await insertSite(`${prefix}-site`)
      const attemptId = randomUUID()

      const { status, body } = await postLead({ site: `${prefix}-site`, body: footerBody({ attemptId }) })

      expect(status).toBe(400)
      expect(body).toEqual({ error: 'X-Gateway-Project header is missing' })
      expect(await leadRowsByAttempt(attemptId)).toEqual([])
    },
  },
]

test.each(headerRejectionCases)('$name', async ({ run }) => {
  await run()
})

test('AL-10 a forwarded lead returns 200 without using a retried body carrying a different message', async () => {
  const prefix = `al10-forwarded-${uid()}`
  const siteId = await insertSite(`${prefix}-site`)
  const slug = `${prefix}-site`
  const project = `${prefix}-project`
  const attemptId = randomUUID()

  const first = await postLead({ site: slug, project, body: footerBody({ attemptId, message: 'Перше' }) })
  expect(first.status).toBe(200)

  const retry = await postLead({ site: slug, project, body: footerBody({ attemptId, message: 'Друге' }) })

  expect(retry.status).toBe(200)
  expect(retry.body).toEqual({ ok: true })
  expect(await gatewayBodies(project)).toHaveLength(1)
  const lead = await findLead(siteId, attemptId)
  expect(lead).toMatchObject({ message: 'Перше' })
  const all = await leadRowsForSite(siteId)
  expect(all).toHaveLength(1)
})

test('AL-10 a failed lead is revalidated on retry, and a successful retry replaces the row and sends the new message', async () => {
  const prefix = `al10-replace-${uid()}`
  const siteId = await insertSite(`${prefix}-site`)
  const slug = `${prefix}-site`
  const project = `${prefix}-project`
  await setGateway(project, 'fail')
  const attemptId = randomUUID()

  const first = await postLead({ site: slug, project, body: footerBody({ attemptId, message: 'Перше' }) })
  expect(first.status).toBe(502)
  const firstLead = await findLead(siteId, attemptId)
  expect(firstLead).not.toBeNull()

  await setGateway(project, 'ok')
  const retry = await postLead({ site: slug, project, body: footerBody({ attemptId, message: 'Друге' }) })

  expect(retry.status).toBe(200)
  expect(retry.body).toEqual({ ok: true })
  const lead = await findLead(siteId, attemptId)
  expect(lead).toMatchObject({ id: firstLead!.id, status: 'forwarded', message: 'Друге' })

  const bodies = await gatewayBodies(project)
  expect(bodies).toHaveLength(2)
  expect(bodies[1]).toMatchObject({ message: 'Друге' })
})

test('AL-10 two leads with different attemptId and identical fields on the same site create two independent rows', async () => {
  const prefix = `al10-different-attempt-${uid()}`
  const siteId = await insertSite(`${prefix}-site`)
  const slug = `${prefix}-site`
  const project = `${prefix}-project`
  const attemptIdA = randomUUID()
  const attemptIdB = randomUUID()
  const sharedBody = footerBody({ attemptId: attemptIdA, phone: '+38 (063) 581-84-20', message: 'Питання' })

  const first = await postLead({ site: slug, project, body: sharedBody })
  const second = await postLead({
    site: slug,
    project,
    body: { ...sharedBody, attemptId: attemptIdB },
  })

  expect(first.status).toBe(200)
  expect(second.status).toBe(200)
  const leadA = await findLead(siteId, attemptIdA)
  const leadB = await findLead(siteId, attemptIdB)
  expect(leadA).not.toBeNull()
  expect(leadB).not.toBeNull()
  expect(leadA!.id).not.toBe(leadB!.id)
  expect(await gatewayBodies(project)).toHaveLength(2)
})

test('AL-10 the same attemptId on two different sites creates two independent leads and two gateway bodies', async () => {
  const prefix = `al10-two-sites-${uid()}`
  const siteAId = await insertSite(`${prefix}-site-a`)
  const siteBId = await insertSite(`${prefix}-site-b`)
  const project = `${prefix}-project`
  const attemptId = randomUUID()

  const resA = await postLead({ site: `${prefix}-site-a`, project, body: footerBody({ attemptId }) })
  const resB = await postLead({ site: `${prefix}-site-b`, project, body: footerBody({ attemptId }) })

  expect(resA.status).toBe(200)
  expect(resB.status).toBe(200)
  const leadA = await findLead(siteAId, attemptId)
  const leadB = await findLead(siteBId, attemptId)
  expect(leadA).not.toBeNull()
  expect(leadB).not.toBeNull()
  expect(leadA!.id).not.toBe(leadB!.id)
  expect(await gatewayBodies(project)).toHaveLength(2)
})

function recentDate(date: Date, withinMs = 5000) {
  return Date.now() - date.getTime() < withinMs
}

async function createLeadResendFixture(opts: {
  overrideStatus: 'new' | 'failed' | 'forwarded'
  createdAgoMs: number
  sentAgoMs: number
}) {
  const prefix = `al11-${uid()}`
  const siteId = await insertSite(`${prefix}-site`)
  const slug = `${prefix}-site`
  const project = `${prefix}-project`
  await setGateway(project, 'fail')
  const attemptId = randomUUID()

  const created = await postLead({ site: slug, project, body: footerBody({ attemptId }) })
  expect(created.status).toBe(502)

  const lead = await findLead(siteId, attemptId)
  if (!lead) {
    throw new Error('lead was not created by the route')
  }
  const originalGatewayBody = (await gatewayBodies(project))[0]

  await db
    .update(leads)
    .set({
      status: opts.overrideStatus,
      createdAt: new Date(Date.now() - opts.createdAgoMs),
      sentAt: new Date(Date.now() - opts.sentAgoMs),
    })
    .where(eq(leads.id, lead.id))

  return { siteId, attemptId, leadId: lead.id, project, originalGatewayBody }
}

type ResendCase = {
  name: string
  overrideStatus: 'new' | 'failed' | 'forwarded'
  createdAgoMs: number
  sentAgoMs: number
  gatewayMode: string
  expectedReturn: number
  expectedStatus: string
  expectedNewBodies: number
  expectSameBodyAsRoute?: boolean
}

const resendCases: ResendCase[] = [
  {
    name: 'AL-11 a failed lead sent 3 minutes ago and created an hour ago is resent and marked forwarded',
    overrideStatus: 'failed',
    createdAgoMs: HOUR,
    sentAgoMs: 3 * MINUTE,
    gatewayMode: 'ok',
    expectedReturn: 1,
    expectedStatus: 'forwarded',
    expectedNewBodies: 1,
    expectSameBodyAsRoute: true,
  },
  {
    name: 'AL-11 a failed lead resent to a still-failing gateway stays failed and updates sent_at',
    overrideStatus: 'failed',
    createdAgoMs: HOUR,
    sentAgoMs: 3 * MINUTE,
    gatewayMode: 'fail',
    expectedReturn: 0,
    expectedStatus: 'failed',
    expectedNewBodies: 1,
  },
  {
    name: 'AL-11 a failed lead resent to a gateway answering with a non-JSON 2xx body is still marked forwarded',
    overrideStatus: 'failed',
    createdAgoMs: HOUR,
    sentAgoMs: 3 * MINUTE,
    gatewayMode: 'text',
    expectedReturn: 1,
    expectedStatus: 'forwarded',
    expectedNewBodies: 1,
    expectSameBodyAsRoute: true,
  },
  {
    name: 'AL-11 a failed lead sent only 30 seconds ago is not resent yet',
    overrideStatus: 'failed',
    createdAgoMs: HOUR,
    sentAgoMs: 30_000,
    gatewayMode: 'ok',
    expectedReturn: 0,
    expectedStatus: 'failed',
    expectedNewBodies: 0,
  },
  {
    name: 'AL-11 a failed lead created 6 hours ago is still within the 24-hour window and gets resent',
    overrideStatus: 'failed',
    createdAgoMs: 6 * HOUR,
    sentAgoMs: 3 * MINUTE,
    gatewayMode: 'ok',
    expectedReturn: 1,
    expectedStatus: 'forwarded',
    expectedNewBodies: 1,
    expectSameBodyAsRoute: true,
  },
  {
    name: 'AL-11 a failed lead created more than 24 hours ago is never resent even though sent_at is old enough',
    overrideStatus: 'failed',
    createdAgoMs: DAY + MINUTE,
    sentAgoMs: 3 * MINUTE,
    gatewayMode: 'ok',
    expectedReturn: 0,
    expectedStatus: 'failed',
    expectedNewBodies: 0,
  },
  {
    name: 'AL-11 the 24-hour window also applies to a new lead, not only to failed ones',
    overrideStatus: 'new',
    createdAgoMs: DAY + MINUTE,
    sentAgoMs: 3 * MINUTE,
    gatewayMode: 'ok',
    expectedReturn: 0,
    expectedStatus: 'new',
    expectedNewBodies: 0,
  },
  {
    name: 'AL-11 a new lead within the window is resent just like a failed one',
    overrideStatus: 'new',
    createdAgoMs: HOUR,
    sentAgoMs: 3 * MINUTE,
    gatewayMode: 'ok',
    expectedReturn: 1,
    expectedStatus: 'forwarded',
    expectedNewBodies: 1,
    expectSameBodyAsRoute: true,
  },
  {
    name: 'AL-11 the 2-minute pause also applies to a new lead, not only to failed ones',
    overrideStatus: 'new',
    createdAgoMs: HOUR,
    sentAgoMs: 30_000,
    gatewayMode: 'ok',
    expectedReturn: 0,
    expectedStatus: 'new',
    expectedNewBodies: 0,
  },
  {
    name: 'AL-11 a forwarded lead is never resent',
    overrideStatus: 'forwarded',
    createdAgoMs: HOUR,
    sentAgoMs: 3 * MINUTE,
    gatewayMode: 'ok',
    expectedReturn: 0,
    expectedStatus: 'forwarded',
    expectedNewBodies: 0,
  },
]

test.each(resendCases)(
  '$name',
  async ({
    overrideStatus,
    createdAgoMs,
    sentAgoMs,
    gatewayMode,
    expectedReturn,
    expectedStatus,
    expectedNewBodies,
    expectSameBodyAsRoute,
  }) => {
    const fixture = await createLeadResendFixture({ overrideStatus, createdAgoMs, sentAgoMs })
    await setGateway(fixture.project, gatewayMode)
    const bodiesBefore = await gatewayBodies(fixture.project)

    const resentCount = await resendFailedLeads()

    expect(resentCount).toBe(expectedReturn)
    const lead = await findLead(fixture.siteId, fixture.attemptId)
    expect(lead).toMatchObject({ status: expectedStatus })
    const bodiesAfter = await gatewayBodies(fixture.project)
    const newBodies = bodiesAfter.slice(bodiesBefore.length)
    expect(newBodies).toHaveLength(expectedNewBodies)
    if (expectSameBodyAsRoute) {
      expect(newBodies[0]).toEqual(fixture.originalGatewayBody)
    }
  }
)

test('AL-11 resendFailedLeads sets sent_at to the time of the resend attempt', async () => {
  const fixture = await createLeadResendFixture({
    overrideStatus: 'failed',
    createdAgoMs: HOUR,
    sentAgoMs: 3 * MINUTE,
  })
  await setGateway(fixture.project, 'fail')

  await resendFailedLeads()

  const lead = await findLead(fixture.siteId, fixture.attemptId)
  expect(lead).not.toBeNull()
  expect(recentDate(lead!.sentAt)).toBe(true)
})

test('AL-11 a lead resent after a replaced retry sends the latest gateway_body, not the first one', async () => {
  const prefix = `al11-replace-${uid()}`
  const siteId = await insertSite(`${prefix}-site`)
  const slug = `${prefix}-site`
  const project = `${prefix}-project`
  await setGateway(project, 'fail')
  const attemptId = randomUUID()

  const first = await postLead({ site: slug, project, body: footerBody({ attemptId, message: 'Перше' }) })
  expect(first.status).toBe(502)
  const second = await postLead({ site: slug, project, body: footerBody({ attemptId, message: 'Друге' }) })
  expect(second.status).toBe(502)

  const lead = await findLead(siteId, attemptId)
  if (!lead) {
    throw new Error('lead was not created by the route')
  }
  await db
    .update(leads)
    .set({ sentAt: new Date(Date.now() - 3 * MINUTE) })
    .where(eq(leads.id, lead.id))

  await setGateway(project, 'ok')
  const resentCount = await resendFailedLeads()

  expect(resentCount).toBe(1)
  const finalLead = await findLead(siteId, attemptId)
  expect(finalLead).toMatchObject({ status: 'forwarded', message: 'Друге' })

  const bodies = await gatewayBodies(project)
  expect(bodies).toHaveLength(3)
  expect(bodies[2]).toMatchObject({ message: 'Друге' })
})

test('AL-11 a route retry resets sent_at so an immediate resend call finds the pause not yet elapsed', async () => {
  const prefix = `al11-recent-retry-${uid()}`
  const siteId = await insertSite(`${prefix}-site`)
  const slug = `${prefix}-site`
  const project = `${prefix}-project`
  await setGateway(project, 'fail')
  const attemptId = randomUUID()

  const first = await postLead({ site: slug, project, body: footerBody({ attemptId }) })
  expect(first.status).toBe(502)
  const lead = await findLead(siteId, attemptId)
  if (!lead) {
    throw new Error('lead was not created by the route')
  }
  await db
    .update(leads)
    .set({ sentAt: new Date(Date.now() - 3 * MINUTE) })
    .where(eq(leads.id, lead.id))

  const retry = await postLead({ site: slug, project, body: footerBody({ attemptId }) })
  expect(retry.status).toBe(502)

  await setGateway(project, 'ok')
  const bodiesBefore = await gatewayBodies(project)
  const resentCount = await resendFailedLeads()

  expect(resentCount).toBe(0)
  const finalLead = await findLead(siteId, attemptId)
  expect(finalLead).toMatchObject({ status: 'failed' })
  const bodiesAfter = await gatewayBodies(project)
  expect(bodiesAfter).toHaveLength(bodiesBefore.length)
})

test('AL-11 one call resends every eligible lead across projects, and a failure on one project does not stop the rest', async () => {
  const silentFixture = await createLeadResendFixture({
    overrideStatus: 'failed',
    createdAgoMs: 3 * HOUR,
    sentAgoMs: 3 * MINUTE,
  })
  const rejectFixture = await createLeadResendFixture({
    overrideStatus: 'failed',
    createdAgoMs: 2 * HOUR,
    sentAgoMs: 3 * MINUTE,
  })
  const okFixture = await createLeadResendFixture({
    overrideStatus: 'failed',
    createdAgoMs: HOUR,
    sentAgoMs: 3 * MINUTE,
  })
  await setGateway(silentFixture.project, 'silent')
  await setGateway(rejectFixture.project, 'reject')
  await setGateway(okFixture.project, 'ok')
  const silentBodiesBefore = await gatewayBodies(silentFixture.project)
  const rejectBodiesBefore = await gatewayBodies(rejectFixture.project)
  const okBodiesBefore = await gatewayBodies(okFixture.project)

  const resentCount = await resendFailedLeads()

  expect(resentCount).toBe(1)
  const silentLead = await findLead(silentFixture.siteId, silentFixture.attemptId)
  const rejectLead = await findLead(rejectFixture.siteId, rejectFixture.attemptId)
  const okLead = await findLead(okFixture.siteId, okFixture.attemptId)
  expect(silentLead).toMatchObject({ status: 'failed' })
  expect(rejectLead).toMatchObject({ status: 'failed' })
  expect(okLead).toMatchObject({ status: 'forwarded' })
  const silentBodiesAfter = await gatewayBodies(silentFixture.project)
  const rejectBodiesAfter = await gatewayBodies(rejectFixture.project)
  const okBodiesAfter = await gatewayBodies(okFixture.project)
  expect(silentBodiesAfter.slice(silentBodiesBefore.length)).toHaveLength(1)
  expect(rejectBodiesAfter.slice(rejectBodiesBefore.length)).toHaveLength(1)
  expect(okBodiesAfter.slice(okBodiesBefore.length)).toHaveLength(1)
})

async function storedAttribution(siteId: number, attemptId: string) {
  const result = await db.execute(
    sql`select id, attribution from leads where site_id = ${siteId} and attempt_id = ${attemptId}`
  )
  const raw = result as unknown as { rows?: { id: number; attribution: unknown }[] } & {
    id: number
    attribution: unknown
  }[]
  const rows = raw.rows ?? raw
  return rows[0] ?? null
}

test.each([
  {
    name: 'values are trimmed and the keys of AttributionKey stay',
    attribution: { utm_source: ' meta ', utm_campaign: 'spring', ttclid: 'abc' },
    stored: { utm_source: 'meta', utm_campaign: 'spring', ttclid: 'abc' },
  },
  {
    name: 'an unknown key, an empty value and a non-string value are dropped',
    attribution: { utm_source: 'ig', evil: 'x', gclid: '', fbclid: 5 },
    stored: { utm_source: 'ig' },
  },
  {
    name: 'a value longer than 500 characters is cut to the first 500',
    attribution: { referer: `https://google.com/${'a'.repeat(600)}` },
    stored: { referer: `https://google.com/${'a'.repeat(600)}`.slice(0, 500) },
  },
  { name: 'no field gives an empty object', attribution: undefined, stored: {} },
  { name: 'a string gives an empty object', attribution: 'fb', stored: {} },
  { name: 'null gives an empty object', attribution: null, stored: {} },
])('AL-14 attribution in the body: $name', async ({ attribution, stored }) => {
  const prefix = `al14-${uid()}`
  const siteId = await insertSite(`${prefix}-site`)
  const attemptId = randomUUID()
  const body = footerBody({ attemptId })
  if (attribution !== undefined) {
    Object.assign(body, { attribution })
  }

  const { status, body: answer } = await postLead({ site: `${prefix}-site`, project: `${prefix}-project`, body })

  expect(status).toBe(200)
  expect(answer).toEqual({ ok: true })
  expect((await storedAttribution(siteId, attemptId))!.attribution).toEqual(stored)
})

test('AL-14 the gateway body never carries attribution', async () => {
  const prefix = `al14-gw-${uid()}`
  await insertSite(`${prefix}-site`)
  const project = `${prefix}-project`

  const { status } = await postLead({
    site: `${prefix}-site`,
    project,
    body: footerBody({ attribution: { utm_source: 'meta', ttclid: 'abc' } }),
  })

  expect(status).toBe(200)
  const [gatewayBody] = await gatewayBodies(project)
  expect(gatewayBody).toBeDefined()
  expect(gatewayBody).not.toHaveProperty('attribution')
  expect(JSON.stringify(gatewayBody)).not.toContain('abc')
})

test('AL-14 a retry of a failed lead replaces the attribution of the row with the marks of the new body', async () => {
  const prefix = `al14-retry-${uid()}`
  const siteId = await insertSite(`${prefix}-site`)
  const slug = `${prefix}-site`
  const project = `${prefix}-project`
  const attemptId = randomUUID()
  await setGateway(project, 'fail')

  const first = await postLead({
    site: slug,
    project,
    body: footerBody({ attemptId, attribution: { utm_source: 'meta' } }),
  })
  expect(first.status).toBe(502)
  const firstRow = await storedAttribution(siteId, attemptId)
  expect(firstRow!.attribution).toEqual({ utm_source: 'meta' })

  await setGateway(project, 'ok')
  const retry = await postLead({
    site: slug,
    project,
    body: footerBody({ attemptId, attribution: { utm_source: 'tiktok' } }),
  })

  expect(retry.status).toBe(200)
  const row = await storedAttribution(siteId, attemptId)
  expect(row).toEqual({ id: firstRow!.id, attribution: { utm_source: 'tiktok' } })
  const bodies = await gatewayBodies(project)
  expect(bodies).toHaveLength(2)
  for (const sent of bodies) {
    expect(sent).not.toHaveProperty('attribution')
  }
})

function leadBody(kind: string, overrides: Record<string, unknown> = {}) {
  return {
    attemptId: randomUUID(),
    kind,
    name: 'Олена',
    phone: '+38 (063) 581-84-20',
    message: 'Текст заявки',
    pageUrl: 'https://shop.example/',
    ...overrides,
  }
}

type FullBodyCase = {
  name: string
  kind: string
  overrides: Record<string, unknown>
  expectedGateway: (project: string) => Record<string, unknown>
  expectedRow: Record<string, unknown>
}

const fullBodyCases: FullBodyCase[] = [
  {
    name: 'AL-2 a callback lead is typed callback with the subject of the feedback form and no message key',
    kind: 'callback',
    overrides: { name: ' Олена ', phone: '+38 (063) 581-84-20', message: '' },
    expectedGateway: project => ({
      type: 'callback',
      subject: 'Зворотний зв’язок',
      name: 'Олена',
      phone: '0635818420',
      project,
      source: 'https://shop.example/',
    }),
    expectedRow: { kind: 'callback', name: 'Олена', phone: '0635818420', message: '', status: 'forwarded' },
  },
  {
    name: 'AL-2 AL-15 a review lead is typed review, drops the phone of the body and stores NULL',
    kind: 'review',
    overrides: { name: ' Олена ', message: ' Дуже гарний аромат ', phone: '0635818420' },
    expectedGateway: project => ({
      type: 'review',
      subject: `Новий відгук ${project}`,
      name: 'Олена',
      message: 'Дуже гарний аромат',
      project,
      source: 'https://shop.example/',
    }),
    expectedRow: { kind: 'review', name: 'Олена', phone: null, message: 'Дуже гарний аромат', status: 'forwarded' },
  },
  {
    name: 'AL-2 AL-16 a replace lead is typed callback with the project in the subject and an empty stored message',
    kind: 'replace',
    overrides: { name: ' Олена ', phone: '+38 (063) 581-84-20', message: '' },
    expectedGateway: project => ({
      type: 'callback',
      subject: `${project} — Заміна аромату`,
      name: 'Олена',
      phone: '0635818420',
      project,
      source: 'https://shop.example/',
    }),
    expectedRow: { kind: 'replace', name: 'Олена', phone: '0635818420', message: '', status: 'forwarded' },
  },
  {
    name: 'AL-2 a director lead is typed message with the project and the director in the subject',
    kind: 'director',
    overrides: { name: ' Олена ', phone: '+38 (063) 581-84-20', message: ' Хочу поговорити ' },
    expectedGateway: project => ({
      type: 'message',
      subject: `${project} — Повідомлення Директору`,
      name: 'Олена',
      phone: '0635818420',
      message: 'Хочу поговорити',
      project,
      source: 'https://shop.example/',
    }),
    expectedRow: {
      kind: 'director',
      name: 'Олена',
      phone: '0635818420',
      message: 'Хочу поговорити',
      status: 'forwarded',
    },
  },
]

test.each(fullBodyCases)('$name', async ({ kind, overrides, expectedGateway, expectedRow }) => {
  const prefix = `al2-full-${uid()}`
  const siteId = await insertSite(`${prefix}-site`)
  const project = `${prefix}-project`
  const attemptId = randomUUID()

  const { status, body } = await postLead({
    site: `${prefix}-site`,
    project,
    body: leadBody(kind, { attemptId, ...overrides }),
  })

  expect(status).toBe(200)
  expect(body).toEqual({ ok: true })
  expect(await gatewayBodies(project)).toEqual([expectedGateway(project)])
  expect(await findLead(siteId, attemptId)).toMatchObject(expectedRow)
})

type KindRejectionCase = { name: string; kind: string; overrides: Record<string, unknown>; field: string }

const kindRejectionCases: KindRejectionCase[] = [
  {
    name: 'AL-4 a director lead without message is rejected with message in fields',
    kind: 'director',
    overrides: { message: undefined },
    field: 'message',
  },
  {
    name: 'AL-4 a callback lead without name is rejected with name in fields',
    kind: 'callback',
    overrides: { name: undefined, message: undefined },
    field: 'name',
  },
  {
    name: 'AL-4 a review lead without name is rejected with name in fields',
    kind: 'review',
    overrides: { name: undefined },
    field: 'name',
  },
  {
    name: 'AL-4 a review lead without message is rejected with message in fields',
    kind: 'review',
    overrides: { message: undefined },
    field: 'message',
  },
  {
    name: 'AL-4 a review lead with a whitespace-only message is rejected with message in fields',
    kind: 'review',
    overrides: { message: '   ' },
    field: 'message',
  },
  {
    name: 'AL-15 a replace lead without phone is rejected with phone in fields',
    kind: 'replace',
    overrides: { phone: undefined, message: undefined },
    field: 'phone',
  },
  {
    name: 'AL-15 a callback lead without phone is rejected with phone in fields',
    kind: 'callback',
    overrides: { phone: undefined, message: undefined },
    field: 'phone',
  },
  {
    name: 'AL-15 a director lead with a nine-digit phone is rejected with phone in fields',
    kind: 'director',
    overrides: { phone: '063 581 84 2' },
    field: 'phone',
  },
]

test.each(kindRejectionCases)('$name', async ({ kind, overrides, field }) => {
  const prefix = `al-kind-reject-${uid()}`
  await insertSite(`${prefix}-site`)
  const attemptId = randomUUID()
  await expectRejected({
    site: `${prefix}-site`,
    project: `${prefix}-project`,
    body: leadBody(kind, { attemptId, ...overrides }),
    attemptId,
    expectedFields: [field],
  })
})

test.each(['director', 'replace'])(
  'AL-4 a %s lead without name is accepted and the gateway body has no name key',
  async kind => {
    const prefix = `al4-noname-${kind}-${uid()}`
    await insertSite(`${prefix}-site`)
    const project = `${prefix}-project`

    const { status } = await postLead({
      site: `${prefix}-site`,
      project,
      body: leadBody(kind, { name: undefined, message: kind === 'replace' ? undefined : 'Текст' }),
    })

    expect(status).toBe(200)
    const [gatewayBody] = await gatewayBodies(project)
    expect(gatewayBody).toMatchObject({ phone: '0635818420' })
    expect(gatewayBody).not.toHaveProperty('name')
  }
)

test.each([
  { name: 'is absent', overrides: {} as Record<string, unknown>, omitPhone: true },
  { name: 'is the garbage 12', overrides: { phone: '12' }, omitPhone: false },
])(
  'AL-15 a review lead whose phone $name returns 200 with NULL phone and no phone key',
  async ({ overrides, omitPhone }) => {
    const prefix = `al15-review-${uid()}`
    const siteId = await insertSite(`${prefix}-site`)
    const project = `${prefix}-project`
    const attemptId = randomUUID()

    const { status } = await postLead({
      site: `${prefix}-site`,
      project,
      body: leadBody('review', { attemptId, ...(omitPhone ? { phone: undefined } : overrides) }),
    })

    expect(status).toBe(200)
    const [gatewayBody] = await gatewayBodies(project)
    expect(gatewayBody).not.toHaveProperty('phone')
    expect((await findLead(siteId, attemptId))?.phone).toBeNull()
  }
)

test.each(['replace', 'callback'])(
  'AL-16 a %s lead without message is accepted with an empty stored message and no message key',
  async kind => {
    const prefix = `al16-${kind}-${uid()}`
    const siteId = await insertSite(`${prefix}-site`)
    const project = `${prefix}-project`
    const attemptId = randomUUID()

    const { status } = await postLead({
      site: `${prefix}-site`,
      project,
      body: leadBody(kind, { attemptId, message: undefined }),
    })

    expect(status).toBe(200)
    const [gatewayBody] = await gatewayBodies(project)
    expect(gatewayBody).not.toHaveProperty('message')
    expect((await findLead(siteId, attemptId))?.message).toBe('')
  }
)
