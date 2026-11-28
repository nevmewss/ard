import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'

type StockProduct = { model: string; quantity: number; available: boolean }
type StockResponse = { date: string; products: StockProduct[] }
type GatewayMode = 'ok' | 'fail'

let stock: StockResponse = { date: 'e2e', products: [] }
let gatewayMode: GatewayMode = 'ok'
const gatewayBodies: unknown[] = []
let orderCounter = 0

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = ''
    req.on('data', chunk => {
      data += chunk
    })
    req.on('end', () => resolve(data))
    req.on('error', reject)
  })
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body)
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(payload)
}

const server = createServer(async (req, res) => {
  const method = req.method ?? ''
  const url = req.url ?? ''

  if (method === 'GET' && url === '/control/health') {
    res.writeHead(200)
    res.end()
    return
  }

  if (method === 'GET' && url === '/stock') {
    sendJson(res, 200, stock)
    return
  }

  if (method === 'PUT' && url === '/control/stock') {
    const body = await readBody(req)
    stock = JSON.parse(body) as StockResponse
    res.writeHead(204)
    res.end()
    return
  }

  if (method === 'POST' && url === '/gateway') {
    const body = await readBody(req)
    const parsed = JSON.parse(body) as { type: string }
    gatewayBodies.push(parsed)

    if (gatewayMode === 'fail') {
      res.writeHead(500)
      res.end()
      return
    }

    if (parsed.type === 'order') {
      orderCounter += 1
      sendJson(res, 200, { ok: true, type: parsed.type, orderNumber: `E2E-${orderCounter}` })
      return
    }

    sendJson(res, 200, { ok: true, type: parsed.type })
    return
  }

  if (method === 'PUT' && url === '/control/gateway') {
    const body = await readBody(req)
    const parsed = JSON.parse(body) as { mode: GatewayMode }
    gatewayMode = parsed.mode
    res.writeHead(204)
    res.end()
    return
  }

  if (method === 'GET' && url === '/control/gateway') {
    sendJson(res, 200, gatewayBodies)
    return
  }

  if (method === 'DELETE' && url === '/control/gateway') {
    gatewayBodies.length = 0
    res.writeHead(204)
    res.end()
    return
  }

  res.writeHead(404)
  res.end()
})

server.listen(3102)
