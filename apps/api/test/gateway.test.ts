import { randomUUID } from 'node:crypto'
import { afterEach, describe, expect, test, vi } from 'vitest'

const GATEWAY_CONTROL_BASE = 'http://127.0.0.1:3191/control'

afterEach(() => {
  vi.unstubAllEnvs()
})

function project() {
  return `GW-${randomUUID().slice(0, 8)}`
}

function messageBody(projectName: string): Record<string, unknown> {
  return { project: projectName, type: 'message', name: 'Олена' }
}

async function gatewayBodies(projectName: string): Promise<Record<string, unknown>[]> {
  const res = await fetch(`${GATEWAY_CONTROL_BASE}/${encodeURIComponent(projectName)}`)
  return (await res.json()) as Record<string, unknown>[]
}

async function loadGateway(nodeEnv: string | undefined, gatewayLive: string | undefined) {
  vi.stubEnv('NODE_ENV', nodeEnv)
  vi.stubEnv('GATEWAY_LIVE', gatewayLive)
  vi.resetModules()
  return import('../src/gateway.ts')
}

describe('GW-1 the mark of the test mode', () => {
  test.each([
    {
      name: 'NODE_ENV test without GATEWAY_LIVE is the test mode',
      nodeEnv: 'test',
      live: undefined,
      extra: {},
      marked: true,
    },
    {
      name: 'NODE_ENV production with GATEWAY_LIVE false is the test mode',
      nodeEnv: 'production',
      live: 'false',
      extra: {},
      marked: true,
    },
    {
      name: 'NODE_ENV test without GATEWAY_LIVE overwrites a foreign env value',
      nodeEnv: 'test',
      live: undefined,
      extra: { env: 'prod' },
      marked: true,
    },
    {
      name: 'NODE_ENV development without GATEWAY_LIVE is the test mode',
      nodeEnv: 'development',
      live: undefined,
      extra: {},
      marked: true,
    },
    {
      name: 'NODE_ENV production with GATEWAY_LIVE true sends the body as passed',
      nodeEnv: 'production',
      live: 'true',
      extra: {},
      marked: false,
    },
  ])('GW-1 $name', async ({ nodeEnv, live, extra, marked }) => {
    const name = project()
    const body = { ...messageBody(name), ...extra }
    const { sendToGateway } = await loadGateway(nodeEnv, live)

    const result = await sendToGateway(body)

    expect(result.ok).toBe(true)
    expect(await gatewayBodies(name)).toEqual([marked ? { ...body, env: 'test' } : body])
  })

  test('GW-1 the passed object is not changed by the test mode mark', async () => {
    const name = project()
    const body = Object.freeze(messageBody(name))
    const { sendToGateway } = await loadGateway('test', undefined)

    await sendToGateway(body)

    expect(body).toEqual({ project: name, type: 'message', name: 'Олена' })
    expect('env' in body).toBe(false)
  })

  test('GW-1 the live mode keeps the test mark that the body builder put in', async () => {
    const name = project()
    const body = { ...messageBody(name), env: 'test' }
    const { sendToGateway } = await loadGateway('production', 'true')

    await sendToGateway(body)

    expect(await gatewayBodies(name)).toEqual([body])
  })

  test('GW-1 NODE_ENV test with GATEWAY_LIVE true sends the body as passed', async () => {
    const name = project()
    const body = messageBody(name)
    const { sendToGateway } = await loadGateway('test', 'true')

    await sendToGateway(body)

    expect(await gatewayBodies(name)).toEqual([body])
  })
})

describe('GW-2 the strict reading of GATEWAY_LIVE', () => {
  test.each([
    { nodeEnv: 'production', live: undefined, why: 'the variable is required on the server' },
    { nodeEnv: 'test', live: '0', why: 'zero is not false' },
    { nodeEnv: 'production', live: 'True', why: 'the comparison is case sensitive' },
    { nodeEnv: 'test', live: '', why: 'an empty value is not a missing one' },
    { nodeEnv: 'development', live: 'true', why: 'no live mode on the computer of a developer' },
    { nodeEnv: undefined, live: 'true', why: 'live without NODE_ENV' },
  ])('GW-2 NODE_ENV $nodeEnv with GATEWAY_LIVE $live does not start ($why)', async ({ nodeEnv, live }) => {
    await expect(loadGateway(nodeEnv, live)).rejects.toThrow()
  })

  test('GW-2 NODE_ENV development with GATEWAY_LIVE false starts', async () => {
    const gateway = await loadGateway('development', 'false')

    expect(typeof gateway.sendToGateway).toBe('function')
  })
})
