// End-to-end cold starts on disposable profiles. No user profile, credential,
// configured companion directory or real provider is used by this command.
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { Resvg } from '@resvg/resvg-js'
import { chromium, firefox, webkit, expect, type BrowserType, type Page } from '@playwright/test'
import { start } from '../apps/companion/server.ts'
import { Journal, digest } from '../apps/companion/storage.ts'
import { blank, fresh, portable } from '../apps/web/vault.ts'
import { brand } from '../brand.ts'
import { configuredModel, sample } from '../fixtures/v3.ts'
import { canonicalLogo, logoPrefix } from '../packages/contracts/logo.ts'
import type { Model } from '../packages/contracts/model.ts'
import { active } from '../packages/core/engine.ts'
import { readVault } from './read-fixture.ts'
import { serve } from './server.ts'
import { checkLocalImages, checkWebImages } from './soak-images.ts'

const key = 'synthetic-restart-fixture'
const phrase = 'only used for a disposable restart fixture'
const title = 'Fjord Operations'
const art = new Resvg(
  '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="40"><path fill="#77f0ea" d="M0 40L30 0L45 22L65 3L100 40Z"/></svg>',
)
  .render()
  .asPng()
const logo = canonicalLogo(logoPrefix + art.toString('base64'))
const theme = { title, background: '#09243c', accent: '#77f0ea', plate: false, logo }
const branded = !process.argv.includes('--unbranded')
type Trial = { round: number; origin: number; recovered: number | null }
const frame = (trial: Trial) => (trial.round === 5 ? 65 : trial.recovered ? 150 : 35)
const source = (trial: Trial, url: string) => sample(frame(trial), url, trial)
const expected = (trial: Trial) =>
  trial.round < 11 ? 'incident' : trial.round === 11 ? 'recovery' : 'patrol'

// A separate process owns the journal and the real loopback server on every
// boot. The parent only reopens that journal after a clean child exit.
async function companion() {
  assert(process.send)
  const [msg] = await once(process, 'message', { signal: AbortSignal.timeout(15000) })
  const { root, trial } = msg as { root: string; trial: Trial }
  assert.equal(dirname(root), resolve(tmpdir()))
  assert.match(basename(root), /^nocloop-boot-[a-zA-Z0-9]{6}$/)
  let calls = 0
  let invalid = false
  const local = await start({
    directory: join(root, 'local'),
    port: 0,
    token: key,
    fetch: async (url, init) => {
      try {
        assert.equal(init?.method, 'GET')
        assert.equal(new Headers(init.headers).get('authorization'), 'Bearer ' + key)
        const answer = source(trial, String(url))
        calls++
        return Response.json(answer.json ?? {}, { status: answer.status, headers: answer.headers })
      } catch (e) {
        invalid = true
        throw e
      }
    },
  })
  process.send(local.port)
  if (process.connected) await once(process, 'disconnect')
  await local.close()
  assert(!invalid && calls > 0 && calls <= 8)
}

async function wall(page: Page, trial: Trial, appearance: 'light' | 'dark') {
  const panel = page.locator('.wall')
  await expect(panel).toHaveAttribute('data-mode', expected(trial), { timeout: 10000 })
  if (trial.round === 5) await expect(panel.locator('.caution')).toContainText('API rate limited')
  else await expect(panel.locator('.source')).toContainText('Connected')
  if (branded) {
    await expect(panel.locator('.wall-identity')).toHaveText(title)
    const image = panel.locator('.wall-identity img')
    await image.evaluate((img: HTMLImageElement) => img.decode())
    assert((await image.getAttribute('src')) === logo)
    await expect(panel).toHaveCSS('background-color', 'rgb(9, 36, 60)')
  } else {
    await expect(panel.locator('.wall-identity')).toHaveCount(0)
    await expect(panel).toHaveCSS(
      'background-color',
      appearance === 'dark' ? 'rgb(11, 19, 34)' : 'rgb(255, 255, 255)',
    )
  }
  if (!trial.recovered) await expect(panel.locator('h1')).toHaveText('Customer portal')
  await expect(panel.locator('.metric.up')).toHaveCount(0)
  await expect(panel).not.toContainText('PRIVATE-CANARY')
}

