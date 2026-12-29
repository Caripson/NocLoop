import { appendFileSync, mkdirSync, mkdtempSync, rmSync, statSync, readdirSync } from 'node:fs'
import { tmpdir, cpus, platform, release, arch } from 'node:os'
import { execFileSync, spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright'
import { Journal } from '../apps/companion/storage.ts'
import { start, type Options } from '../apps/companion/server.ts'
import { empty, select, mapping } from '../packages/core/engine.ts'
import { normalizeMonitor } from '../packages/core/provider.ts'
import { serve } from './server.ts'
import { brand } from '../brand.ts'

const value = (arg: string, defaultValue: string) =>
  process.argv.includes(arg) ? process.argv[process.argv.indexOf(arg) + 1] : defaultValue
const hours = Number(value('--hours', '24'))
if (!Number.isFinite(hours) || hours <= 0 || hours > 72)
  throw Error('Use --hours 24 or 72 (positive fractions for diagnostics)')
const mode = value('--mode', 'both')
const benchmark = process.argv.includes('--transitions')
const stamp = value('--run', String(Date.now()))
if (!/^\d+$/.test(stamp)) throw Error('run')
const output = resolve('artifacts/soak-' + stamp)
mkdirSync(output, { recursive: true })
const syntheticKey = 'test-only-synthetic-credential'
const phrase = 'this phrase only unlocks the fixture'
const monitors = Array.from({ length: 50 }, (_, i) => ({
  id: i + 1,
  friendlyName: 'Synthetic ' + (i + 1),
  status: 'UP',
  interval: 300,
}))
function processUsage(root: number) {
  try {
    const rows = execFileSync('ps', ['-axo', 'pid=,ppid=,%cpu=,rss='], { encoding: 'utf8' })
      .trim()
      .split('\n')
      .map((l) => l.trim().split(/\s+/).map(Number))
    const ids = new Set([root])
    for (let i = 0; i < 8; i++) for (const [pid, parent] of rows) if (ids.has(parent)) ids.add(pid)
    const selected = rows.filter(([pid]) => ids.has(pid))
    return {
      cpu: selected.reduce((sum, r) => sum + r[2], 0) / cpus().length,
      rssMiB: selected.reduce((sum, r) => sum + r[3], 0) / 1024,
    }
  } catch {
    return null
  }
}
function throttling() {
  if (platform() !== 'darwin') return null
  try {
    const result = execFileSync('pmset', ['-g', 'therm'], { encoding: 'utf8', timeout: 3000 })
    return result.includes('No thermal warning')
      ? 'no-warning'
      : /thermal warning/i.test(result)
        ? 'warning'
        : 'unknown'
  } catch {
    return null
  }
}
function bytes(dir: string): number {
  return readdirSync(dir).reduce((sum, f) => {
    const path = join(dir, f),
      s = statSync(path)
    return sum + (s.isDirectory() ? bytes(path) : s.size)
  }, 0)
}
async function run(kind: 'local' | 'web') {
  const local = kind === 'local'
  const file = join(output, kind + '.jsonl')
  const log = (row: Record<string, unknown>) =>
    appendFileSync(file, JSON.stringify({ time: new Date().toISOString(), ...row }) + '\n')
  const directory = mkdtempSync(join(tmpdir(), 'nocloop-soak-'))
  const staticHost = await serve()
  const server = await chromium.launchServer({ headless: true })
  const browser = await chromium.connect(server.wsEndpoint())
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, serviceWorkers: 'block' })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  let first = Date.now(),
    calls = 0,
    lastSync = 0,
    unexpected = 0,
    crashes = 0,
    completed = 0,
    issues = 0,
    peak = 0,
    cycle = -1,
    expected = false
  let partition = false
  const history = new Map<string, { start: number; end: number | null; monitor: number }>()
  const requests: number[] = []
  const lastState = { incident: false }
  let eventAt = 0,
    sourceReady = 0,
    drawn = 0,
    benchmarkStep = 0
  const observed = new Set<number>()
  await page.exposeFunction('drawnIncident', (paint: number) => {
    if (!sourceReady || observed.has(sourceReady)) return
    observed.add(sourceReady)
    log({ draw: ++drawn, sourceToFrameMs: paint - sourceReady, firstObservationToFrameMs: paint - eventAt })
  })
  await page.addInitScript(() => {
    let seen = false
    const observer = new MutationObserver(() => {
      const visible = !!document.querySelector('[data-mode=incident]')
      if (visible && !seen)
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            ;(window as unknown as { drawnIncident: (t: number) => void }).drawnIncident(Date.now())
          }),
        )
      seen = visible
    })
    observer.observe(document, { subtree: true, childList: true, attributeFilter: ['data-mode'] })
  })
  function fake(url: string) {
    const u = new URL(url)
    if (u.origin !== 'https://api.uptimerobot.com') throw Error('Unexpected origin')
    const now = Date.now(),
      minute = Math.floor((now - first) / 60000),
      phase = minute % 10
    while (requests.length && requests[0] <= now - 60000) requests.shift()
    requests.push(now)
    calls++
    peak = Math.max(peak, requests.length)
    if (partition) throw Error('Injected network partition')
    if (u.pathname === '/v3/monitors') {
      cycle = minute
      const step = benchmarkStep++
      const next = benchmark ? step % 2 === 1 : phase >= 1 && phase <= 4
      if (next && !expected) eventAt = now
      expected = next
      for (let i = 1; i <= 3; i++) {
        const id = 'outage-' + (benchmark ? Math.ceil(step / 2) : Math.floor(minute / 10)) + '-' + i
        const existing = history.get(id)
        const active = i === 1 ? next : benchmark ? false : i === 2 ? phase === 2 || phase === 3 : phase === 3
        if (active && !existing) history.set(id, { start: now - 1000, end: null, monitor: i })
        if (!active && existing && !existing.end) existing.end = now
      }
      lastSync = now
      return {
        data: monitors.map((m) => ({
          ...m,
          status: [...history.values()].some((d) => d.monitor === m.id && !d.end) ? 'DOWN' : 'UP',
        })),
        nextLink: null,
      }
    }
    const events = [...history.entries()].map(([id, e]) => ({
      id,
      monitor: { id: e.monitor },
      type: 'Downtime',
      cause: 502,
      startedAt: new Date(e.start).toISOString(),
      resolvedAt: e.end ? new Date(e.end).toISOString() : null,
      status: e.end ? 'Resolved' : 'Open',
    }))
    if (u.pathname === '/v3/incidents') {
      const after = u.searchParams.get('started_after')
      if (!after && expected && eventAt > sourceReady) sourceReady = Date.now()
      return {
        data: after
          ? events.filter((e) => Date.parse(e.startedAt) > Date.parse(after))
          : events.filter((e) => !e.resolvedAt),
        nextLink: null,
      }
    }
    if (u.pathname.startsWith('/v3/incidents/'))
      return events.find((e) => e.id === u.pathname.split('/').pop())
    if (u.pathname.endsWith('/uptime')) return { uptime: 99 }
    if (u.pathname.endsWith('/response-time'))
      return { summary: { avg: 40 }, data_points: 24, time_series: [] }
    throw Error('Unexpected endpoint')
  }
  const options: Options = {
    directory,
    port: 0,
    token: syntheticKey,
    fetch: async (url, init) => {
      if (
        init?.method !== 'GET' ||
        new Headers(init.headers).get('authorization') !== 'Bearer ' + syntheticKey
      ) {
        unexpected++
        throw Error('Denied')
      }
      return Response.json(fake(String(url)))
    },
  }
  let companion: Awaited<ReturnType<typeof start>> | undefined
  try {
    if (local) {
      const j = new Journal(directory),
        m = empty('en')
      m.config = select(
        m,
        monitors.map((o) => mapping(normalizeMonitor(o), 'en')),
      )
      m.revision = 1
      j.write({ ...j.state, model: m })
      j.close()
      companion = await start(options)
      options.port = companion.port
    }
    const origin = local ? 'http://127.0.0.1:' + options.port : staticHost.origin
    page.on('crash', () => crashes++)
    page.on('pageerror', () => issues++)
    await page.route('**/*', async (r) => {
      const req = r.request(),
        url = req.url()
      if (url.startsWith(origin + '/') && req.method() === 'GET') return r.continue()
      if (
        !local &&
        url.startsWith('https://api.uptimerobot.com/v3/') &&
        req.method() === 'GET' &&
        (await req.allHeaders()).authorization === 'Bearer ' + syntheticKey
      ) {
        try {
          return await r.fulfill({ json: fake(url) })
        } catch {
          return r.abort()
        }
      }
      unexpected++
      return r.abort()
    })
    await page.goto(origin + (local ? '/' : brand.base + 'app/#en'))
    async function unlock() {
      await page.locator('[name=phrase]').fill(phrase)
      await page.getByText('Unlock', { exact: true }).click()
      await page.locator('.wall').waitFor()
    }
    if (!local) {
      await page.locator('[name=phrase]').fill(phrase)
      await page.locator('[name=repeat]').fill(phrase)
      await page.getByText('Create vault', { exact: true }).click()
      await page.locator('[name=token]').fill(syntheticKey)
      await page.getByRole('checkbox').check()
      await page.getByText('Connect', { exact: true }).click()
      await page.getByText('Select all', { exact: true }).click()
      await page.getByText('Start wallboard', { exact: true }).click()
      await page.getByText('Settings', { exact: true }).click()
      await page.locator('[name=phrase]').fill(phrase)
      await page.getByText('Unlock', { exact: true }).click()
      await page.getByText('Displays', { exact: true }).click()
      await page.getByText(/Attended TV/).click()
      await page.locator('[name=by]').fill('Soak')
      await page.locator('[name=note]').fill('Synthetic')
      await page.getByText('Save and activate', { exact: true }).click()
      await page.getByText('Done', { exact: true }).waitFor()
      await page.getByText('Wallboard', { exact: true }).click()
    }
    await page.locator('.wall').waitFor()
    const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
    log({
      kind,
      hours,
      benchmark,
      sha,
      seed: 1,
      monitors: 50,
      platform: platform(),
      release: release(),
      arch: arch(),
      cpu: cpus()[0]?.model,
      cores: cpus().length,
      node: process.version,
      browser: browser.version(),
      viewport: '1920x1080',
      temperature: null,
    })
    const started = Date.now(),
      end = started + hours * 3600000
    first = started
    let minute = -1,
      prev = started,
      drift = 0,
      recorded = -1,
      lastRestart = -1
    let lastPaint = 0
    while (Date.now() < end && (!benchmark || drawn < 100)) {
      const now = Date.now(),
        n = Math.floor((now - started) / 60000)
      drift = Math.max(drift, now - prev - 500)
      prev = now
      partition = !benchmark && n % 60 === 17
      if (!benchmark && n > 0 && n % 60 === 38 && lastRestart !== n) {
        lastRestart = n
        log({ restart: n })
        if (local) {
          await companion!.close()
          await delay(2000)
          companion = await start(options)
        } else {
          await page.reload()
          await unlock()
        }
      }
      const state = await page.evaluate(() => {
        const wall = document.querySelector('.wall')
        return {
          mode: wall?.getAttribute('data-mode'),
          stale: !!document.querySelector('.caution'),
          green: !!document.querySelector('.metric.up'),
        }
      })
      if (!state.mode) throw Error('Lost wallboard')
      if (state.mode === 'incident' && !lastState.incident) {
        const latency = Date.now() - eventAt
        log({ incidentAt: cycle, sourceToObservationMs: latency })
        completed++
        lastPaint = latency
      }
      lastState.incident = state.mode === 'incident'
      if (expected && state.mode !== 'incident' && now - eventAt > 5000 && recorded !== cycle) {
        issues++
        recorded = cycle
        log({ missingAt: cycle })
      }
      if (state.green) {
        issues++
        log({ unexpectedGreen: n })
        break
      }

      if (n !== minute) {
        minute = n
        const counters = await cdp.send('Memory.getDOMCounters')
        const heap = await cdp.send('Runtime.getHeapUsage')
        const usage = await page.evaluate(async () => (await navigator.storage.estimate()).usage ?? 0)
        log({
          minute,
          mode: state.mode,
          warning: state.stale,
          expected,
          ageMs: Date.now() - lastSync,
          driftMs: drift,
          tree: processUsage(process.pid),
          heap: heap.usedSize,
          dom: counters.nodes,
          listeners: counters.jsEventListeners,
          storage: local ? bytes(directory) : usage,
          calls,
          peak,
          completed,
          lastPaint,
          unexpected,
          crashes,
          issues,
          thermal: throttling(),
        })
        drift = 0
      }
      await delay(500)
    }
    log({
      elapsedMs: Date.now() - started,
      completed,
      calls,
      peak,
      unexpected,
      crashes,
      issues,
      drawn,
      finished: true,
    })
    if (issues || crashes || unexpected || peak > 8 || (benchmark && drawn < 100)) process.exitCode = 1
  } catch (err) {
    log({ failed: true, reason: err instanceof Error ? err.message.slice(0, 200) : 'unknown' })
    process.exitCode = 1
  } finally {
    await companion?.close()
    staticHost.server.close()
    await browser.close()
    await server.close()
    rmSync(directory, { recursive: true, force: true })
  }
}
if (mode === 'both') {
  console.log(output)
  const results = await Promise.all(
    ['web', 'local'].map(
      (kind) =>
        new Promise<number>((ok) => {
          const p = spawn(
            process.execPath,
            [
              '--import',
              'tsx',
              'scripts/soak.ts',
              '--hours',
              String(hours),
              '--run',
              stamp,
              '--mode',
              kind,
              ...(benchmark ? ['--transitions'] : []),
            ],
            { stdio: 'inherit' },
          )
          p.on('exit', (code) => ok(code ?? 1))
        }),
    ),
  )
  if (results.some((n) => n !== 0)) process.exitCode = 1
} else if (mode === 'local' || mode === 'web') await run(mode)
else throw Error('mode')
