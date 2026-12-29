import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFileSync, unlinkSync, existsSync } from 'node:fs'
import { join, extname, resolve } from 'node:path'
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { atomic, Journal, digest, secret, secure, freeSpace } from './storage.ts'
import { Pictures } from './images.ts'
import { screen } from './screens.ts'
import { command, type Model, type Command } from '../../packages/contracts/model.ts'
import { viewerTiming } from '../../packages/contracts/stream.ts'
import { defaults, reduce, reliable } from '../../packages/core/engine.ts'
import { allocate, UptimeRobot } from '../../packages/core/provider.ts'
import { Scheduler } from '../../packages/core/scheduler.ts'
import { mime } from '../../scripts/server.ts'
const rand = () => randomBytes(32).toString('hex')
const equal = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))
export function pairCode(directory: string) {
  secure(directory)
  const code = String(randomInt(10000000, 100000000))
  atomic(directory, 'pair.json', JSON.stringify({ hash: digest(code), expires: Date.now() + 120000 }))
  return code
}
const headers = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' blob: data:; font-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'",
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
}
function json(res: ServerResponse, status: number, body: unknown = {}) {
  res.writeHead(status, { ...headers, 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}
async function body(req: IncomingMessage, limit = 4096) {
  let size = 0
  const chunks: Buffer[] = []
  for await (const buf of req) {
    size += buf.length
    if (size > limit) throw Error('size')
    chunks.push(buf)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
}
export interface Options {
  directory: string
  token: string
  port: number
  fetch?: typeof fetch
  container?: boolean
  displays?: { port: number; profile: string }[]
}
export async function start(options: Options) {
  const { directory, token } = options
  const journal = new Journal(directory)
  const state = journal.state
  let m: Model = { ...state.model, error: 'cold' }
  let lastOperationalEdit = m.revision
  const control = new AbortController()
  const mask = rand()
  let broken = false,
    renderError = false,
    running = false
  let pictures: Pictures
  const clients = new Map<ServerResponse, string | undefined>()
  const sessions = new Map<string, { csrf: string; until: number }>()
  const api = (() => {
    try {
      pictures = new Pictures(directory)
      const q = journal.budget()
      allocate(q, m.config.budget)
      return new UptimeRobot(token, q, options.fetch, Date.now, Math.random, async () => {
        try {
          journal.reserve(q)
        } catch {
          broken = true
          m = { ...m, error: 'disk' }
          control.abort()
          publish()
          throw Error('disk')
        }
      })
    } catch (e) {
      journal.close()
      throw e
    }
  })()
  const budget = api.budget
  const scheduler = new Scheduler(api, () => api.remaining())
  let tries: number[] = []
  const send = (res: ServerResponse, profile?: string) => {
    const payload = JSON.stringify(screen(m, mask, profile))
    if (
      !res.write('id: ' + m.revision + '\nevent: snapshot\ndata: ' + payload + '\n\n') &&
      res.writableLength > 2097152
    )
      res.destroy()
  }
  function publish() {
    for (const [res, p] of clients) send(res, p)
  }
  function images() {
    if (control.signal.aborted) return
    try {
      renderError = pictures.sync(m, Date.now()).unavailable
    } catch {
      renderError = true
      console.error('Image unavailable. Text report retained.')
    }
  }
  function store(model: Model, id?: string) {
    if (broken) throw Error('disk')
    const next = { ...model, revision: m.revision + 1 }
    try {
      journal.write({
        version: 1,
        model: next,
        quota: structuredClone(budget),
        commands: id ? [...journal.state.commands, id].slice(-512) : journal.state.commands,
      })
    } catch {
      broken = true
      m = { ...m, error: 'disk' }
      control.abort()
      publish()
      throw Error('disk')
    }
    const changed = next.reports !== m.reports
    m = next
    publish()
    if (changed) setImmediate(images)
  }
  // Only an appearance change can be merged with a poll. Every operator
  // write still compares the exact server revision before being accepted.
  function fromPoll(base: Model, result: Model) {
    if (base === m) return result
    const cutoff = Date.now() - defaults.retention
    return { ...result, config: m.config, audit: m.audit.filter((entry) => entry.at >= cutoff) }
  }
  let newSelection = false
  async function refresh() {
    if (broken || running || control.signal.aborted || (!newSelection && Date.now() < scheduler.due)) return
    running = true
    newSelection = false
    try {
      const before = m
      const next = await scheduler.poll(before, control.signal)
      if (control.signal.aborted) return
      if (lastOperationalEdit > before.revision) {
        scheduler.due = 0
        return
      }
      if (next !== before) store(fromPoll(before, next))
      if (!m.error) {
        const base = m
        const updated = await scheduler.enrich(base, control.signal)
        if (control.signal.aborted) return
        if (lastOperationalEdit <= base.revision && updated !== base) store(fromPoll(base, updated))
        else if (budget.denied)
          store(reduce(m, { type: 'failure', error: 'auth' }, defaults, Date.now()).next)
      }
    } catch {
      if (!broken && !control.signal.aborted) {
        m = { ...m, error: 'server' }
        publish()
      }
    } finally {
      running = false
    }
  }
  function health() {
    const now = Date.now()
    const denied = budget.denied || m.error === 'auth'
    const ok = !broken && !denied && reliable(m, now)
    return {
      ok,
      mode: 'local',
      revision: m.revision,
      source: m.error,
      hasGrant: denied ? false : ok ? true : null,
      freeMiB: Math.floor(freeSpace(directory) / 1048576),
      age: m.last === null || now < m.last ? null : Math.floor((now - m.last) / 1000),
      outbox: 0,
      clock: m.error === 'clock' || (m.last !== null && now < m.last) ? 'warning' : 'unchecked',
      repaired: journal.repaired,
      textOnly: renderError,
    }
  }
  function act(cmd: Command, id: string) {
    const previous = m
    const result = reduce(m, cmd, defaults, Date.now()).next
    if (result.error === 'clock') throw Error('clock')
    allocate(budget, result.config.budget)
    store(result, id)
    if (
      cmd.type === 'configure' &&
      !result.error &&
      result.config.services.some((s) => !previous.config.services.some((old) => old.id === s.id))
    )
      newSelection = true
    if (cmd.type !== 'theme') {
      lastOperationalEdit = m.revision
      if (result.error === 'cold') scheduler.due = 0
    }
  }
  const servers: ReturnType<typeof createServer>[] = []
  async function listen(port: number, profile?: string) {
    const srv = createServer(async (req, res) => {
      try {
        const host = '127.0.0.1:' + port
        if (
          req.headers.host !== host ||
          (req.headers.origin && req.headers.origin !== 'http://' + host) ||
          req.headers['sec-fetch-site'] === 'cross-site'
        )
          return json(res, 403)
        const path = req.url || ''
        const cookie =
          req.headers.cookie
            ?.split('; ')
            .find((x) => x.startsWith('nocloop='))
            ?.slice(8) ?? ''
        let session = sessions.get(cookie)
        if (session && session.until <= Date.now()) {
          sessions.delete(cookie)
          session = undefined
        }
        if (req.method === 'GET') {
          if (path === '/healthz') return json(res, 200, health())
          if (path === '/api/v1/snapshot') return json(res, 200, screen(m, mask, profile))
          if (path === '/api/v1/events') {
            if (clients.size >= 32) return json(res, 503)
            res.writeHead(200, { ...headers, 'Content-Type': 'text/event-stream', Connection: 'keep-alive' })
            res.write('retry: 2000\n\n')
            clients.set(res, profile)
            res.on('close', () => clients.delete(res))
            send(res, profile)
            return
          }
          if (!profile && path === '/api/v1/operator') {
            if (!session) return json(res, 401)
            return json(res, 200, { model: m, csrf: session.csrf, until: session.until })
          }
          const file =
            path === '/'
              ? 'local/index.html'
              : path === '/licenses.txt'
                ? 'licenses.txt'
                : /^\/assets\/[a-zA-Z0-9_.-]+$/.test(path)
                  ? path.slice(1)
                  : ''
          if (!file || !mime[extname(file)]) return json(res, 404)
          const data = readFileSync(resolve('dist-local', file))
          res.writeHead(200, { ...headers, 'Content-Type': mime[extname(file)] })
          return res.end(data)
        }
        if (
          profile ||
          req.method !== 'POST' ||
          req.headers.origin !== 'http://' + host ||
          req.headers['content-type'] !== 'application/json'
        )
          return json(res, 403)
        if (path === '/api/v1/pair') {
          tries = tries.filter((t) => Date.now() - t < 60000)
          if (tries.length >= 5 || sessions.size >= 12) return json(res, 429)
          tries.push(Date.now())
          const { code } = z.strictObject({ code: z.string().regex(/^\d{8}$/) }).parse(await body(req))
          const file = join(directory, 'pair.json')
          if (!existsSync(file)) return json(res, 403)
          const proof = JSON.parse(secret(file))
          if (proof.expires <= Date.now() || !equal(digest(code), proof.hash)) return json(res, 403)
          unlinkSync(file)
          const sid = rand(),
            csrf = rand(),
            until = Date.now() + 900000
          sessions.set(sid, { csrf, until })
          res.setHeader(
            'Set-Cookie',
            'nocloop=' + sid + '; HttpOnly; SameSite=Strict; Path=/api/v1; Max-Age=900',
          )
          return json(res, 200, { csrf, model: m, until })
        }
        if (!session || !equal(session.csrf, String(req.headers['x-csrf-token'] ?? ''))) return json(res, 403)
        if (path === '/api/v1/logout') {
          sessions.delete(cookie)
          res.setHeader('Set-Cookie', 'nocloop=; HttpOnly; SameSite=Strict; Path=/api/v1; Max-Age=0')
          return json(res, 200)
        }
        if (path !== '/api/v1/actions') return json(res, 404)
        const data = z
          .strictObject({ revision: z.int().nonnegative(), id: z.uuid(), command })
          .parse(await body(req, 2 * 1024 * 1024))
        if (sessions.get(cookie) !== session || session.until <= Date.now()) return json(res, 403)
        if (journal.state.commands.includes(data.id)) return json(res, 200, { model: m })
        if (data.revision !== m.revision) return json(res, 409)
        act(data.command, data.id)
        return json(res, 200, { model: m })
      } catch {
        if (!res.headersSent) json(res, broken ? 507 : 400)
        else res.destroy()
      }
    })
    servers.push(srv)
    await new Promise<void>((ok, reject) =>
      srv.once('error', reject).listen(port, options.container ? '0.0.0.0' : '127.0.0.1', () => ok()),
    )
    const addr = srv.address()
    if (typeof addr === 'object' && addr) port = addr.port
    return port
  }
  let port: number
  try {
    port = await listen(options.port)
    for (const display of options.displays ?? []) await listen(display.port, display.profile)
  } catch (e) {
    for (const server of servers) server.close()
    journal.close()
    throw e
  }
  const heart = setInterval(() => {
    for (const [res] of clients)
      if (!res.write('event: heartbeat\ndata: ' + m.revision + '\n\n') && res.writableLength > 2097152)
        res.destroy()
    for (const [key, s] of sessions) if (s.until <= Date.now()) sessions.delete(key)
  }, viewerTiming.heartbeatMs)
  const timer = setInterval(() => void refresh(), 1000)
  images()
  void refresh()
  return {
    port,
    health,
    async close() {
      control.abort()
      clearInterval(timer)
      clearInterval(heart)
      sessions.clear()
      for (const res of clients.keys()) res.end()
      for (const server of servers) {
        server.closeAllConnections()
        server.close()
      }
      journal.close()
    },
  }
}
