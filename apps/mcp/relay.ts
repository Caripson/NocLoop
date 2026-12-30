import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { WebSocket, WebSocketServer } from 'ws'
import { z } from 'zod'
import { tools, type Reading, type ToolName } from '../../packages/contracts/mcp.ts'

const html = readFileSync(new URL('./connect.html', import.meta.url), 'utf8')
const script = readFileSync(new URL('./connect.js', import.meta.url))
const css = readFileSync(new URL('./connect.css', import.meta.url))
const reply = z.strictObject({ id: z.int().positive(), reading: z.unknown() })
const deadline = 5000

// One desktop client, one explicitly opened connector, no snapshot cache.
// No HTTP read endpoint. Every request has to reach the unlocked tab.
export async function listen(port = 4197) {
  const http = createServer({ maxHeaderSize: 8192, requestTimeout: 5000, headersTimeout: 5000 })
  http.maxConnections = 16
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024, perMessageDeflate: false })
  let current: WebSocket | undefined
  let seq = 0
  const waiting = new Map<number, { name: ToolName; done: (v: Reading | null) => void }>()
  const tickets = new Map<string, number>()
  function disconnect(socket: WebSocket) {
    if (socket !== current) return
    current = undefined
    for (const entry of waiting.values()) entry.done(null)
    socket.terminate()
  }
  function ask(name: ToolName): Promise<Reading | null> {
    const socket = current
    if (!socket || socket.readyState !== WebSocket.OPEN || waiting.size >= 8) return Promise.resolve(null)
    return new Promise((resolve) => {
      const id = ++seq
      function done(v: Reading | null) {
        clearTimeout(timer)
        waiting.delete(id)
        resolve(v)
      }
      const timer = setTimeout(() => done(null), deadline)
      waiting.set(id, { name, done })
      socket.send(JSON.stringify({ id, name }), (err) => {
        if (err) disconnect(socket)
      })
    })
  }
  sockets.on('connection', (socket: WebSocket) => {
    current = socket
    socket.on('close', () => disconnect(socket))
    socket.on('error', () => disconnect(socket))
    socket.on('message', (bytes, binary) => {
      if (socket !== current) return
      try {
        if (binary) throw Error()
        const { id, reading } = reply.parse(JSON.parse(bytes.toString()))
        const item = waiting.get(id)
        if (!item) return
        if (reading === null) return item.done(null)
        const value = tools[item.name].output.parse(reading)
        const now = Date.now()
        if (
          value.generatedAtMs > now + 1000 ||
          now - value.generatedAtMs > deadline ||
          value.lastSyncMs > value.generatedAtMs ||
          now - value.lastSyncMs >= 135000
        )
          return item.done(null)
        item.done(value)
      } catch {
        disconnect(socket)
      }
    })
  })
  await new Promise<void>((ok, reject) => http.once('error', reject).listen(port, '127.0.0.1', ok))
  const addr = http.address()
  if (!addr || typeof addr === 'string') throw Error()
  const host = '127.0.0.1:' + addr.port
  const origin = 'http://' + host
  http.on('request', (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; script-src 'self'; style-src 'self'; connect-src ws://" +
        host +
        "; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    )
    if (
      req.headers.host !== host ||
      req.method !== 'GET' ||
      (req.headers.origin && req.headers.origin !== origin)
    )
      return res.writeHead(403).end()
    if (req.url === '/') {
      const token = randomBytes(24).toString('hex')
      for (const [key, expiry] of tickets) if (expiry <= Date.now()) tickets.delete(key)
      if (tickets.size >= 16) return res.writeHead(429).end()
      tickets.set(token, Date.now() + 120000)
      return res
        .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        .end(html.replace('CONNECT_TICKET', token))
    }
    if (req.url === '/connect.js')
      return res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(script)
    if (req.url === '/connect.css') return res.writeHead(200, { 'Content-Type': 'text/css' }).end(css)
    res.writeHead(404).end()
  })
  http.on('upgrade', (req, socket, head) => {
    const token = req.headers['sec-websocket-protocol']
    if (
      req.method !== 'GET' ||
      req.url !== '/connect' ||
      req.headers.host !== host ||
      req.headers.origin !== origin ||
      !token ||
      (tickets.get(token) ?? 0) <= Date.now() ||
      current
    ) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    tickets.delete(token)
    sockets.handleUpgrade(req, socket, head, (connection) => sockets.emit('connection', connection, req))
  })
  function close() {
    if (current) disconnect(current)
    tickets.clear()
    sockets.close()
    http.close()
    http.closeAllConnections()
  }
  return { origin, ask, close }
}
