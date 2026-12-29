import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, appendFileSync, readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Journal } from '../apps/companion/storage.ts'
import { screen } from '../apps/companion/screens.ts'
import { start, pairCode } from '../apps/companion/server.ts'
import { png } from '../apps/companion/images.ts'
import { replay } from '../fixtures/scenario.ts'
import { configuredModel, pollingTime, sample } from '../fixtures/v3.ts'
import { standardTheme } from '../packages/views/theme.ts'
import { modelSchema } from '../packages/contracts/model.ts'
import { queue, select, mapping } from '../packages/core/engine.ts'
import { normalizeMonitor } from '../packages/core/provider.ts'
import { setTimeout as delay } from 'node:timers/promises'
import { execFile } from 'node:child_process'
import { createServer } from 'node:http'

const tmp = () => mkdtempSync(join(tmpdir(), 'nocloop-'))
function diagnostic(port: number) {
  return new Promise<{ code: string | number; stdout: string; stderr: string }>((resolve) => {
    execFile(
      process.execPath,
      ['--import', 'tsx', 'apps/companion/cli.ts', 'diagnostics'],
      {
        env: { ...process.env, NOCLOOP_PORT: String(port) },
        timeout: 10000,
      },
      (error, stdout, stderr) => resolve({ code: error?.code ?? (error ? -1 : 0), stdout, stderr }),
    )
  })
}
test('paired theme edits preserve an in-flight incident without re-polling or accepting a stale command', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: pollingTime(35) })
  const directory = tmp()
  const seed = new Journal(directory)
  seed.write({ ...seed.state, model: { ...configuredModel(), revision: 1 } })
  seed.close()
  let release!: () => void
  const gate = new Promise<void>((ok) => {
    release = ok
  })
  const paths: string[] = []
  const service = await start({
    directory,
    port: 0,
    token: 'FAKE-TEST-KEY',
    fetch: async (url) => {
      paths.push(new URL(String(url)).pathname)
      await gate
      const r = sample(35, String(url))
      return Response.json(r.json ?? {}, { status: r.status })
    },
  })
  try {
    const origin = 'http://127.0.0.1:' + service.port
    const post = (path: string, data: unknown, headers: Record<string, string> = {}) =>
      fetch(origin + '/api/v1/' + path, {
        method: 'POST',
        headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(data),
      })
    const pair = await post('pair', { code: pairCode(directory) })
    const session = await pair.json()
    const headers = { Cookie: pair.headers.get('set-cookie')!.split(';')[0], 'X-CSRF-Token': session.csrf }
    const theme = { ...standardTheme, title: 'Studio B' }
    const command = { type: 'theme', target: 'B', theme, by: 'Tester', note: 'Logo' }
    const message = { command, revision: session.model.revision, id: crypto.randomUUID() }
    assert.deepEqual(paths, ['/v3/monitors'])
    assert.equal((await post('actions', message, headers)).status, 200)
    assert.equal(
      (
        await post(
          'actions',
          { ...message, id: crypto.randomUUID(), command: { ...command, theme: null } },
          headers,
        )
      ).status,
      409,
    )
    release()
    for (let i = 0; i < 100 && service.health().source === 'cold'; i++) await delay(10)
    assert.equal(service.health().source, null)
    const model = modelSchema.parse((await (await post('actions', message, headers)).json()).model)
    assert.equal(model.reports.length, 3)
    assert.equal(model.audit.filter((a) => a.target === 'B').length, 1)
    assert.equal(model.config.profiles.find((p) => p.id === 'B')?.theme?.title, theme.title)
    assert.equal(model.config.profiles[0].theme, undefined)
    assert.equal(paths.filter((p) => p === '/v3/monitors').length, 1)
  } finally {
    release()
    await service.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
test('diagnostics distinguish an untested credential, denied access and a fresh successful read', async () => {
  for (const status of [200, 401, 503]) {
    const directory = tmp()
    let release!: () => void
    const gate = new Promise<void>((ok) => {
      release = ok
    })
    const service = await start({
      directory,
      port: 0,
      token: 'FAKE-TEST-KEY',
      fetch: async () => {
        await gate
        return status === 200 ? Response.json({ data: [], nextLink: null }) : new Response(null, { status })
      },
    })
    try {
      assert.equal(service.health().hasGrant, null)
      assert.equal(service.health().ok, false)
      release()
      for (let n = 0; n < 100 && service.health().source === 'cold'; n++) await delay(10)
      const answer = await fetch('http://127.0.0.1:' + service.port + '/healthz')
      assert.equal(answer.status, 200)
      const summary = await answer.json()
      assert.equal(summary.ok, status === 200)
      assert.equal(summary.hasGrant, status === 200 ? true : status === 401 ? false : null)
      assert.equal(summary.source, status === 200 ? null : status === 401 ? 'auth' : 'server')
      assert.doesNotMatch(JSON.stringify(summary), /FAKE|bearer/i)
      const report = await diagnostic(service.port)
      assert.equal(report.code, status === 200 ? 0 : 1)
      assert.doesNotMatch(report.stdout + report.stderr, /FAKE-TEST-KEY|bearer/i)
      const printed = JSON.parse(report.stdout)
      assert.equal(printed.ok, summary.ok)
      assert.equal(printed.hasGrant, summary.hasGrant)
      assert.equal(printed.source, summary.source)
    } finally {
      release()
      await service.close()
      rmSync(directory, { recursive: true, force: true })
    }
  }
})
test('diagnostic command rejects non-success responses and does not echo unexpected fields', async () => {
  const ready = {
    ok: true,
    mode: 'local',
    revision: 1,
    source: null,
    hasGrant: true,
    freeMiB: 2048,
    age: 1,
    outbox: 0,
    clock: 'unchecked',
    repaired: false,
    textOnly: false,
  }
  let code = 500
  const service = createServer((_, res) => {
    res.writeHead(code, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(code === 200 ? { ...ready, extra: 'PRIVATE-CANARY' } : ready))
  })
  await new Promise<void>((ok, reject) => service.once('error', reject).listen(0, '127.0.0.1', () => ok()))
  try {
    const address = service.address()
    assert(address && typeof address === 'object')
    for (code of [500, 200]) {
      const report = await diagnostic(address.port)
      assert.equal(report.code, 1)
      assert.equal(report.stdout, '')
      assert.doesNotMatch(report.stderr, /PRIVATE-CANARY/)
    }
  } finally {
    service.close()
  }
})
test('writer, torn tail, ten restarts, compaction, interior damage', () => {
  const directory = tmp()
  try {
    let j = new Journal(directory)
    assert.throws(() => new Journal(directory))
    const m = replay(35).m
    for (let n = 1; n <= 10; n++) {
      j.write({ ...j.state, model: { ...m, revision: n } })
      if (n === 4) j.compact()
      j.close()
      appendFileSync(j.path, '000002')
      j = new Journal(directory)
      assert.equal(j.repaired, true)
      assert.equal(j.state.model.revision, n)
      assert.equal(queue(j.state.model).all.length, 3)
    }
    j.close()
    const data = readFileSync(j.path)
    data[90] ^= 1
    writeFileSync(j.path, data)
    assert.throws(() => new Journal(directory))
  } finally {
    rmSync(directory, { recursive: true })
  }
})
test('operator fields never reach public projection or another tenant', () => {
  const m = replay(35).m
  for (const s of m.config.services) {
    s.contact = 'PRIVATE'
    s.contract = 'SECRET'
  }
  m.observations[16].name = 'CANARY'
  const only = screen(m, 'test', 'B')
  modelSchema.parse(only)
  assert.equal(queue(only).all.length, 2)
  assert.doesNotMatch(JSON.stringify(only), /SECRET|PRIVATE|CANARY|Atlas Cloud|Kundportal|Lumen|Fjord/)
  assert.equal(only.reports.length + only.audit.length, 0)
  const image = png(m.reports[0])
  assert.equal(image.readUInt32BE(16), 1600)
  assert.equal(image.readUInt32BE(20), 900)
  assert.doesNotMatch(image.toString('latin1'), /CANARY|SECRET|PRIVATE/)
})
test('real loopback HTTP, pairing, replay, origin, CSRF, optimistic writes and restart', async () => {
  const directory = tmp()
  const token = 'FAKE-TEST-KEY'
  let down = true
  const mon = { id: 1, status: 'DOWN', interval: 300, friendlyName: 'CANARY' }
  const upstream: typeof fetch = async (url) => {
    const path = new URL(String(url))
    const event = {
      id: 'i',
      status: down ? 'Open' : 'Resolved',
      type: 'Downtime',
      cause: 502,
      monitor: { id: 1 },
      startedAt: '2026-01-01T10:00:00Z',
      resolvedAt: down ? null : '2026-01-01T10:01:00Z',
    }
    if (path.pathname.endsWith('/incidents/i')) return Response.json(event)
    if (path.pathname.includes('stats')) return new Response(null, { status: 403 })
    return Response.json({
      data: path.pathname.endsWith('monitors')
        ? [{ ...mon, status: down ? 'DOWN' : 'UP' }]
        : down
          ? [event]
          : [],
      nextLink: null,
    })
  }
  const opt = { port: 0, directory, token, fetch: upstream }
  let server = await start(opt)
  try {
    const base = () => 'http://127.0.0.1:' + server.port
    const call = (path: string, data?: unknown, headers: Record<string, string> = {}) =>
      fetch(base() + '/api/v1/' + path, {
        method: data ? 'POST' : 'GET',
        headers: { Origin: base(), 'Content-Type': 'application/json', ...headers },
        body: data ? JSON.stringify(data) : undefined,
      })
    const pair = async () => {
      const code = pairCode(directory)
      const r = await call('pair', { code })
      assert.equal(r.status, 200)
      assert.match(r.headers.get('set-cookie')!, /HttpOnly; SameSite=Strict/)
      const auth = await r.json()
      assert.ok(!JSON.stringify(auth).includes(token))
      const headers = { Cookie: r.headers.get('set-cookie')!.split(';')[0], 'X-CSRF-Token': auth.csrf }
      return { headers, code, m: modelSchema.parse(auth.model) }
    }
    await delay(80)
    const { headers, code, m } = await pair()
    assert.equal((await call('pair', { code })).status, 403)
    assert.equal((await call('operator')).status, 401)
    assert.equal((await call('snapshot', undefined, { Origin: 'https://example.invalid' })).status, 403)
    assert.doesNotMatch(await (await call('snapshot')).text(), /CANARY|FAKE/)
    const config = select(m, [{ ...mapping(normalizeMonitor(mon), 'sv'), alias: 'TV', contact: 'PRIVATE' }])
    const data = {
      id: crypto.randomUUID(),
      revision: m.revision,
      command: { type: 'configure', config, by: 'Tester', note: 'Restricted' },
    }
    assert.equal((await call('actions', data, { Cookie: headers.Cookie })).status, 403)
    assert.equal((await call('actions', data, headers)).status, 200)
    assert.equal((await call('actions', data, headers)).status, 200)
    assert.equal((await call('actions', { ...data, id: crypto.randomUUID() }, headers)).status, 409)
    const view = await (await call('snapshot')).json()
    assert.doesNotMatch(JSON.stringify(view), /CANARY|PRIVATE|Restricted/)
    assert.equal(queue(view).all.length, 1)
    await delay(50)
    assert.ok(readdirSync(join(directory, 'images')).some((n) => n.endsWith('.png')))
    await server.close()
    down = false
    server = await start(opt)
    await delay(100)
    const second = await pair()
    assert.equal(second.m.incidents.length, 1)
    assert.equal(second.m.reports.length, 2)
    assert.equal(queue(second.m).all.length, 0)
    assert.equal((await call('operator', undefined, headers)).status, 401)
    assert.equal((await call('logout', {}, second.headers)).status, 200)
    assert.equal((await call('operator', undefined, second.headers)).status, 401)
    assert.ok(!readFileSync(join(directory, 'events.v1'), 'utf8').includes(token))
  } finally {
    await server.close()
    rmSync(directory, { recursive: true })
  }
})
test('encrypted transfer is scoped, disarmed and cannot overwrite a monitored installation', async () => {
  const { fresh, portable, blank } = await import('../apps/web/vault.ts')
  const { importSettings } = await import('../apps/companion/transfer.ts')
  const directory = tmp(),
    file = join(directory, 'trial.vault')
  try {
    const data = blank('en')
    data.model = replay(35, 'en').m
    const phrase = 'fixture-only-vault-passphrase'
    const backup = await fresh(phrase, portable(data))
    writeFileSync(file, JSON.stringify(backup.e))
    await assert.rejects(importSettings(file, 'invalid-phrase', directory))
    await importSettings(file, phrase, directory)
    const journal = new Journal(directory),
      m = journal.state.model
    assert.equal(m.config.services.length, 50)
    assert.ok(m.config.services.every((s) => !s.approved && !s.maintenance))
    assert.equal(m.incidents.length + m.observations.length + m.reports.length, 0)
    assert.equal(m.last, null)
    journal.close()
    await assert.rejects(importSettings(file, phrase, directory))
  } finally {
    rmSync(directory, { recursive: true })
  }
})
test('a stopped writer cannot lose reserved GET slots or replay a stale reservation', () => {
  const directory = tmp()
  let j = new Journal(directory)
  try {
    const q = j.budget()
    q.calls.push(5000)
    j.reserve(q)
    j.close()
    j = new Journal(directory)
    assert.deepEqual(j.budget().calls, [5000])
    j.write({ ...j.state, model: { ...j.state.model, revision: 1 }, quota: { ...q, calls: [4500] } })
    j.close()
    j = new Journal(directory)
    assert.deepEqual(j.budget().calls, [4500])
    writeFileSync(join(directory, 'window.v1'), '{')
    assert.throws(() => j.budget())
  } finally {
    j.close()
    rmSync(directory, { recursive: true })
  }
})
test('external kiosk watchdog tolerates hidden screens and bounds reloads', async () => {
  const { Watch } = await import('../packaging/watchdog.ts')
  const check = new Watch()
  assert.equal(check.inspect('09:00:00', true, 1), 'ok')
  assert.equal(check.inspect('09:00:00', true, 15000), 'ok')
  assert.equal(check.inspect('09:00:00', true, 15001), 'stalled')
  assert.equal(check.inspect('09:00:00', false, 120000), 'ok')
  assert.equal(check.inspect('09:02:01', true, 121000), 'ok')
  assert.deepEqual(
    [1, 2000, 3000, 4000, 125000].map((t) => check.retry(t)),
    [true, true, true, false, true],
  )
})
