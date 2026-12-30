import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { listen } from '../apps/mcp/relay.ts'
import { replay } from '../fixtures/scenario.ts'
import { displayScope, readDisplay } from '../packages/core/mcp.ts'
import { active, defaults, queue } from '../packages/core/engine.ts'
import { tools, toolRequest, toolNames } from '../packages/contracts/mcp.ts'

test('only active services appear, with stable numbers and no user-controlled text', () => {
  const { m, now } = replay(25)
  const lead = queue(m).lead
  const profile = active(m)
  profile.scope = [lead.monitor]
  const marker = 'PRIVATE-MCP-CANARY'
  const row = m.config.services.find((s) => s.id === lead.monitor)!
  Object.assign(row, {
    alias: marker,
    site: marker,
    owner: marker,
    next: marker,
    contact: marker,
    contract: marker,
  })
  m.observations.find((o) => o.id === lead.monitor)!.name = marker
  profile.name = marker
  for (const name of toolNames) {
    const data = readDisplay(m, name, now)
    assert(data)
    assert.equal(data.sharedServices, 1)
    assert.ok(!JSON.stringify(data).includes(marker))
    assert.ok(!tools[name].output.safeParse({ ...data, token: marker }).success)
    assert.ok(!toolRequest.safeParse({ name, id: 1, command: 'acknowledge' }).success)
  }
  const status = tools.nocloop_status.output.parse(readDisplay(m, 'nocloop_status', now))
  assert.deepEqual(
    status.services.map((s) => [s.service, s.state]),
    [[1, 'down']],
  )
  const incidents = tools.nocloop_incidents.output.parse(readDisplay(m, 'nocloop_incidents', now))
  assert.deepEqual(incidents.incidents, [
    { service: 1, startedAtMs: lead.start, priority: lead.priority, acknowledged: false },
  ])
  assert.equal(readDisplay(m, 'nocloop_status', now + 2 * defaults.poll + defaults.grace), null)
  assert.equal(readDisplay(m, 'nocloop_status', now - 1), null)
  assert.equal(readDisplay({ ...m, error: 'rate' }, 'nocloop_status', now), null)
  const consent = displayScope(m)
  profile.scope = []
  assert.notEqual(displayScope(m), consent)
  assert.equal(readDisplay(m, 'nocloop_incidents', now), null)
})

test('missing samples and unsettled uptime stay unknown, and reordering needs new consent', () => {
  const { m, now } = replay(5)
  const profile = active(m)
  profile.scope = profile.scope.slice(0, 2)
  const scope = displayScope(m)
  profile.scope.reverse()
  assert.notEqual(scope, displayScope(m))
  m.observations = m.observations.filter((o) => o.id !== profile.scope[0])
  m.stats = [
    {
      id: profile.scope[1],
      from: now - 86400000,
      to: now,
      points: [],
      average: 73,
      uptime: 100,
      pendingUptime: true,
    },
  ]
  const result = tools.nocloop_response_times.output.parse(readDisplay(m, 'nocloop_response_times', now))
  assert.deepEqual(result.timings[0], {
    service: 1,
    windowStartMs: null,
    windowEndMs: null,
    latencyMs: null,
    averageMs: null,
    uptimePercent: null,
  })
  assert.equal(result.timings[1].uptimePercent, null)
  assert.equal(result.timings[1].averageMs, 73)
  const status = tools.nocloop_status.output.parse(readDisplay(m, 'nocloop_status', now))
  assert.equal(status.services[0].state, 'unknown')
  assert(!toolRequest.safeParse({ name: 'nocloop_acknowledge', id: 1 }).success)
})

test('the connector has no HTTP status feed and rejects untrusted, duplicate or replayed sockets', async () => {
  const relay = await listen(0)
  const url = relay.origin
  const ticket = async () => {
    const page = await fetch(url)
    assert.equal(page.headers.get('cache-control'), 'no-store')
    assert.match(page.headers.get('content-security-policy')!, /frame-ancestors 'none'/)
    assert.equal(page.headers.get('access-control-allow-origin'), null)
    const token = (await page.text()).match(/name="ticket" content="([a-f0-9]+)"/)?.[1]
    assert(token)
    return token
  }
  const connect = (token: string, origin = url) =>
    new WebSocket(url.replace('http:', 'ws:') + '/connect', token, { origin, handshakeTimeout: 1500 })
  try {
    assert.equal((await fetch(url + '/api/v1/snapshot')).status, 404)
    assert.equal((await fetch(url, { headers: { origin: 'https://example.org' } })).status, 403)
    assert.equal((await fetch(url, { method: 'POST' })).status, 403)
    assert.equal(await relay.ask('nocloop_status'), null)
    const token = await ticket()
    await assert.rejects(once(connect(token, 'https://example.org'), 'open'), /403/)
    await assert.rejects(once(connect('invalid'), 'open'), /403/)
    const ws = connect(token)
    await once(ws, 'open')
    await assert.rejects(once(connect(await ticket()), 'open'), /403/)
    async function transmit(fields: Record<string, unknown>) {
      const received = once(ws, 'message')
      const result = relay.ask('nocloop_status')
      const [payload] = await received
      const { id, name } = JSON.parse(payload.toString())
      assert.equal(name, 'nocloop_status')
      const now = Date.now()
      ws.send(
        JSON.stringify({
          id,
          reading: {
            generatedAtMs: now,
            lastSyncMs: now,
            sharedServices: 1,
            services: [{ service: 1, state: 'neutral', lastSuccessMs: null }],
            ...fields,
          },
        }),
      )
      return result
    }
    assert.ok(await transmit({}))
    assert.equal(await transmit({ lastSyncMs: Date.now() - 200000 }), null)
    assert.equal(await transmit({ generatedAtMs: Date.now() + 10000 }), null)
    const closed = once(ws, 'close')
    assert.equal(await transmit({ name: 'PRIVATE-MCP-CANARY' }), null)
    await closed
    await assert.rejects(once(connect(token), 'open'), /403/)
    assert.equal(await relay.ask('nocloop_status'), null)
  } finally {
    relay.close()
  }
})