const savedReports = new Map<string, string>()
function verify(runtime: string, m: Model, trial: Trial, stats: ReturnType<typeof checkWebImages>) {
  const profiles = configuredModel().config.profiles
  assert.equal(m.config.active, 'main')
  assert.deepEqual(
    m.config.profiles.map((p) => [p.id, p.scope]),
    profiles.map((p) => [p.id, p.scope]),
  )
  assert.equal(m.config.profiles.find((p) => p.id === 'B')?.theme, undefined)
  assert.deepEqual(active(m).theme, branded ? theme : undefined)
  assert.equal(m.incidents.length, 3)
  assert.equal(m.error, trial.round === 5 ? 'rate' : null)
  const count = trial.recovered ? 6 : 3
  assert.equal(m.reports.length, count)
  assert.deepEqual(stats, { images: count, invalidImages: 0 })
  for (const [id, onset, end] of [
    ['pay', 10, 130],
    ['pos', 24, 150],
    ['p1', 33, 130],
  ] as const) {
    const item = m.incidents.find((i) => i.id === id)
    assert(item?.confirmed)
    assert.equal(item.start, trial.origin + onset * 1000)
    assert.equal(item.end, trial.recovered ? trial.recovered + (end - 150) * 1000 : null)
    const reports = m.reports.filter((r) => r.key === id)
    assert.deepEqual(
      reports.map((r) => r.phase),
      trial.recovered ? ['open', 'resolved'] : ['open'],
    )
    assert(reports.every((r) => r.start === item.start && r.confirmed === item.confirmed))
  }
  // Confirm that cold starts cannot quietly replace or re-date old reports.
  for (const packet of m.reports) {
    const key = [runtime, packet.key, packet.phase].join('/')
    const fingerprint = digest(JSON.stringify(packet))
    if (trial.round === (packet.phase === 'open' ? 0 : 11)) savedReports.set(key, fingerprint)
    else assert.equal(savedReports.get(key), fingerprint)
  }
}

async function checkBrowser(
  engine: BrowserType,
  root: string,
  origin: string,
  local: string,
  trial: Trial,
  backup: Buffer,
) {
  const context = await engine.launchPersistentContext(join(root, engine.name()), {
    executablePath: engine === firefox ? process.env.PW_FIREFOX_PATH : undefined,
    headless: true,
    locale: 'sv-SE',
    colorScheme: 'light',
    viewport: { width: 1920, height: 1080 },
    serviceWorkers: 'block',
  })
  let calls = 0,
    unexpected = 0
  try {
    context.on('weberror', () => unexpected++)
    await context.route('**/*', async (r) => {
      const req = r.request(),
        url = new URL(req.url()),
        headers = await req.allHeaders()
      if (req.method() === 'GET' && !headers.authorization && (url.origin === origin || url.origin === local))
        return r.continue()
      if (
        req.method() === 'GET' &&
        url.origin === 'https://api.uptimerobot.com' &&
        headers.authorization === 'Bearer ' + key
      ) {
        try {
          calls++
          return await r.fulfill(source(trial, req.url()))
        } catch {
          unexpected++
          return r.abort()
        }
      }
      unexpected++
      return r.abort()
    })
    const page = context.pages()[0] ?? (await context.newPage())
    page.setDefaultTimeout(12000)
    await page.goto(origin + brand.base + 'app/')
    const rootElement = page.locator('html')
    await expect(rootElement).toHaveAttribute('lang', 'en')
    await expect(page.locator('.language-name')).toHaveText('English')
    const before = !trial.round ? 'system' : trial.round <= 6 ? 'dark' : 'light'
    await expect(rootElement).toHaveAttribute('data-appearance', before)
    if (trial.round === 0 || trial.round === 6) {
      await page.getByRole('button', { name: 'Appearance', exact: true }).click()
      await page
        .locator('.look-menu')
        .getByRole('button', {
          name: trial.round === 0 ? 'Dark' : 'Light',
          exact: true,
        })
        .click()
    }
    const appearance = trial.round < 6 ? 'dark' : 'light'
    await expect(rootElement).toHaveAttribute('data-appearance', appearance)
    await expect(page.locator('.login')).toHaveCSS(
      'background-color',
      appearance === 'dark' ? 'rgb(16, 25, 43)' : 'rgb(255, 255, 255)',
    )
    if (!trial.round) {
      await page.getByRole('button', { name: 'Restore backup' }).click()
      await page
        .locator('[name=file]')
        .setInputFiles({ name: 'fixture.vault', mimeType: 'application/json', buffer: backup })
      await page.locator('[name=phrase]').fill(phrase)
      await page.locator('[name=repeat]').fill(phrase)
      await page.locator('.login form button').click()
      await page.locator('[name=token]').fill(key)
      await page.getByRole('checkbox').check()
      await page.getByRole('button', { name: 'Connect', exact: true }).click()
      await page.getByRole('button', { name: 'Select all', exact: true }).waitFor()
      await page.getByRole('button', { name: 'Wallboard', exact: true }).click()
    } else {
      await page.getByRole('button', { name: 'Unlock', exact: true }).waitFor()
      await expect(page.locator('.wall,.wall-identity')).toHaveCount(0)
      await expect(page.locator('body')).not.toContainText(title)
      assert.equal(calls, 0)
      await page.locator('[name=phrase]').fill(phrase)
      await page.getByRole('button', { name: 'Unlock', exact: true }).click()
    }
    await wall(page, trial, appearance)
    await expect(rootElement).toHaveAttribute('lang', 'en')
    await expect(rootElement).toHaveAttribute('data-appearance', appearance)
    const ready = Date.now()
    const saved = async () => {
      const { data } = await readVault(page, phrase)
      verify(engine.name(), data.model, trial, checkWebImages(data))
    }
    await expect(saved).toPass({ timeout: 10000, intervals: [200, 500] })
    if (engine === chromium) {
      // The anonymous display runs on a separate origin.
      const display = await context.newPage()
      await display.emulateMedia({ colorScheme: appearance })
      await display.goto(local)
      await wall(display, trial, appearance)
      await expect(display.locator('html')).toHaveAttribute('lang', 'en')
      await expect(display.locator('html')).toHaveAttribute('data-appearance', 'system')
    }
    assert(calls > 0 && calls <= 8)
    assert.equal(unexpected, 0)
    return { engine: engine.name(), version: context.browser()?.version(), calls, ready, appearance }
  } finally {
    await context.close()
  }
}

