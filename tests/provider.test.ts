import test from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizeMonitor,
  normalizeIncident,
  UptimeRobot,
  allocate,
  quota,
  SourceError,
} from '../packages/core/provider.ts'
import { Scheduler } from '../packages/core/scheduler.ts'
import { empty, select, mapping, queue, health } from '../packages/core/engine.ts'

const key = 'TEST-ONLY-KEY'
const base = 'https://api.uptimerobot.com/v3/'
const mon = {
  id: 1,
  friendlyName: 'Payments',
  status: 'DOWN',
  interval: 300,
  apiKey: 'CANARY',
  url: 'https://example.invalid/?CANARY',
  requestHeaders: ['CANARY'],
}
const raw = {
  id: '999999999999999990',
  status: 'open',
  monitor: { id: 1 },
  startedAt: '2026-01-14T09:00:10Z',
  resolvedAt: null,
  cause: 503,
  type: 'Downtime',
  rootCause: { requestBody: 'CANARY' },
}
const list = (...data: unknown[]) => ({ data, nextLink: null })
const page = (nextLink: unknown, ...data: unknown[]) => ({ data, nextLink })
const start = Date.parse('2026-01-14T09:01:00Z')
function harness(...responses: unknown[]) {
  let time = start
  const calls: string[] = []
  const http: typeof fetch = async (url, options) => {
    assert.equal(options?.method, 'GET')
    assert.equal(options?.redirect, 'error')
    assert.equal(options?.credentials, 'omit')
    assert.equal(options?.cache, 'no-store')
    assert.equal(options?.referrerPolicy, 'no-referrer')
    assert.equal(new Headers(options?.headers).get('Authorization'), 'Bearer ' + key)
    assert.ok(String(url).startsWith(base) && !String(url).includes(key))
    calls.push(String(url))
    if (!responses.length) throw Error('empty')
    const r = responses.shift()
    if (r instanceof Error) throw r
    return r instanceof Response ? r : Response.json(r)
  }
  const api = new UptimeRobot(
    key,
    quota(),
    http,
    () => time,
    () => 0,
  )
  const scheduler = new Scheduler(
    api,
    () => api.remaining(),
    () => time,
    () => 0,
  )
  const m = empty()
  m.config = select(m, [mapping(normalizeMonitor(mon), 'en')])
  const signal = new AbortController().signal
  return {
    advance: (n = 60000) => {
      time += n
    },
    clock: () => time,
    api,
    calls,
    scheduler,
    m,
    signal,
    ctx: { signal, deadline: start + 600000 },
  }
}
test('pagination, empty middle page, replay, explicit detail, only two steady calls', async () => {
  const up = { ...mon, status: 'UP' }
  const h = harness(
    page('?cursor=10'),
    list(raw, raw),
    page('?cursor=11'),
    list(mon),
    list(mon),
    list(raw),
    list(up),
    list(),
    {
      id: raw.id,
      status: 'resolved',
      resolvedAt: '2026-01-14T09:02:30Z',
      startedAt: raw.startedAt,
      rootCause: 'CANARY',
    },
  )
  const a = await h.scheduler.poll(h.m, h.signal)
  assert.equal(a.error, null)
  assert.equal(queue(a).all.length, 1)
  assert.equal(h.calls.length, 4)
  assert.ok(!JSON.stringify(a).includes('CANARY'))
  h.advance()
  const b = await h.scheduler.poll(a, h.signal)
  assert.equal(h.calls.length, 6)
  assert.equal(b.reports.length, 1)
  h.advance()
  const c = await h.scheduler.poll(b, h.signal)
  assert.equal(queue(c).all.length, 0)
  assert.equal(c.reports.length, 2)
  assert.equal(health(c, c.config.services[0], h.clock()), 'neutral')
  assert.equal(h.calls[8], base + 'incidents/' + raw.id)
})
test('untrusted cursor, schema drift and mixed pages fail closed', async () => {
  for (const bad of [
    'https://example.invalid/v3/monitors?cursor=2',
    '/v3/user/me?cursor=2',
    '?cursor=bad',
    '?cursor=2&extra=1',
    '?cursor=1&cursor=1',
    '?cursor=1#x',
    '',
  ]) {
    const h = harness(page(bad, mon))
    assert.equal((await h.scheduler.poll(h.m, h.signal)).error, 'format')
    assert.equal(h.calls.length, 1)
  }
  for (const [a, b, c, expected] of [
    [page('?cursor=1'), list(), page('?cursor=1'), 'format'],
    [list(mon, { ...mon, status: 'UP' }), list(), null, 'conflict'],
    [list(), list(), null, 'partial'],
    [list(mon), list({ ...raw, startedAt: 'yesterday' }), null, 'format'],
    [list(mon), list({ ...raw, monitor: null }), null, 'format'],
    [list(mon), list({ ...raw, resolvedAt: '2026-01-01T00:00:00Z' }), null, 'format'],
    [new Response('<html>'), null, null, 'format'],
    [new Response('x'.repeat(4194305)), null, null, 'format'],
    [new Error('TLS'), null, null, 'network'],
    [new Response(null, { status: 503 }), null, null, 'server'],
  ]) {
    const h = harness(a, b, c)
    assert.equal((await h.scheduler.poll(h.m, h.signal)).error, expected)
  }
})
test('bounded quotas, server deadlines and denial', async () => {
  for (const code of [401, 403]) {
    const h = harness(new Response(null, { status: code }))
    assert.equal((await h.scheduler.poll(h.m, h.signal)).error, 'auth')
    h.advance()
    await h.scheduler.poll(h.m, h.signal, true)
    assert.equal(h.calls.length, 1)
  }
  for (const seconds of [0, 90]) {
    const h = harness(
      new Response(null, { status: 429, headers: seconds ? { 'Retry-After': String(seconds) } : {} }),
      list(mon),
      list(),
    )
    const m = await h.scheduler.poll(h.m, h.signal)
    assert.equal(m.retry, start + (seconds || 60) * 1000)
    h.advance(59000)
    await h.scheduler.poll(m, h.signal, true)
    assert.equal(h.calls.length, 1)
  }
  const h = harness(...Array(9).fill(list(mon)))
  for (let i = 0; i < 8; i++) await h.api.listMonitors(null, h.ctx)
  await assert.rejects(h.api.listMonitors(null, h.ctx), SourceError)
  assert.equal(h.calls.length, 8)
  h.advance()
  await h.api.listMonitors(null, h.ctx)
  assert.equal(h.calls.length, 9)
})
test('slow durable reservation starts the sliding window at dispatch, with a conservative restart', async () => {
  let time = start,
    saved = quota(),
    calls = 0
  const q = quota()
  allocate(q, 1)
  const api = new UptimeRobot(
    key,
    q,
    async () => {
      calls++
      return Response.json(list(mon))
    },
    () => time,
    () => 0,
    async () => {
      saved = structuredClone(q)
      time += 2000
    },
  )
  const ctx = { signal: new AbortController().signal, deadline: start + 45000 }
  await api.listMonitors(null, ctx)
  assert.deepEqual(saved.calls, [ctx.deadline])
  time = start + 60000
  assert.equal(api.remaining(), 0)
  time += 2000
  assert.equal(api.remaining(), 1)
  assert.equal(calls, 1)
  allocate(q, 8)
  assert.equal(api.remaining(), 8)
  q.providerLimit = 3
  allocate(q, 6)
  assert.equal(api.remaining(), 3)
})
test('a 401 during history or charts immediately stops the account without losing an open incident', async () => {
  for (const history of [true, false]) {
    const h = harness(list(mon), list(raw), ...(history ? [] : [list()]), new Response(null, { status: 401 }))
    const m = await h.scheduler.poll(h.m, h.signal)
    assert.equal(m.error, null)
    assert.equal(queue(m).all.length, 1)
    const next = await h.scheduler.enrich(m, h.signal)
    assert.equal(next.error, 'auth')
    assert.equal(next.remaining, 0)
    assert.equal(next.retry, null)
    assert.equal(h.scheduler.due, Infinity)
    assert.equal(queue(next).all.length, 1)
    const before = h.calls.length
    h.advance(3600000)
    await h.scheduler.poll(next, h.signal)
    assert.equal(h.calls.length, before)
  }
  const limited = harness(list(mon), list(raw), new Response(null, { status: 403 }))
  const model = await limited.scheduler.poll(limited.m, limited.signal)
  const next = await limited.scheduler.enrich(model, limited.signal)
  assert.equal(next.error, null)
  assert.equal(next.optional, 'auth')
  assert.ok(Number.isFinite(limited.scheduler.due))
})
test('optional history 403 is isolated, while 401 stops the account', async () => {
  const h = harness(new Response(null, { status: 403 }), list(mon), new Response(null, { status: 401 }))
  await assert.rejects(h.api.listIncidents({ after: start }, null, h.ctx), { code: 'auth' })
  assert.equal((await h.api.listMonitors(null, h.ctx)).data.length, 1)
  await assert.rejects(h.api.readStats({ id: '1', from: 0, to: 50 }, h.ctx), { code: 'auth' })
  await assert.rejects(h.api.listMonitors(null, h.ctx), { code: 'auth' })
  assert.equal(h.calls.length, 3)
})
test('optional stats denial does not revoke critical API. 64-bit identifiers stay exact', async () => {
  const h = harness(
    new Response(null, { status: 403 }),
    new Response('{"data":[{"id":9999999999999999999,"status":2}],"nextLink":null}'),
  )
  await assert.rejects(h.api.readStats({ id: '1', from: 0, to: 50 }, h.ctx), SourceError)
  const row = (await h.api.listMonitors(null, h.ctx)).data[0]
  assert.equal(row.id, '9999999999999999999')
  assert.equal(row.state, 'UNKNOWN')
  assert.equal(normalizeIncident({ ...raw, cause: 'ConfigError' }).kind, 'config')
  assert.equal(normalizeIncident({ ...raw, cause: null }).kind, 'unknown')
  assert.equal(normalizeIncident({ ...raw, type: 'SlowResponse' }).kind, 'other')
})
test('lost detail and partial sync preserve an open incident, retry resumes within budget', async () => {
  const h = harness(
    list(mon),
    list(raw),
    list({ ...mon, status: 'UP' }),
    list(),
    new Response(null, { status: 500 }),
  )
  const a = await h.scheduler.poll(h.m, h.signal)
  h.advance()
  const b = await h.scheduler.poll(a, h.signal)
  assert.equal(b.error, 'server')
  assert.equal(queue(b).all.length, 1)
  const p = harness(page('?cursor=2'), list(), list(mon))
  p.api.budget.limit = 2
  const c = await p.scheduler.poll(p.m, p.signal)
  assert.equal(c.error, 'rate')
  p.advance()
  assert.equal((await p.scheduler.poll(c, p.signal)).error, null)
})
test('fifty simultaneous recoveries survive quota windows and require fresh lists plus unique details', async () => {
  const many = Array.from({ length: 50 }, (_, i) => ({ ...mon, id: i + 1 }))
  const events = many.map((v) => ({ ...raw, id: 'event-' + v.id, monitor: { id: v.id } }))
  const h = harness(list(...many), list(...events))
  h.m.config = select(
    empty(),
    many.map((v) => mapping(normalizeMonitor(v), 'en')),
  )
  let state = await h.scheduler.poll(h.m, h.signal)
  assert.equal(queue(state).all.length, 50)
  const repeats = new Set<string>()
  let pages = 0
  const provider = new UptimeRobot(
    key,
    quota(),
    async (url) => {
      const path = new URL(String(url)).pathname
      if (path === '/v3/monitors') {
        pages++
        return Response.json(list(...many.map((v) => ({ ...v, status: 'UP' }))))
      }
      if (path === '/v3/incidents') return Response.json(list())
      const d = events.find((v) => path.endsWith('/' + v.id))!
      assert.ok(!repeats.has(d.id))
      repeats.add(d.id)
      return Response.json({ ...d, status: 'Resolved', resolvedAt: new Date(start + 5000).toISOString() })
    },
    h.clock,
    () => 0,
  )
  const scheduler = new Scheduler(
    provider,
    () => provider.remaining(),
    h.clock,
    () => 0,
  )
  for (let n = 0; n < 10; n++) {
    h.advance()
    state = await scheduler.poll(state, h.signal)
    if (!state.error) break
    assert.equal(state.error, 'rate')
    assert.equal(queue(state).all.length, 50)
    assert.equal(state.reports.length, 50)
  }
  assert.equal(state.error, null)
  assert.equal(queue(state).all.length, 0)
  assert.equal(state.reports.length, 100)
  assert.equal(repeats.size, 50)
  assert.ok(pages > 1)
  assert.equal(health(state, state.config.services[0], h.clock()), 'neutral')
})
test('live envelope variants require exact path and unambiguous end', async () => {
  const h = harness(page(base + 'monitors/?limit=100&cursor=1'), { data: [] }, { data: [mon] })
  assert.equal((await h.scheduler.poll(h.m, h.signal)).error, null)
  for (const obj of [{ data: Array(100).fill(mon) }, { data: [mon], next_cursor: '1' }]) {
    const q = harness(obj)
    assert.equal((await q.scheduler.poll(q.m, q.signal)).error, 'format')
  }
})
test('rate headers can reduce budget, expired request and a preflight failure stay unavailable', async () => {
  const h = harness(
    Response.json(list(mon), {
      headers: { 'X-RateLimit-Limit': '3', 'X-RateLimit-Remaining': '1', 'X-RateLimit-Reset': '60' },
    }),
    list(raw),
  )
  const first = await h.scheduler.poll(h.m, h.signal)
  assert.equal(first.remaining, 0)
  assert.equal(h.api.budget.limit, 3)
  h.advance()
  assert.equal(h.api.remaining(), 3)
  await assert.rejects(h.api.listMonitors(null, { ...h.ctx, deadline: start }), { code: 'timeout' })
  const network = harness(new TypeError('Fetch failed'))
  const next = await network.scheduler.poll(network.m, network.signal)
  assert.equal(next.error, 'network')
  assert.equal(next.retry, start + 5000)
})
test('unreadable redirects, field drift, malformed timestamps and empty statistics', async () => {
  const bad = harness(Response.redirect('https://example.invalid/blocked'))
  assert.equal((await bad.scheduler.poll(bad.m, bad.signal)).error, 'format')
  for (const entry of [
    { ...raw, id: '../health' },
    { ...raw, resolvedAt: 'bad' },
    { ...raw, startedAt: '2026-03-29T02:00:00' },
    { ...raw, status: 2 },
    { ...raw, duration: -1 },
  ])
    assert.throws(() => normalizeIncident(entry), SourceError)
  const h = harness({ uptime: null }, { data_points: 0, summary: { avg: 0 } })
  const stats = await h.api.readStats({ id: '1', from: 0, to: 10 }, h.ctx)
  assert.equal(stats.average, null)
  assert.equal(stats.uptime, null)
  await assert.rejects(h.api.readStats({ id: '../secret', from: 0, to: 10 }, h.ctx), SourceError)
})
test('a hanging body respects cancellation and does not produce a partial success', async () => {
  const c = new AbortController()
  const api = new UptimeRobot(
    key,
    quota(),
    async (_, init) =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode('{"data":['))
            init?.signal?.addEventListener('abort', () => controller.error(Error('cancelled')))
          },
        }),
      ),
  )
  const read = api.listMonitors(null, { deadline: Date.now() + 1000, signal: c.signal })
  c.abort()
  await assert.rejects(read, { code: 'timeout' })
})

