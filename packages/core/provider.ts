import JSONbig from 'json-bigint'
import { z } from 'zod'
import { uniqueJSON } from '../contracts/json.ts'
import { boundedSeries } from './series.ts'
import {
  id,
  label,
  status,
  statsSchema,
  type Context,
  type Fault,
  type MonitoringProviderV1,
  type Observation,
  type Outage,
  type Page,
  type Query,
  type Stats,
} from '../contracts/model.ts'

const root = 'https://api.uptimerobot.com/v3/'
const json = JSONbig({ strict: true, storeAsString: true })
export const credential = z
  .string()
  .trim()
  .min(8)
  .max(512)
  .regex(/^[!-~]+$/)
export class SourceError extends Error {
  constructor(
    readonly code: Fault,
    readonly until?: number,
  ) {
    super(code)
  }
}
export class AccountDenied extends SourceError {
  constructor() {
    super('auth')
  }
}
export const category = (e: unknown) => (e instanceof SourceError ? e.code : 'network')
function invalid(): never {
  throw new SourceError('format')
}
function record(x: unknown): Record<string, unknown> {
  return x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : invalid()
}
const identifier = (x: unknown) => {
  const s = typeof x === 'number' && Number.isSafeInteger(x) ? String(x) : x
  return id.safeParse(s).success ? String(s) : invalid()
}
function numeric(x: unknown) {
  const s = identifier(x)
  return /^\d+$/.test(s) ? s : invalid()
}
const iso = (n: number) => new Date(n).toISOString()
const timestamp = z.iso.datetime({ offset: true })
function instant(x: unknown) {
  if (!timestamp.safeParse(x).success) return invalid()
  const n = Date.parse(String(x))
  if (!Number.isSafeInteger(n) || n < 0) return invalid()
  return n
}
export function normalizeMonitor(x: unknown): Observation {
  const v = record(x),
    key = numeric(v.id)
  const name = label.safeParse(v.friendlyName)
  const interval = z.int().positive().max(86400).safeParse(v.interval)
  const duration = z.int().nonnegative().max(3155760000).safeParse(v.currentStateDuration)
  // The public v3 list schema does not attest a successful probe timestamp.
  return {
    id: key,
    name: name.success ? name.data : '#' + key.slice(0, 20),
    state: status.catch('UNKNOWN').parse(v.status),
    ...(duration.success ? { stateSeconds: duration.data } : {}),
    interval: interval.success ? interval.data : null,
    observed: null,
    success: null,
    latency: null,
  }
}
export function normalizeIncident(x: unknown, known?: Outage): Outage {
  const v = record(x),
    key = identifier(v.id),
    start = instant(v.startedAt)
  const monitor = known && v.monitor === undefined ? known.monitor : numeric(record(v.monitor).id)
  if (known && (key !== known.id || known.start !== start || monitor !== known.monitor)) return invalid()
  const end = v.resolvedAt === null ? null : instant(v.resolvedAt)
  if (
    (end !== null && end <= start) ||
    (v.duration != null && (typeof v.duration !== 'number' || v.duration < 0))
  )
    return invalid()
  const state = String(v.status).toLowerCase()
  if (end === null ? !['open', 'ongoing'].includes(state) : !['resolved', 'closed'].includes(state))
    return invalid()
  const type = String(v.type).toLowerCase()
  const cause = String(v.cause)
  const config =
    /config/i.test(cause) || (typeof v.reason === 'string' && /config(uration)?[ _-]?error/i.test(v.reason))
  const eligible = /^(?:[45]\d\d|Timeout|DNS|AssertionFailed|InvalidJSON)$/i.test(cause)
  const kind = config
    ? 'config'
    : known && v.type === undefined
      ? known.kind
      : type === 'downtime'
        ? eligible
          ? 'downtime'
          : 'unknown'
        : ['slowresponse', 'visualchange'].includes(type)
          ? 'other'
          : 'unknown'
  return { id: key, monitor, start, end, kind }
}
function cursor(raw: unknown, url: URL, monitor: boolean) {
  if (raw === null) return null
  if (typeof raw !== 'string' || raw.length > 2048) return invalid()
  let u: URL
  try {
    u = new URL(raw, url)
  } catch {
    return invalid()
  }
  if (
    u.origin !== url.origin ||
    (u.pathname !== url.pathname && u.pathname !== url.pathname + '/') ||
    u.hash ||
    u.username ||
    u.password
  )
    return invalid()
  for (const [k, v] of u.searchParams) {
    if (u.searchParams.getAll(k).length !== 1 || (k !== 'cursor' && url.searchParams.get(k) !== v))
      return invalid()
  }
  const c = u.searchParams.get('cursor')
  if (!c || !(monitor ? /^\d{1,32}$/ : /^[a-zA-Z0-9_-]{1,512}$/).test(c)) return invalid()
  return c
}
async function bounded(response: Response, statistics: boolean) {
  const reader = response.body?.getReader()
  if (!reader) return invalid()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0,
    body = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > 4 * 1024 * 1024) {
      await reader.cancel()
      return invalid()
    }
    body += decoder.decode(value, { stream: true })
  }
  try {
    // Keep large IDs lossless on list and incident routes. Statistics are
    // numeric, including fractional means that can exceed 15 characters.
    const text = body + decoder.decode()
    return statistics ? uniqueJSON(text) : (json.parse(text) as unknown)
  } catch {
    return invalid()
  }
}
export const quotaSchema = z.strictObject({
  calls: z.array(z.int().nonnegative()).max(8),
  until: z.int().nonnegative(),
  limit: z.int().min(1).max(8),
  providerLimit: z.int().min(1).max(8).optional(),
  denied: z.boolean(),
})
export type Quota = z.infer<typeof quotaSchema>
export function quota(): Quota {
  return { calls: [], until: 0, limit: 8, providerLimit: 8, denied: false }
}
export function allocate(q: Quota, allowed: number) {
  if (!Number.isInteger(allowed) || allowed < 1 || allowed > 8) throw new SourceError('format')
  // Snapshots prior to the split may contain a lower limit reported by the provider.
  q.providerLimit ??= q.limit
  q.limit = Math.min(q.providerLimit, allowed)
}
export class UptimeRobot implements MonitoringProviderV1 {
  capabilities = { version: 1 as const, incidents: true, stats: true }
  constructor(
    private token: string,
    readonly budget: Quota = quota(),
    private http: typeof fetch = globalThis.fetch.bind(globalThis),
    private clock = Date.now,
    private jitter = Math.random,
    private before?: () => Promise<void>,
  ) {
    if (!credential.safeParse(token).success) throw new SourceError('auth')
  }
  remaining() {
    const now = this.clock()
    this.budget.calls = this.budget.calls.filter((t) => now - t < 60000)
    return this.budget.denied || now < this.budget.until
      ? 0
      : Math.max(0, this.budget.limit - this.budget.calls.length)
  }
  private async read(url: URL, ctx: Context, optional = false) {
    const now = this.clock(),
      q = this.budget
    if (q.denied) throw new AccountDenied()
    if (!this.remaining())
      throw new SourceError(
        'rate',
        Math.max(q.until, q.calls.length >= q.limit ? q.calls[q.calls.length - q.limit] + 60000 : now),
      )
    if (ctx.deadline <= now || ctx.signal.aborted) throw new SourceError('timeout')
    if (this.before) {
      // Persist the latest possible dispatch time. A crash may cost one slot,
      // but even a slow flush cannot let another leader reuse it too soon.
      q.calls.push(ctx.deadline)
      try {
        await this.before()
      } finally {
        q.calls[q.calls.length - 1] = this.clock()
        q.calls.sort((a, b) => a - b)
      }
    } else q.calls.push(now)
    if (ctx.deadline <= this.clock() || ctx.signal.aborted) throw new SourceError('timeout')
    const timeout = AbortSignal.timeout(Math.max(1, Math.min(8000, ctx.deadline - this.clock())))
    const signal = AbortSignal.any([ctx.signal, timeout])
    try {
      const res = await this.http(url.href, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal,
        headers: { Authorization: 'Bearer ' + this.token, Accept: 'application/json' },
      })
      const header = (name: string) => {
        const v = res.headers.get(name)
        return v && /^\d{1,10}$/.test(v) ? Number(v) : null
      }
      const limit = header('X-RateLimit-Limit'),
        left = header('X-RateLimit-Remaining'),
        reset = header('X-RateLimit-Reset'),
        retry = header('Retry-After')
      if (limit) {
        q.providerLimit = Math.min(8, limit)
        q.limit = Math.min(q.limit, q.providerLimit)
      }
      // A readable balance may reflect other clients. Reserve consumed slots until reset.
      if (left !== null && left > 0) {
        const reserve = Math.max(0, q.limit - q.calls.length - left)
        const until = this.clock() + Math.max(reset ?? 60, 1) * 1000
        for (let i = 0; i < reserve; i++) q.calls.push(until - 60000)
        q.calls.sort((a, b) => a - b)
      }
      if (left === 0 || res.status === 429) {
        q.until =
          this.clock() +
          Math.max(reset ?? 0, retry ?? 0, !reset && !retry ? 60 : 1) * 1000 +
          Math.floor(this.jitter() * 1000)
      }
      if (!res.ok) {
        await res.body?.cancel()
        if (res.status === 429) throw new SourceError('rate', q.until)
        if ([401, 403].includes(res.status)) {
          if (!optional || res.status === 401) {
            q.denied = true
            throw new AccountDenied()
          }
          throw new SourceError('auth')
        }
        throw new SourceError(res.status >= 500 ? 'server' : 'format')
      }
      if (res.redirected || (res.url && new URL(res.url).origin !== url.origin)) return invalid()
      return await bounded(res, url.pathname.includes('/stats/'))
    } catch (e) {
      if (e instanceof SourceError) throw e
      throw new SourceError(signal.aborted ? 'timeout' : 'network')
    }
  }
  private async list<T>(
    path: 'monitors' | 'incidents',
    query: Query | null,
    page: string | null,
    ctx: Context,
    parse: (x: unknown) => T,
  ): Promise<Page<T>> {
    const u = new URL(path, root)
    u.searchParams.set('limit', '100')
    if (query)
      if ('status' in query) u.searchParams.set('status', 'open')
      else u.searchParams.set('started_after', iso(query.after))
    if (page !== null) {
      if (!(path === 'monitors' ? /^\d{1,32}$/ : /^[a-zA-Z0-9_-]{1,512}$/).test(page)) return invalid()
      u.searchParams.set('cursor', page)
    }
    const r = record(await this.read(u, ctx, !!query && 'after' in query))
    if (!Array.isArray(r.data) || r.data.length > 200) return invalid()
    // Observed v3 omits nextLink on a short final page. Reject ambiguous full pages and schema drift.
    const terminal = !('nextLink' in r) && Object.keys(r).length === 1 && r.data.length < 100
    const next = terminal ? null : cursor(r.nextLink, u, path === 'monitors')
    return {
      data: r.data.map((x) => parse(x)),
      received: this.clock(),
      cursor: next,
      complete: next === null,
    }
  }
  listMonitors(page: string | null, ctx: Context) {
    return this.list('monitors', null, page, ctx, normalizeMonitor)
  }
  listIncidents(q: Query, page: string | null, ctx: Context) {
    return this.list('incidents', q, page, ctx, normalizeIncident)
  }
  async getIncident(known: Outage, ctx: Context) {
    return normalizeIncident(await this.read(new URL('incidents/' + identifier(known.id), root), ctx), known)
  }
  private async metrics(
    q: { id: string; from: number; to: number },
    ctx: Context,
    path: 'uptime' | 'response-time',
  ) {
    if (q.to <= q.from || q.to - q.from > 90 * 86400000) return invalid()
    const u = new URL('monitors/' + numeric(q.id) + '/stats/' + path, root)
    u.searchParams.set('from', iso(q.from))
    u.searchParams.set('to', iso(q.to))
    if (path === 'response-time') u.searchParams.set('includeTimeSeries', 'true')
    return record(await this.read(u, ctx, true))
  }
  async readUptime(q: { id: string; from: number; to: number }, ctx: Context) {
    const a = await this.metrics(q, ctx, 'uptime')
    const empty = a.data_points === 0 || a.uptime == null
    const parsed = statsSchema.pick({ uptime: true, downtime: true, incidents: true }).safeParse({
      uptime: empty ? null : a.uptime,
      downtime: empty ? null : (a.total_downtime_seconds ?? null),
      incidents: empty ? null : (a.incident_count ?? null),
    })
    if (!parsed.success || (parsed.data.downtime ?? 0) > (q.to - q.from) / 1000 + 1) return invalid()
    return parsed.data
  }
  async readResponse(q: { id: string; from: number; to: number }, ctx: Context): Promise<Stats> {
    const b = await this.metrics(q, ctx, 'response-time')
    const count = b.data_points ?? 0
    if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) return invalid()
    const summary = count && b.summary ? record(b.summary) : {}
    const points: Stats['points'] = []
    if (count && b.time_series != null) {
      if (!Array.isArray(b.time_series) || b.time_series.length > 100000) return invalid()
      for (const row of b.time_series) {
        const { timestamp, value } = record(row)
        const t = instant(timestamp)
        if (
          t < q.from ||
          t > q.to ||
          (value !== null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0))
        )
          return invalid()
        points.push([t, value])
      }
    }
    const parsed = statsSchema.safeParse({
      id: q.id,
      from: q.from,
      to: q.to,
      uptime: null,
      pendingUptime: true,
      count,
      average: summary.avg ?? null,
      min: summary.min ?? null,
      max: summary.max ?? null,
      points: boundedSeries(points, q.from, q.to),
    })
    if (!parsed.success) return invalid()
    return parsed.data
  }
  async readStats(q: { id: string; from: number; to: number }, ctx: Context): Promise<Stats> {
    const uptime = await this.readUptime(q, ctx)
    return { ...(await this.readResponse(q, ctx)), ...uptime, pendingUptime: false }
  }
}