async function round(root: string, origin: string, trial: Trial, backup: Buffer) {
  const before = Date.now()
  const child = fork(import.meta.filename, ['--fixture-service'], { execArgv: ['--import', 'tsx'] })
  const exit = once(child, 'exit')
  const message = once(child, 'message', { signal: AbortSignal.timeout(15000) })
  child.send({ root, trial })
  let result
  try {
    const [port] = await Promise.race([
      message,
      exit.then(() => {
        throw Error('Companion stopped before startup')
      }),
    ])
    assert(Number.isInteger(port) && port > 0 && port < 65536)
    const work = await Promise.allSettled(
      [chromium, firefox, webkit].map((engine) =>
        checkBrowser(engine, root, origin, 'http://127.0.0.1:' + port, trial, backup),
      ),
    )
    result = work.map((r) => {
      if (r.status === 'rejected') throw r.reason
      const { ready, ...rest } = r.value
      return { ...rest, startToDisplayMs: ready - before }
    })
  } finally {
    if (child.connected) child.disconnect()
    const timer = setTimeout(() => child.kill('SIGTERM'), 10000)
    const [code] = await exit
    clearTimeout(timer)
    assert.equal(code, 0)
  }
  const store = new Journal(join(root, 'local'))
  try {
    const m = store.state.model
    verify('local', m, trial, checkLocalImages(store.directory, m))
    console.log(
      JSON.stringify({
        time: new Date().toISOString(),
        round: trial.round,
        branded,
        mode: expected(trial),
        source: m.error ?? 'connected',
        episodes: m.incidents.length,
        reports: m.reports.length,
        checkedImages: m.reports.length,
        engines: result,
      }),
    )
  } finally {
    store.close()
  }
}

async function drill() {
  const data = blank('en')
  data.model = configuredModel()
  if (branded) active(data.model).theme = theme
  const backup = Buffer.from(JSON.stringify((await fresh(phrase, portable(data))).e))
  const { server, origin } = await serve()
  const root = mkdtempSync(join(tmpdir(), 'nocloop-boot-'))
  try {
    const store = new Journal(join(root, 'local'))
    try {
      store.write({ ...store.state, model: { ...data.model, revision: 1 } })
    } finally {
      store.close()
    }
    const trial: Trial = { round: 0, origin: Date.now() - 40000, recovered: null }
    for (; trial.round <= 12; trial.round++) {
      if (trial.round) await delay(61000) // Independent real quota windows, including after the synthetic 429.
      if (trial.round === 11) trial.recovered = Date.now() - 1000
      await round(root, origin, trial, backup)
    }
    assert.equal(savedReports.size, 24)
  } finally {
    server.close()
    rmSync(root, { recursive: true, force: true })
  }
}
if (process.argv.includes('--fixture-service')) await companion()
else await drill()
