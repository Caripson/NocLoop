import { appendFileSync, mkdirSync, mkdtempSync, rmSync, statSync, readdirSync } from 'node:fs'
import { tmpdir, cpus, platform, release, arch } from 'node:os'
import { execFileSync, spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { join, resolve } from 'node:path'
import { chromium, firefox, webkit, type Page } from 'playwright'
import { Journal } from '../apps/companion/storage.ts'
import { start, pairCode, type Options } from '../apps/companion/server.ts'
import { readVault } from './read-fixture.ts'
import { uploadLogo } from '../tests/theme.fixture.ts'
import { active, empty, select, mapping } from '../packages/core/engine.ts'
import type { Model } from '../packages/contracts/model.ts'
import { normalizeMonitor } from '../packages/core/provider.ts'
import { serve } from './server.ts'
import { checkLocalImages, checkWebImages, isLocalImage } from './soak-images.ts'
import { brand } from '../brand.ts'
import { thermalSample } from './thermal.ts'
import { maxSoakHours, soakHours } from './soak-duration.ts'

const value = (arg: string, defaultValue: string) =>
  process.argv.includes(arg) ? process.argv[process.argv.indexOf(arg) + 1] : defaultValue
const hours = soakHours(process.argv.slice(2))
const mode = value('--mode', 'both')
const engine = value('--engine', 'chromium')
if (engine !== 'chromium' && engine !== 'firefox' && engine !== 'webkit')
  throw Error('Use --engine chromium, firefox or webkit')
const browserType = { chromium, firefox, webkit }[engine]
const benchmark = process.argv.includes('--transitions')
const branded = process.argv.includes('--branded')
const cycleAppearance = process.argv.includes('--cycle-appearance')
const lowRefresh = process.argv.includes('--low-refresh')
const target = Number(value('--count', '100'))
if (!Number.isSafeInteger(target) || target < 1 || target > 2000) throw Error('Use --count 1 to 2000')
const stamp = value('--run', String(Date.now()))
if (!/^\d+$/.test(stamp)) throw Error('run')
const output = resolve('artifacts/soak-' + stamp)
mkdirSync(output, { recursive: true })
const syntheticKey = 'test-only-synthetic-credential'
const phrase = 'this phrase only unlocks the fixture'
const displayTitle = 'Fjord Operations'
async function applyTheme(editor: Page) {
  await editor.getByRole('button', { name: 'Theme', exact: true }).click()
  await editor.getByRole('button', { name: 'Ocean', exact: true }).click()
  await editor.locator('[name=displayTitle]').fill(displayTitle)
  await uploadLogo(editor)
  await editor.getByRole('button', { name: 'Save theme' }).click()
  await editor.getByText('Done', { exact: true }).waitFor()
}
const monitors = Array.from({ length: 50 }, (_, i) => ({
  id: i + 1,
  friendlyName: 'Synthetic ' + (i + 1),
  status: 'UP',
  interval: 300,
}))
function processUsage(root: number) {
  try {
    const rows = execFileSync('ps', ['-axo', 'pid=,ppid=,%cpu=,rss='], {
      encoding: 'utf8',
      env: { ...process.env, LC_ALL: 'C' },
      timeout: 3000,
    })
      .trim()
      .split('\n')
      .map((l) => l.trim().split(/\s+/).map(Number))
    const ids = new Set([root])
    for (let i = 0; i < 8; i++) for (const [pid, parent] of rows) if (ids.has(parent)) ids.add(pid)
    const selected = rows.filter(([pid]) => ids.has(pid))
    if (!selected.length || selected.some((row) => row.length !== 4 || !row.every(Number.isFinite)))
      return null
    return {
      cpu: selected.reduce((sum, r) => sum + r[2], 0) / cpus().length,
      rssMiB: selected.reduce((sum, r) => sum + r[3], 0) / 1024,
    }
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
  const server = await browserType.launchServer({
    headless: true,
    executablePath: engine === 'firefox' ? process.env.PW_FIREFOX_PATH : undefined,
  })
  const browser = await browserType.connect(server.wsEndpoint())
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    locale: 'sv-SE',
    serviceWorkers: 'block',
  })
  const cdp = engine === 'chromium' ? await page.context().newCDPSession(page) : undefined
  await cdp?.send('Performance.enable')
  // This includes the harness and an empty tab. Never subtract it from a budget.
  const blankMiB = processUsage(process.pid)?.rssMiB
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
  let partition = false,
    checking = false
  const history = new Map<string, { start: number; end: number | null; monitor: number }>()
  const requests: number[] = []
  const lastState = { incident: false }
  let eventAt = 0,
    sourceReady = 0,
    drawn = 0,
    benchmarkStep = 0
  const confirmations = new Map<number, number>()
  await page.exposeFunction('drawnIncident', (accepted: number, dom: number, paint: number) => {
    if (!sourceReady || confirmations.has(eventAt)) return
    // The source strip exposes the acceptance instant for the confirming
    // poll. Match it against the durable confirmation after the run.
    confirmations.set(eventAt, accepted)
    if (!Number.isSafeInteger(accepted) || accepted < sourceReady || dom < accepted || paint < dom) issues++
    log({
      draw: ++drawn,
      sourceToFrameMs: paint - sourceReady,
      firstObservationToFrameMs: paint - eventAt,
      monitorToSourceMs: sourceReady - eventAt,
      sourceToConfirmationMs: accepted - sourceReady,
      confirmationToDOMMs: dom - accepted,
      domToFrameMs: paint - dom,
      confirmationToFrameMs: paint - accepted,
    })
  })
  await page.addInitScript(() => {
    let seen = false
    const observer = new MutationObserver(() => {
      const visible = !!document.querySelector('[data-mode=incident]')
      if (visible && !seen) {
        const dom = Date.now()
        const accepted = Date.parse(document.querySelector<HTMLTimeElement>('.source time')?.title ?? '')
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            ;(
              window as unknown as { drawnIncident: (accepted: number, dom: number, t: number) => void }
            ).drawnIncident(accepted, dom, Date.now())
          }),
        )
      }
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
    if (u.pathname === '/v3/monitors' && !checking) {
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
    }
    if (u.pathname === '/v3/monitors') {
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
        m = empty()
      m.config = select(
        m,
        monitors.map((o) => mapping(normalizeMonitor(o), 'en')),
      )
      active(m).slow = lowRefresh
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
      if (isLocalImage(url, req.resourceType(), req.method(), origin)) return r.continue()
      if (url.startsWith(origin + '/') && req.method() === 'GET' && !(await req.allHeaders()).authorization)
        return r.continue()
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
    await page.goto(origin + (local ? '/' : brand.base + 'app/'))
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
      if (lowRefresh) await page.getByRole('checkbox', { name: 'Low refresh rate' }).check()
      await page.getByText(/Attended TV/).click()
      await page.locator('[name=by]').fill('Soak')
      await page.locator('[name=note]').fill('Synthetic')
      await page.getByText('Save and activate', { exact: true }).click()
      await page.getByText('Done', { exact: true }).waitFor()
      if (branded) await applyTheme(page)
      await page.getByText('Wallboard', { exact: true }).click()
    } else if (branded) {
      const operator = await browser.newPage({ serviceWorkers: 'block' })
      try {
        await operator.route('**/*', (r) => {
          if (
            r
              .request()
              .url()
              .startsWith(origin + '/')
          )
            return r.continue()
          unexpected++
          return r.abort()
        })
        await operator.goto(origin)
        const pair = operator.getByRole('button', { name: 'Pair', exact: true })
        await pair.click()
        await operator.locator('input[name=code]').fill(pairCode(directory))
        await pair.click()
        await applyTheme(operator)
      } finally {
        await operator.close()
      }
    }
    await page.locator('.wall').waitFor()
    async function waitForLogo() {
      if (branded) await page.locator('.wall-identity img').evaluate((img: HTMLImageElement) => img.decode())
    }
    await waitForLogo()
    const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
    log({
      kind,
      hours,
      benchmark,
      branded,
      lowRefresh,
      cycleAppearance,
      target: benchmark ? target : null,
      sha,
      seed: 1,
      monitors: 50,
      platform: platform(),
      release: release(),
      arch: arch(),
      cpu: cpus()[0]?.model,
      cores: cpus().length,
      node: process.version,
      engine,
      blankMiB,
      browser: browser.version(),
      viewport: '1920x1080',
    })
    const started = Date.now()
    // Keep an independent monotonic limit if the system clock moves backwards.
    const end = Math.min(performance.now() + hours * 3600000, maxSoakHours * 3600000)
    first = started
    let minute = -1,
      prev = started,
      drift = 0,
      recorded = -1,
      lastRestart = -1
    let lastPaint = 0
    let recoveries = 0,
      priorMode: string | null = null
    let appearance: 'light' | 'dark' | undefined
    let switches = 0,
      clippedAt: number | undefined
    while (performance.now() < end && (!benchmark || drawn < target || recoveries < target)) {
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
          await waitForLogo()
        }
      }
      if (cycleAppearance) {
        // Three-minute windows drift across the ten-minute incident fixture.
        // Run the two editions in opposite phases on the same host.
        const next = (Math.floor(n / 3) % 2 === 0) === local ? 'dark' : 'light'
        if (next !== appearance) {
          if (appearance) switches++
          await page.emulateMedia({ colorScheme: next })
          appearance = next
        }
      }
      const state = await page.evaluate((title) => {
        const wall = document.querySelector('.wall')
        const source = wall?.querySelector('.source')?.getBoundingClientRect()
        const chrome = document.querySelector('.tv-bar')
        return {
          mode: wall?.getAttribute('data-mode'),
          language: document.documentElement.lang,
          panel: wall && getComputedStyle(wall).backgroundColor,
          bar: chrome && getComputedStyle(chrome).backgroundColor,
          fits:
            !!source &&
            source.height > 0 &&
            source.left >= -1 &&
            source.right <= innerWidth + 1 &&
            source.bottom <= innerHeight + 1 &&
            source.top >= -1,
          identity:
            document.querySelector('.wall-identity')?.textContent === title &&
            !!document.querySelector<HTMLImageElement>('.wall-identity img')?.naturalWidth &&
            !!wall &&
            getComputedStyle(wall).backgroundColor === 'rgb(9, 36, 60)',
          stale: !!document.querySelector('.caution'),
          green: !!document.querySelector('.metric.up'),
        }
      }, displayTitle)
      if (!state.mode) throw Error('Lost wallboard')
      if (state.language !== 'en') throw Error('Unexpected display language')
      if (branded && !state.identity) throw Error('Lost display theme')
      if (appearance) {
        const dark = appearance === 'dark'
        if (state.bar !== (dark ? 'rgb(16, 25, 43)' : 'rgb(255, 255, 255)'))
          throw Error('Appearance did not follow system')
        if (!branded && state.panel !== (dark ? 'rgb(11, 19, 34)' : 'rgb(255, 255, 255)'))
          throw Error('Unexpected wallboard colour')
        // Allow one layout pass during a change of view.
        if (state.fits) clippedAt = undefined
        else if (clippedAt === undefined) clippedAt = now
        else if (now - clippedAt > 1000) throw Error('Source strip outside the display')
      }
      if (state.mode === 'recovery' && priorMode !== 'recovery') recoveries++
      priorMode = state.mode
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
        const counters = await cdp?.send('Memory.getDOMCounters')
        const heap = await cdp?.send('Runtime.getHeapUsage')
        // A connected node count is comparable across engines. CDP's counters
        // include detached nodes and are recorded separately on Chromium.
        const { connected, usage } = await page.evaluate(async () => {
          const walker = document.createTreeWalker(document, NodeFilter.SHOW_ALL)
          let connected = 1
          while (walker.nextNode()) connected++
          const usage = await navigator.storage
            ?.estimate?.()
            .then((v) => v.usage)
            .catch(() => undefined)
          return { connected, usage }
        })
        log({
          minute,
          mode: state.mode,
          appearance,
          warning: state.stale,
          expected,
          ageMs: Date.now() - lastSync,
          driftMs: drift,
          tree: processUsage(process.pid),
          connected,
          heap: heap?.usedSize,
          dom: counters?.nodes,
          listeners: counters?.jsEventListeners,
          storage: local ? bytes(directory) : usage,
          calls,
          peak,
          completed,
          lastPaint,
          unexpected,
          crashes,
          issues,
          ...(await thermalSample()),
        })
        drift = 0
      }
      await delay(500)
    }
    // Read back durable records after the last visible transition, outside the time samples.
    const elapsedMs = Date.now() - started
    checking = true
    // Freeze the source, then let a final in-flight poll finish if the
    // requested duration cuts across an incident or a pending recovery.
    const remaining = lastSync + 5000 - Date.now()
    if (remaining > 0) await delay(remaining)
    let vaultBytes: number | undefined
    let verified: {
      episodes: number
      reports: number
      mismatches: number
      images: number
      invalidImages: number
      confirmations: number
    }
    {
      let model: Model
      let images: ReturnType<typeof checkWebImages>
      if (companion) {
        await companion.close()
        companion = undefined
        const check = new Journal(directory)
        try {
          model = check.state.model
          images = checkLocalImages(directory, model)
        } finally {
          check.close()
        }
      } else {
        const saved = await readVault(page, phrase)
        model = saved.data.model
        vaultBytes = saved.vaultBytes
        images = checkWebImages(saved.data)
      }
      let mismatches = images.invalidImages
      for (const [at, accepted] of confirmations) {
        if (
          !model.incidents.some(
            (event) => event.monitor === '1' && event.start === at - 1000 && event.confirmed === accepted,
          )
        )
          mismatches++
      }
      const artwork = active(model).theme
      if (active(model).slow !== lowRefresh) mismatches++
      if (branded && (!artwork?.logo || artwork.title !== displayTitle || artwork.background !== '#09243c'))
        mismatches++
      let total = 0
      for (const [id, evidence] of history) {
        const reportsNeeded = evidence.end === null ? 1 : 2
        total += reportsNeeded
        const event = model.incidents.find((item) => item.id === id)
        const reports = model.reports.filter((item) => item.key === id)
        if (
          !event ||
          event.confirmed === null ||
          event.start !== evidence.start ||
          event.end !== evidence.end ||
          event.monitor !== String(evidence.monitor) ||
          (benchmark && !event.end) ||
          reports.length !== reportsNeeded ||
          !reports.some((item) => item.phase === 'open' && item.end === null && item.start === event.start) ||
          (event.end !== null &&
            !reports.some(
              (item) => item.phase === 'resolved' && item.end === event.end && item.start === event.start,
            ))
        )
          mismatches++
      }
      if (model.incidents.length !== history.size || model.reports.length !== total) mismatches++
      if (
        benchmark &&
        (history.size !== target || completed !== target || drawn !== target || recoveries !== target)
      )
        mismatches++
      verified = {
        episodes: model.incidents.length,
        reports: model.reports.length,
        mismatches,
        confirmations: confirmations.size,
        ...images,
      }
      issues += mismatches
    }
    log({
      elapsedMs,
      completed,
      recoveries,
      switches,
      vaultBytes,
      verified,
      calls,
      peak,
      unexpected,
      crashes,
      issues,
      drawn,
      finished: true,
    })
    if (issues || crashes || unexpected || peak > 8) process.exitCode = 1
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
              '--engine',
              engine,
              ...(benchmark ? ['--transitions', '--count', String(target)] : []),
              ...(branded ? ['--branded'] : []),
              ...(cycleAppearance ? ['--cycle-appearance'] : []),
              ...(lowRefresh ? ['--low-refresh'] : []),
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