test('provider duration and response samples never certify a successful probe', async () => {
  const { trace } = await import('../packages/core/series.ts')
  const duration = normalizeMonitor({
    ...mon,
    status: 'UP',
    currentStateDuration: 34353,
    lastCheckAt: new Date(start).toISOString(),
  })
  assert.equal(duration.stateSeconds, 34353)
  assert.equal(duration.observed, null)
  assert.equal(duration.success, null)
  for (const currentStateDuration of [-1, 0.2, true, '38', Number.MAX_SAFE_INTEGER])
    assert.equal(normalizeMonitor({ ...mon, currentStateDuration }).stateSeconds, undefined)
  const from = start - 86400000
  const time_series = Array.from({ length: 288 }, (_, i) => ({
    timestamp: new Date(from + i * 300000).toISOString(),
    value: 45 + i,
  })).filter((_, i) => i < 101 || i > 117)
  const h = harness(
    { uptime: 99.57, total_downtime_seconds: 371, incident_count: 1 },
    { summary: { min: 45, max: 332, avg: 192.3 }, data_points: 271, time_series: time_series.reverse() },
  )
  const stats = await h.api.readStats({ id: '1', from, to: start }, h.ctx)
  assert.equal(stats.points.length, 271)
  assert.equal(stats.points[0][0], from)
  assert.equal(stats.points.at(-1)?.[0], start - 300000)
  assert.equal(stats.count, 271)
  assert.equal(stats.uptime, 99.57)
  assert.equal(stats.downtime, 371)
  assert.equal(stats.incidents, 1)
  assert.equal(stats.average, 192.3)
  assert.equal(stats.min, 45)
  assert.equal(stats.max, 332)
  assert.deepEqual(
    trace(stats, 300).segments.map((s) => s.length),
    [101, 170],
  )
  assert.equal(trace(stats, 300, start - 3600000).readings.length, 12)
  assert.equal(trace(stats, 300).hasGap, true)
  assert.equal(trace(stats, 300, start - 3600000).hasGap, false)
  assert.equal(trace({ ...stats, points: stats.points.slice(-96) }, 300).hasGap, true)
  assert.equal(new URL(h.calls[1]).searchParams.get('includeTimeSeries'), 'true')
  const sparse = harness({
    data_points: 3,
    time_series: [{ timestamp: new Date(from - 1).toISOString(), value: 9 }],
  })
  await assert.rejects(sparse.api.readResponse({ id: '1', from, to: start }, sparse.ctx), { code: 'format' })
})
test('long fractional statistics stay numeric while duplicate keys and strings stay invalid', async () => {
  const q = { id: '1', from: start - 86400000, to: start }
  const value = 96.60144927536231
  const h = harness(
    { uptime: 99.78703703703704 },
    {
      summary: { avg: value },
      data_points: 1,
      time_series: [{ timestamp: new Date(start).toISOString(), value }],
    },
    { summary: { avg: String(value) }, data_points: 1 },
    new Response('{"uptime":0,"uptime":100}'),
  )
  const stats = await h.api.readStats(q, h.ctx)
  assert.equal(stats.average, value)
  assert.equal(stats.points[0][1], value)
  assert.equal(stats.uptime, 99.78703703703704)
  await assert.rejects(h.api.readResponse(q, h.ctx), { code: 'format' })
  await assert.rejects(h.api.readUptime(q, h.ctx), { code: 'format' })
})
test('high-frequency traces keep both ends, isolated peaks and gaps within a fixed storage budget', async () => {
  const { chartPointLimit } = await import('../packages/contracts/model.ts')
  const { boundedSeries, trace } = await import('../packages/core/series.ts')
  const input: Array<[number, number | null]> = Array.from({ length: 1440 }, (_, i) => [
    i * 60000,
    i === 650 ? 500 : i === 751 ? null : 30,
  ])
  const points = boundedSeries(input, 0, 86400000)
  assert.ok(points.length <= chartPointLimit)
  assert.deepEqual(points.at(0), input[0])
  assert.deepEqual(points.at(-1), input.at(-1))
  assert.ok(points.some((p) => p[1] === 500))
  assert.ok(points.some((p) => p[1] === null))
  assert.ok(points.every((p, i) => !i || points[i - 1][0] <= p[0]))
  const stats = { id: '1', from: 0, to: 86400000, count: input.length, points, uptime: null, average: 30 }
  assert.equal(trace(stats, 60).segments.length, 2)
  const missing = input.filter((_, n) => n < 345 || n > 350)
  const reduced = boundedSeries(missing, 0, stats.to)
  assert.ok(reduced.length <= chartPointLimit)
  assert.equal(trace({ ...stats, points: reduced }, 60).segments.length, 3)
  const fragmented = input.filter((_, n) => n % 4)
  assert.ok(boundedSeries(fragmented, 0, stats.to).length <= chartPointLimit)
})
test('four charts on the first spare budget, matching uptime windows on the second and no extra calls on the third', async () => {
  const many = Array.from({ length: 4 }, (_, i) => ({
    ...mon,
    id: i + 1,
    status: 'UP',
    currentStateDuration: 500,
  }))
  const h = harness(
    list(...many),
    list(),
    list(),
    ...many.map((_, i) => ({
      data_points: 1,
      summary: { avg: 40 + i },
      time_series: [{ timestamp: new Date(start - 5000).toISOString(), value: 40 + i }],
    })),
    list(...many),
    list(),
    ...many.map(() => ({ uptime: 99.99, incident_count: 1, total_downtime_seconds: 9 })),
    list(...many),
    list(),
  )
  h.m.config = select(
    empty(),
    many.map((v) => mapping(normalizeMonitor(v), 'en')),
  )
  const first = await h.scheduler.enrich(await h.scheduler.poll(h.m, h.signal), h.signal)
  assert.equal(h.calls.length, 7)
  assert.equal(first.remaining, 1)
  assert.deepEqual(
    first.stats.map((s) => s.average),
    [40, 41, 42, 43],
  )
  assert.ok(first.stats.every((s) => s.pendingUptime && s.uptime === null))
  assert.equal(health(first, first.config.services[0], start), 'neutral')
  h.advance()
  const second = await h.scheduler.enrich(await h.scheduler.poll(first, h.signal), h.signal)
  assert.equal(h.calls.length, 13)
  assert.ok(second.stats.every((s) => !s.pendingUptime && s.uptime === 99.99))
  for (let i = 0; i < 4; i++) {
    const response = new URL(h.calls[3 + i]),
      uptime = new URL(h.calls[9 + i])
    assert.ok(response.pathname.endsWith('/' + (i + 1) + '/stats/response-time'))
    assert.ok(uptime.pathname.endsWith('/' + (i + 1) + '/stats/uptime'))
    for (const k of ['from', 'to']) assert.equal(response.searchParams.get(k), uptime.searchParams.get(k))
  }
  h.advance()
  const third = await h.scheduler.enrich(await h.scheduler.poll(second, h.signal), h.signal)
  assert.equal(third.error, null)
  assert.equal(h.calls.length, 15)
})
