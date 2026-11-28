import { mkdir, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import pg from 'pg'
import type { TestProject } from 'vitest/node'

const SETUP_LOCK_KEY = 833177001
const SETUP_LOCK_TIMEOUT_MS = 30_000
const SETUP_LOCK_POLL_MS = 200

type GatewayMode = 'ok' | 'reject' | 'fail' | 'text' | 'silent' | 'hangup'
type GatewayControl = { mode: GatewayMode; answer?: unknown }

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = ''
    req.on('data', (chunk: Buffer) => {
      data += chunk
    })
    req.on('end', () => resolve(data))
    req.on('error', reject)
  })
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}

async function startGatewayServer(gatewayUrl: string): Promise<Server> {
  const path = new URL(gatewayUrl).pathname
  const controls = new Map<string, GatewayControl>()
  const bodies = new Map<string, unknown[]>()
  const orderCounters = new Map<string, number>()

  const server = createServer((req, res) => {
    void (async () => {
      const url = req.url ?? ''

      if (req.method === 'PUT' && url.startsWith('/control/')) {
        const project = decodeURIComponent(url.slice('/control/'.length))
        const raw = await readBody(req)
        const control = JSON.parse(raw) as GatewayControl
        controls.set(project, control)
        sendJson(res, 200, { ok: true })
        return
      }

      if (req.method === 'GET' && url.startsWith('/control/')) {
        const project = decodeURIComponent(url.slice('/control/'.length))
        sendJson(res, 200, bodies.get(project) ?? [])
        return
      }

      if (req.method === 'POST' && url === path) {
        const raw = await readBody(req)
        let parsed: Record<string, unknown> | null
        try {
          parsed = JSON.parse(raw) as Record<string, unknown>
        } catch {
          parsed = null
        }
        const project = typeof parsed?.project === 'string' ? parsed.project : null
        if (project) {
          const list = bodies.get(project) ?? []
          list.push(parsed)
          bodies.set(project, list)
        }
        const control = (project && controls.get(project)) || { mode: 'ok' as GatewayMode }

        if (control.mode === 'reject') {
          sendJson(res, 200, { ok: false, error: 'rejected' })
          return
        }
        if (control.mode === 'fail') {
          res.writeHead(500)
          res.end()
          return
        }
        if (control.mode === 'text') {
          res.writeHead(200, { 'Content-Type': 'text/plain' })
          res.end('ok')
          return
        }
        if (control.mode === 'silent') {
          return
        }
        if (control.mode === 'hangup') {
          req.socket.destroy()
          return
        }

        let answer = control.answer
        if (answer === undefined) {
          const type = parsed?.type
          if (type === 'order' && project) {
            const n = (orderCounters.get(project) ?? 0) + 1
            orderCounters.set(project, n)
            answer = { ok: true, type: 'order', orderNumber: `GW-${n}` }
          } else {
            answer = { ok: true, type }
          }
        }
        sendJson(res, 200, answer)
        return
      }

      res.writeHead(404)
      res.end()
    })()
  })

  const port = Number(new URL(gatewayUrl).port)
  await new Promise<void>(resolve => server.listen(port, resolve))
  return server
}

async function acquireSetupLock(admin: pg.Client) {
  const deadline = Date.now() + SETUP_LOCK_TIMEOUT_MS
  for (;;) {
    const { rows } = await admin.query<{ locked: boolean }>('select pg_try_advisory_lock($1) as locked', [
      SETUP_LOCK_KEY,
    ])
    if (rows[0]?.locked) {
      return
    }
    if (Date.now() >= deadline) {
      throw new Error(
        `Another limans-shops test run is in progress (advisory lock ${SETUP_LOCK_KEY} on postgres is held). Timed out after ${SETUP_LOCK_TIMEOUT_MS}ms waiting for it to finish.`
      )
    }
    await new Promise(resolve => setTimeout(resolve, SETUP_LOCK_POLL_MS))
  }
}

export async function setup(project: TestProject) {
  const databaseUrl = project.config.env.DATABASE_URL
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is missing in test.env of vitest.config.ts')
  }

  const url = new URL(databaseUrl)
  const name = url.pathname.slice(1)

  const admin = new pg.Client({ connectionString: new URL('/postgres', url).href })
  await admin.connect()
  await acquireSetupLock(admin)

  try {
    await admin.query(`drop database if exists "${name}" with (force)`)
    await admin.query(`create database "${name}"`)

    const db = drizzle(url.href)
    await migrate(db, { migrationsFolder: './drizzle' })
    await db.$client.end()

    const imagesDir = project.config.env.IMAGES_DIR
    if (!imagesDir) {
      throw new Error('IMAGES_DIR is missing in test.env of vitest.config.ts')
    }
    await rm(imagesDir, { recursive: true, force: true })
    await mkdir(imagesDir, { recursive: true })

    const gatewayUrl = project.config.env.GATEWAY_URL
    if (!gatewayUrl) {
      throw new Error('GATEWAY_URL is missing in test.env of vitest.config.ts')
    }
    const gatewayServer = await startGatewayServer(gatewayUrl)

    return async () => {
      gatewayServer.closeAllConnections()
      await new Promise<void>(resolve => gatewayServer.close(() => resolve()))
      await admin.query('select pg_advisory_unlock($1)', [SETUP_LOCK_KEY])
      await admin.end()
    }
  } catch (err) {
    await admin.query('select pg_advisory_unlock($1)', [SETUP_LOCK_KEY])
    await admin.end()
    throw err
  }
}
