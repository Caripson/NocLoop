import { test, expect, type Page, type BrowserContext } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { brand } from '../brand.ts'
import { uploadLogo } from './theme.fixture.ts'
const origin = 'http://127.0.0.1:4187'
const token = 'only-TEST-KEY-012345',
  phrase = 'testing the vault for this device'
const base = origin + brand.base
async function fake(c: BrowserContext, names = ['TESTCANARY']) {
  const info = {
    calls: 0,
    state: 'UP',
    bad: false,
    violations: [] as string[],
    holdMonitor: undefined as Promise<void> | undefined,
  }
  await c.route('**/*', async (r) => {
    const req = r.request(),
      u = new URL(req.url()),
      headers = await req.allHeaders()
    if (u.origin === origin) {
      if (
        req.method() !== 'GET' ||
        headers.authorization ||
        u.search ||
        req.postData() ||
        u.href.includes(token)
      )
        info.violations.push('host')
      return r.continue()
    }
    if (
      u.origin !== 'https://api.uptimerobot.com' ||
      req.method() !== 'GET' ||
      headers.authorization !== 'Bearer ' + token ||
      headers.cookie ||
      headers.referer
    ) {
      info.violations.push('external')
      return r.abort()
    }
    info.calls++
    if (u.pathname === '/v3/monitors' && info.holdMonitor) await info.holdMonitor
    const mon = {
      id: 123,
      status: info.state,
      interval: 300,
      url: 'DO-NOT-STORE',
    }
    const down = info.state === 'DOWN'
    const event = {
      id: '12345',
      monitor: { id: 123 },
      type: 'Downtime',
      cause: 502,
      startedAt: '2026-01-01T00:00:00Z',
      resolvedAt: down ? null : '2026-01-01T00:03:00Z',
      status: down ? 'Open' : 'Resolved',
    }
    const route = u.pathname.replace('/v3/', '')
    if (info.bad) return r.fulfill({ status: 429, headers: { 'Retry-After': '60' } })
    if (route.includes('/stats/')) return r.fulfill({ status: 403 })
    if (route === 'incidents/12345') return r.fulfill({ json: event })
    if (route === 'monitors') {
      const offset = Number(u.searchParams.get('cursor') ?? 0)
      const data = names
        .slice(offset, offset + 100)
        .map((friendlyName, i) => ({ ...mon, id: mon.id + i + offset, friendlyName }))
      const nextLink = offset + data.length < names.length ? '?cursor=' + (offset + data.length) : null
      return r.fulfill({ json: { data, nextLink } })
    }
    const data =
      route === 'incidents' && u.searchParams.has('status') && down
        ? names.map((_, i) => ({ ...event, id: String(12345 + i), monitor: { id: 123 + i } }))
        : []
    return r.fulfill({ json: { data, nextLink: null } })
  })
  return info
}
async function connect(p: Page) {
  await p.goto(base + 'app/#en')
  await p.locator('[name=phrase]').fill(phrase)
  await p.locator('[name=repeat]').fill(phrase)
  await p.getByRole('button', { name: 'Create vault', exact: true }).click()
  await p.locator('[name=token]').fill(token)
  await p.getByRole('checkbox').check()
  await p.getByRole('button', { name: 'Connect', exact: true }).click()
}
async function create(p: Page) {
  await connect(p)
  await p.getByRole('button', { name: 'Select all', exact: true }).click()
  await p.getByRole('button', { name: 'Start wallboard' }).click()
  await expect(p.locator('.wall')).toContainText('TESTCANARY')
}
test('filtered monitor actions leave other customers alone and surface earlier choices', async ({
  page,
  context,
}) => {
  const account = await fake(context, ['North API', 'South private', 'North timesheets'])
  await connect(page)
  const search = page.getByRole('searchbox', { name: 'Search monitors' })
  const start = page.getByRole('button', { name: 'Start wallboard' })
  const add = page.getByRole('button', { name: 'Select matches' })
  const summary = page.locator('.result-summary')
  await search.fill(' South ')
  await add.click()
  await search.fill('north')
  await expect(page.locator('.checklist .check')).toHaveCount(2)
  await expect(summary).toContainText('Selected outside this search · 1')
  await add.click()
  await expect(page.getByRole('heading', { name: 'Select services · 3 / 200' })).toBeVisible()
  await page.getByRole('button', { name: 'Clear matches' }).click()
  await expect(page.locator('.checklist :checked')).toHaveCount(0)
  await expect(summary).toContainText('Selected outside this search · 1')
  await search.fill('Not in the list')
  await expect(add).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Clear matches' })).toBeDisabled()
  await expect(summary).toContainText('Matches · 0')
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(page.getByRole('checkbox', { name: /South private/ })).toBeChecked()
  await page.getByRole('button', { name: 'Clear selection' }).click()
  await expect(start).toBeDisabled()
  await search.fill('nORTh')
  await add.click()
  await expect(summary).not.toContainText('Selected outside')
  await start.click()
  const wall = page.locator('.wall')
  await expect(wall).toContainText('North API')
  await expect(wall).toContainText('North timesheets')
  await expect(wall).not.toContainText('South private')
  await page.reload()
  await unlock(page)
  await expect(wall).toContainText('North API')
  await expect(wall).not.toContainText('South private')
  expect(account.violations).toEqual([])
})

test('a provider refresh must not silently drop a monitor during first setup', async ({ page, context }) => {
  const names = ['Team A', 'Team B']
  const account = await fake(context, names)
  await connect(page)
  await page.getByRole('button', { name: 'Select all', exact: true }).click()
  await expect(page.locator('.checklist :checked')).toHaveCount(2)
  names.pop()
  await page.evaluate(() => document.dispatchEvent(new Event('resume')))
  await expect(page.locator('.checklist input')).toHaveCount(1)
  await expect(page.getByRole('alert')).toContainText('missing from the latest list')
  const start = page.getByRole('button', { name: 'Start wallboard' })
  await expect(start).toBeDisabled()
  await page.getByRole('button', { name: 'Clear selection' }).click()
  await page.getByRole('checkbox', { name: /Team A/ }).check()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(start).toBeEnabled()
  expect(account.violations).toEqual([])
})
test('the setup loading message ends on the first monitor list', async ({ page, context }) => {
  const account = await fake(context)
  let release!: () => void
  account.holdMonitor = new Promise<void>((done) => {
    release = done
  })
  try {
    await connect(page)
    await expect(page.locator('.forms .pending-sync')).toHaveText('Loading monitors…')
    await expect(page.locator('.notice')).toHaveCount(0)
  } finally {
    release()
  }
  await expect(page.locator('.checklist')).toBeVisible()
  await expect(page.locator('.forms .pending-sync')).toHaveCount(0)
  await expect(page.locator('.notice')).toHaveCount(0)
  expect(account.violations).toEqual([])
})
test('rate limiting on first connection replaces loading with a warning', async ({ page, context }) => {
  const account = await fake(context)
  account.bad = true
  await connect(page)
  await expect(page.getByRole('alert')).toContainText('API rate limited')
  await expect(page.locator('.forms .pending-sync,.forms .notice,.checklist')).toHaveCount(0)
  expect(account.violations).toEqual([])
})
test('large accounts require a deliberate selection across provider pages, with no silent cut-off', async ({
  page,
  context,
}) => {
  const account = await fake(context, [
    ...Array.from({ length: 200 }, (_, i) => 'Team A item ' + (i + 1)),
    'Team B',
  ])
  await connect(page)
  const search = page.getByRole('searchbox', { name: 'Search monitors' })
  const count = page.getByRole('heading', { name: /Select services/ })
  const add = page.getByRole('button', { name: 'Select matches' })
  await expect(page.locator('.checklist input')).toHaveCount(201)
  await expect(page.getByRole('button', { name: 'Select all', exact: true })).toBeDisabled()
  await expect(page.locator('.selection-limit')).toContainText('exceed the limit')
  await expect(count).toContainText('0 / 200')
  await search.fill('Team B')
  await add.click()
  await search.fill('Team A')
  await expect(count).toContainText('1 / 200')
  await expect(add).toBeDisabled()
  await search.fill('Team B')
  await page.getByRole('button', { name: 'Clear matches' }).click()
  await search.fill('Team A')
  await add.click()
  await expect(page.locator('.checklist input:checked')).toHaveCount(200)
  await expect(count).toContainText('200 / 200')
  await search.fill('Team B')
  await expect(page.locator('.checklist input')).toBeDisabled()
  await expect(page.locator('.checklist input')).not.toBeChecked()
  await page.getByRole('button', { name: 'Clear search' }).click()
  await page.locator('.checklist input').first().uncheck()
  await page.getByRole('checkbox', { name: /Team B/ }).check()
  await expect(count).toContainText('200 / 200')
  expect(account.violations).toEqual([])
})
async function unlock(p: Page, pass = phrase) {
  await p.locator('[name=phrase]').fill(pass)
  await p.getByRole('button', { name: 'Unlock', exact: true }).click()
}
async function inspect(p: Page) {
  return p.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => {
      const r = indexedDB.open('nocloop-v1')
      r.onsuccess = () => ok(r.result)
    })
    const e = await new Promise<Record<string, unknown>>((ok) => {
      const r = db.transaction('vault').objectStore('vault').get('current')
      r.onsuccess = () => ok(r.result)
    })
    db.close()
    return {
      serialized: JSON.stringify(e),
      iv: e.iv,
      cache: (await caches.keys()).length,
      storage: localStorage.length + sessionStorage.length,
    }
  })
}
test('real entry and separate simulation at both mount points', async ({ page, context }) => {
  const f = await fake(context)
  for (const mount of [origin + '/', base])
    for (const l of ['sv', 'en']) {
      await page.goto(mount + (l === 'sv' ? 'sv/' : ''))
      await expect(page.locator('input')).toHaveCount(0)
      await page.locator('.actions .primary').click()
      await expect(page).toHaveURL(mount + 'app/#' + l)
      await expect(page.locator('input[name=repeat]')).toBeVisible()
      await page.reload()
      await expect(page.locator('input[name=repeat]')).toBeVisible()
      await page.goto(mount + 'demo/#' + l)
      await page.getByText(/P2 ·/).first().click()
      await expect(page.locator('.wall')).toHaveAttribute('data-mode', 'incident')
      await page.getByRole('button', { name: l === 'sv' ? 'Återställning' : 'Recovery', exact: true }).click()
      await expect(page.locator('.wall')).toHaveAttribute('data-mode', 'recovery')
    }
  expect(f.calls).toBe(0)
  expect(f.violations).toEqual([])
})
test('browser loop, private persistence and lock', async ({ page, context }) => {
  const f = await fake(context)
  await create(page)
  await expect(page.locator('.wall')).toContainText('Reported up')
  const data = await inspect(page)
  for (const text of [token, 'TESTCANARY', phrase, 'DO-NOT-STORE'])
    expect(data.serialized.includes(text)).toBe(false)
  expect(data.cache + data.storage).toBe(0)
  const other = await context.newPage()
  await other.goto(base + 'app/#en')
  const count = f.calls
  await unlock(other)
  await expect(other.locator('.wall')).toBeVisible()
  expect(f.calls).toBe(count)
  await page.getByRole('button', { name: 'Lock', exact: true }).click()
  await expect(other.locator('[name=phrase]')).toBeVisible()
  await other.close()
  await unlock(page, 'incorrect test passphrase')
  await expect(page.getByRole('alert')).toBeVisible()
  f.state = 'DOWN'
  await unlock(page)
  await expect(page.locator('.wall')).toHaveAttribute('data-mode', 'incident')
  await expect(page.locator('.wall')).toContainText('Confirmed outage')
  expect((await inspect(page)).iv).not.toEqual(data.iv)
  f.state = 'UP'
  // A new provider window after the operator returns.
  await page.clock.install({ time: new Date(Date.now() + 65000) })
  await page.reload()
  await expect(page.locator('.wall')).toHaveCount(0)
  await unlock(page)
  await expect(page.locator('.wall')).toHaveAttribute('data-mode', 'recovery')
  await page.getByRole('button', { name: 'Settings' }).click()
  await unlock(page)
  await page.getByRole('button', { name: 'Reports' }).click()
  await expect(page.locator('.report')).toBeVisible()
  await expect
    .poll(() => page.locator('.report').evaluate((x) => (x as HTMLImageElement).naturalWidth))
    .toBe(1600)
  expect(f.violations).toEqual([])
})
test('accessible landing, setup and demo', async ({ page, context }) => {
  await fake(context)
  for (const path of ['', 'app/', 'demo/']) {
    await page.goto(base + path)
    if (path === 'app/') await page.locator('input[name=repeat]').waitFor()
    if (path === 'demo/') await page.getByRole('button', { name: 'Pause', exact: true }).click()
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(result.violations.map((v) => [path, v.id, v.nodes.map((n) => n.target)])).toEqual([])
  }
})
test('a closing primary yields leadership, explicit lock reaches all tabs', async ({ page, context }) => {
  const f = await fake(context)
  await create(page)
  const secondary = await context.newPage()
  await secondary.goto(base + 'app/#en')
  await unlock(secondary)
  await expect(secondary.getByText(/Viewer ·/)).toBeVisible()
  await expect(secondary.locator('.wall')).toContainText('Reported up')
  const before = f.calls
  f.state = 'DOWN'
  await page.close()
  await expect(secondary.getByRole('button', { name: 'Settings' })).toBeVisible()
  await expect(secondary.locator('.wall')).toHaveAttribute('data-mode', 'incident')
  expect(f.calls).toBeGreaterThan(before)
  expect(f.violations).toEqual([])
})
test('a saved theme cannot confirm a suspended source in either tab', async ({ page, context }) => {
  const f = await fake(context)
  await create(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  await unlock(page)
  await page.getByRole('button', { name: 'Theme', exact: true }).click()
  await page.locator('[name=displayTitle]').fill('Dispatch')
  const viewer = await context.newPage()
  await viewer.goto(base + 'app/#en')
  await unlock(viewer)
  await expect(viewer.locator('.wall')).toContainText('Reported up')
  const before = f.calls
  await page.evaluate(() => document.dispatchEvent(new Event('freeze')))
  await expect(page.locator('.forms > .warning')).toContainText('Waiting for fresh data')
  await page.getByRole('button', { name: 'Save theme' }).click()
  await expect(page.locator('.notice')).toHaveText('Done')
  await expect(page.locator('.forms > .warning')).toContainText('Waiting for fresh data')
  await expect(viewer.locator('.wall .caution')).toContainText('Waiting for fresh data')
  expect(f.calls).toBe(before)
  f.state = 'DOWN'
  await page.evaluate(() => document.dispatchEvent(new Event('resume')))
  await expect(viewer.locator('.wall')).toHaveAttribute('data-mode', 'incident')
  await expect(viewer.locator('.wall-identity')).toHaveText('Dispatch')
  await expect(page.locator('.forms > .warning')).toHaveCount(0)
  expect(f.violations).toEqual([])
})
test('a queued theme commit keeps a simultaneous provider confirmation and both survive reload', async ({
  page,
  context,
}) => {
  const f = await fake(context)
  await create(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  await unlock(page)
  await page.getByRole('button', { name: 'Theme', exact: true }).click()
  await page.locator('[name=displayTitle]').fill('Gate operations')
  let release!: () => void
  const gate = new Promise<void>((ok) => {
    release = ok
  })
  const pending = page.waitForRequest((req) =>
    req.url().startsWith('https://api.uptimerobot.com/v3/monitors?'),
  )
  f.holdMonitor = gate
  f.state = 'DOWN'
  try {
    await page.evaluate(() => document.dispatchEvent(new Event('resume')))
    await pending
    await page.getByRole('button', { name: 'Save theme' }).click()
    await expect(page.getByRole('button', { name: 'Save theme' })).toBeDisabled()
  } finally {
    release()
  }
  await expect(page.locator('.notice')).toHaveText('Done')
  await page.getByRole('button', { name: 'Wallboard', exact: true }).click()
  const confirm = async () => {
    await expect(page.locator('.wall')).toHaveAttribute('data-mode', 'incident')
    await expect(page.locator('.wall-identity')).toHaveText('Gate operations')
  }
  await confirm()
  await page.reload()
  await unlock(page)
  await confirm()
  expect(f.violations).toEqual([])
})
test('a clock rollback does not acknowledge a discarded theme', async ({ page, context }) => {
  const f = await fake(context)
  await create(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  await unlock(page)
  await page.getByRole('button', { name: 'Theme', exact: true }).click()
  await page.locator('[name=displayTitle]').fill('Not committed')
  await page.clock.setFixedTime(new Date(Date.now() - 60000))
  // The wall clock check can insert a banner as the form moves.
  await page.getByRole('button', { name: 'Save theme' }).press('Enter')
  await expect(page.locator('.notice')).toContainText('Check the device clock')
  await expect(page.locator('.notice')).toHaveAttribute('role', 'alert')
  await expect(page.locator('.notice')).toHaveClass(/save-error/)
  await page.getByRole('button', { name: 'Wallboard', exact: true }).click()
  await expect(page.locator('.wall-identity')).toHaveCount(0)
  expect(f.violations).toEqual([])
})
test('unreadable provider, no healthy fallback and no login loop', async ({ page, context }) => {
  const f = await fake(context)
  await create(page)
  f.bad = true
  await page.reload()
  await unlock(page)
  await expect(page.locator('.caution')).toContainText('API rate limited')
  const count = f.calls
  await page.reload()
  await unlock(page)
  await expect(page.locator('.caution')).toContainText('API rate limited')
  expect(f.calls).toBe(count)
  expect(f.violations).toEqual([])
})
test('service map, acknowledgement, history, scoped preview and explicit PNG', async ({ page, context }) => {
  const f = await fake(context)
  await create(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  await unlock(page)
  await page.getByRole('button', { name: 'Services' }).click()
  for (const [name, text] of Object.entries({
    alias: 'Public alias',
    owner: 'Ops role',
    contact: 'RECIPIENT-CANARY',
    route: 'Mail service',
    by: 'Synthetic operator',
    note: 'NOTE-CANARY',
  })) {
    await page.locator('[name=' + name + ']').fill(text)
  }
  await page.locator('[name=approved]').check()
  await page.getByRole('button', { name: 'Save service' }).click()
  await expect(page.locator('.notice')).toHaveText('Done')
  await page.getByRole('button', { name: 'Wallboard' }).click()
  await expect(page.locator('.wall')).toContainText('Public alias')
  await expect(page.locator('.wall')).not.toContainText('CANARY')
  f.state = 'DOWN'
  await page.reload()
  await unlock(page)
  await expect(page.locator('.wall')).toHaveAttribute('data-mode', 'incident')
  await page.getByRole('button', { name: 'Settings' }).click()
  await unlock(page)
  await page.getByRole('button', { name: 'Incidents' }).click()
  await page.locator('[name=by]').fill('On call')
  await page.locator('[name=note]').fill('Private note')
  await page.getByRole('button', { name: 'Acknowledge' }).click()
  await expect(page.getByText(/Acknowledged/)).toBeVisible()
  await page.getByRole('button', { name: 'Reports' }).click()
  await page.locator('[aria-label=Audience]').selectOption('supplier')
  await expect(page.getByText('Review recipient · RECIPIENT-CANARY · Mail service')).toBeVisible()
  const text = await page.locator('pre').textContent()
  expect(text).toContain('Public alias')
  expect(text).not.toMatch(/CANARY|Ops role|Private note|On call/)
  await expect(page.getByRole('button', { name: 'PNG' })).toBeDisabled()
  await page.getByRole('checkbox').check()
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'PNG' }).click()
  const download = await file
  const bytes = (await import('node:fs')).readFileSync(await download.path())
  expect(bytes.readUInt32BE(16)).toBe(1600)
  expect(bytes.readUInt32BE(20)).toBe(900)
  expect(download.suggestedFilename()).toMatch(/^nocloop-[0-9a-f-]+\.png$/)
  await page.evaluate(() => {
    HTMLCanvasElement.prototype.toBlob = (callback) => callback(null)
  })
  await page.getByRole('button', { name: 'PNG' }).click()
  await expect(page.getByRole('alert')).toContainText('Image unavailable')
  await expect(page.locator('pre')).toBeVisible()
  await expect(page.getByRole('button', { name: 'PNG' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'TXT' })).toBeEnabled()
  const jsonFile = page.waitForEvent('download')
  await page.getByRole('button', { name: 'JSON' }).click()
  const json = JSON.parse((await import('node:fs')).readFileSync(await (await jsonFile).path(), 'utf8'))
  expect(json.scope).toBe('supplier')
  expect(JSON.stringify(json)).not.toMatch(/CANARY|Ops role|Private note|On call|TEST-KEY/)
  await page.locator('[aria-label=Audience]').selectOption('customer')
  await expect(page.locator('pre')).not.toContainText('Mail service')
  await expect(page.locator('pre')).not.toContainText('Ops role')
  await expect(page.getByRole('button', { name: 'JSON' })).toBeDisabled()
  await page.getByRole('button', { name: 'Services' }).click()
  await expect(page.locator('[name=approved]')).toBeChecked()
  await page.locator('[name=contact]').fill('SECOND-RECIPIENT')
  await expect(page.locator('[name=approved]')).not.toBeChecked()
  await page.locator('[name=approved]').check()
  await page.locator('[name=by]').fill('Operator')
  await page.locator('[name=note]').fill('Change destination')
  await page.getByRole('button', { name: 'Save service' }).click()
  await expect(page.locator('.notice')).toHaveText('Done')
  await page.getByRole('button', { name: 'Reports' }).click()
  await expect(page.locator('option[value=supplier]')).toBeDisabled()
  await expect(page.locator('option[value=customer]')).toBeDisabled()
  expect((await inspect(page)).serialized).not.toMatch(/CANARY|Private note|Public alias/)
  expect(f.violations).toEqual([])
})
test('a saved palette stays fixed across system changes until the operator restores appearance', async ({
  page,
  context,
}) => {
  const f = await fake(context)
  await page.emulateMedia({ colorScheme: 'light' })
  await create(page)
  const board = page.locator('.wall')
  const editor = async () => {
    await page.getByRole('button', { name: 'Settings' }).click()
    await unlock(page)
    await page.getByRole('button', { name: 'Theme', exact: true }).click()
  }
  const save = async () => {
    await page.getByRole('button', { name: 'Save theme' }).click()
    await expect(page.locator('.notice')).toHaveText('Done')
    await page.getByRole('button', { name: 'Wallboard', exact: true }).click()
  }
  await expect(board).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await editor()
  const preview = page.locator('.theme-preview')
  await expect(preview).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(preview).toHaveCSS('background-color', 'rgb(11, 19, 34)')
  await expect(page.locator('.theme-following')).toBeVisible()
  await page.getByRole('button', { name: 'Graphite', exact: true }).click()
  await save()
  await expect(board).toHaveCSS('background-color', 'rgb(16, 20, 25)')
  await page.emulateMedia({ colorScheme: 'light' })
  await page.reload()
  await unlock(page)
  await expect(board).toHaveCSS('background-color', 'rgb(16, 20, 25)')
  await page.locator('.look-trigger').click()
  await expect(page.locator('.look-menu small')).toHaveText('The wallboard uses its saved theme.')
  await page.locator('.look-menu').getByRole('button', { name: 'Dark' }).click()
  await expect(board).toHaveCSS('background-color', 'rgb(16, 20, 25)')
  await editor()
  await page.getByRole('button', { name: 'Restore default' }).click()
  await save()
  await expect(board).toHaveCSS('background-color', 'rgb(11, 19, 34)')
  await page.locator('.look-trigger').click()
  await page.getByRole('button', { name: 'Use system setting' }).click()
  await expect(board).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  expect((await inspect(page)).storage).toBe(0)
  expect(f.violations).toEqual([])
})
test('screen theme validates the logo, stays in the vault, respects lock and restores defaults', async ({
  page,
  context,
}) => {
  const f = await fake(context)
  await create(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  await unlock(page)
  const editor = page.getByRole('button', { name: 'Theme', exact: true })
  await editor.click()
  await page.getByRole('button', { name: 'Light', exact: true }).click()
  await page.locator('[name=accent]').fill('#faf8f3')
  await expect(page.getByText('For readability', { exact: false })).toBeVisible()
  await page.locator('[name=accent]').fill('#88340b')
  await page.locator('[name=displayTitle]').fill('Fjord studio')
  await page
    .locator('#profile-logo')
    .setInputFiles({ name: 'ignore.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg></svg>') })
  await expect(page.getByRole('alert')).toContainText('Cannot read')
  const data = await uploadLogo(page)
  await page.getByText('White backing for the logo').click()
  await page.getByRole('button', { name: 'Save theme' }).click()
  await expect(page.locator('.notice')).toHaveText('Done')
  await page.getByRole('button', { name: 'Wallboard', exact: true }).click()
  const identity = page.locator('.wall-identity')
  await expect(identity).toHaveText('Fjord studio')
  await expect(page.locator('.wall')).toHaveCSS('background-color', 'rgb(250, 248, 243)')
  await expect(page.locator('.wall-head strong')).toHaveCSS('color', 'rgb(136, 52, 11)')
  const saved = await inspect(page)
  expect(saved.serialized).not.toMatch(/Fjord studio|PRIVATE-file|#88340b|image\/png/)
  expect(saved.serialized).not.toContain(data!)
  await page.reload()
  await expect(identity).toHaveCount(0)
  await unlock(page)
  await expect(identity.locator('img.plate')).toHaveAttribute('src', data!)
  await page.getByRole('button', { name: 'Settings' }).click()
  await unlock(page)
  await editor.click()
  await page.getByRole('button', { name: 'Restore default' }).click()
  await page.getByRole('button', { name: 'Save theme' }).click()
  await expect(page.locator('.notice')).toHaveText('Done')
  await page.getByRole('button', { name: 'Wallboard', exact: true }).click()
  await expect(identity).toHaveCount(0)
  expect(f.violations).toEqual([])
})
test.describe('maintenance', () => {
  test.use({ timezoneId: 'Europe/Stockholm' })
  test('requires an unambiguous civil time and previews UTC before saving', async ({ page, context }) => {
    await fake(context)
    await create(page)
    await page.getByRole('button', { name: 'Settings' }).click()
    await unlock(page)
    await page.getByRole('button', { name: 'Services' }).click()
    const zone = page.locator('[name=maintenanceZone]'),
      from = page.locator('[name=from]'),
      to = page.locator('[name=to]')
    await expect(zone).toHaveValue('Europe/Stockholm')
    await from.fill('2026-03-29T02:25')
    await to.fill('2026-03-29T03:30')
    await expect(page.getByText('For skipped or repeated', { exact: false })).toBeVisible()
    await from.fill('2026-03-28T23:30')
    await expect(page.getByText('2026-03-28 22:30 — 2026-03-29 01:30 UTC · 03:00:00')).toBeVisible()
    await from.fill('2026-10-25T02:25')
    await to.fill('2026-10-25T03:30')
    await expect(page.getByText('For skipped or repeated', { exact: false })).toBeVisible()
    await zone.selectOption('UTC')
    await expect(page.getByText('2026-10-25 02:25 — 2026-10-25 03:30 UTC · 01:05:00')).toBeVisible()
    await page.locator('[name=by]').fill('Operator')
    await page.locator('[name=note]').fill('Testing DST')
    await page.getByRole('button', { name: 'Save service' }).click()
    await expect(page.locator('.notice')).toHaveText('Done')
    await expect(zone).toHaveValue('UTC')
    await expect(from).toHaveValue('2026-10-25T02:25')
  })
})
test('active warnings and save confirmations follow a language change', async ({ page, context }) => {
  await fake(context)
  await page.goto(base + 'app/#sv')
  await page.locator('[name=phrase]').fill(phrase)
  await page.locator('[name=repeat]').fill(phrase + '!')
  await page.locator('.login form button').click()
  await expect(page.getByRole('alert')).toContainText('Lösenfraserna måste vara lika')
  await page.locator('select.lang').selectOption('en')
  await expect(page.getByRole('alert')).toHaveText('Use matching passphrases of at least 12 characters.')
  await create(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  await unlock(page)
  await page.getByRole('button', { name: 'Displays' }).click()
  for (const [before, after, submit, saved] of [
    ['Language', 'sv', 'Save and activate', 'Klart'],
    ['Språk', 'en', 'Spara och aktivera', 'Done'],
  ] as const) {
    await page.getByRole('combobox', { name: before, exact: true }).selectOption(after)
    await page.locator('[name=by]').fill('Operator')
    await page.locator('[name=note]').fill('Language preference')
    await page.getByRole('button', { name: submit, exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', after)
    await expect(page.locator('.notice')).toHaveText(saved)
  }
})
test('manual profile switch requires new unlock and retains Swedish playlist', async ({ page, context }) => {
  await fake(context)
  await create(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  await unlock(page)
  await page.getByRole('button', { name: 'Displays' }).click()
  await page.getByRole('button', { name: 'New profile' }).click()
  await page.getByLabel('Language').selectOption('sv')
  await page.getByText(/Permitted services/).click()
  await page.getByText(/Main · TESTCANARY/).click()
  await page.getByLabel('Seconds 1').fill('55')
  await page.locator('[name=by]').fill('Operator')
  await page.locator('[name=note]').fill('Second TV')
  await page.getByRole('button', { name: 'Save and activate' }).click()
  await unlock(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'sv')
  await expect(page.locator('.tv-bar')).toContainText('Webbläsare')
  await expect(page.locator('.wall')).toContainText('Patrull')
  await expect(page.locator('.tv-bar')).toContainText('TV 2')
  await expect(page.locator('.wall-head')).toContainText(/5[0-5] s/)
  await page.getByRole('button', { name: 'Inställningar' }).click()
  await expect(page.locator('.language-name')).toHaveText('Svenska')
  await expect(page.locator('.login')).toContainText('Öppna inställningar')
  await expect(page).toHaveURL(base + 'app/#en')
  await page.locator('select.lang').selectOption('en')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.locator('.tv-bar')).toContainText('Webbläsare')
  await page.getByRole('button', { name: 'Lås', exact: true }).click()
  await expect(page.locator('.language-name')).toHaveText('English')
  await expect(page.locator('.login')).toContainText('Unlock your vault')
})

test('live-style statistics start immediately and a single chart is saved without hiding other outages', async ({
  page,
  context,
}) => {
  const account = await fake(context, ['Shop', 'Billing', 'Orders', 'Status'])
  const calls: string[] = []
  await context.route('https://api.uptimerobot.com/v3/monitors/*/stats/*', async (r) => {
    const url = new URL(r.request().url())
    const id = Number(url.pathname.split('/')[3])
    calls.push(url.pathname)
    if (url.pathname.endsWith('/uptime'))
      return r.fulfill({ json: { uptime: 99.98, total_downtime_seconds: 17, incident_count: 1 } })
    const end = Date.parse(url.searchParams.get('to')!)
    const time_series = Array.from({ length: 288 }, (_, i) => ({
      timestamp: new Date(end - (287 - i) * 300000).toISOString(),
      value: id + (i % 5),
    }))
    return r.fulfill({
      json: { summary: { avg: id + 2, min: id, max: id + 4 }, data_points: 288, time_series },
    })
  })
  await connect(page)
  await page.getByRole('button', { name: 'Select all', exact: true }).click()
  await page.getByRole('button', { name: 'Start wallboard' }).click()
  const wall = page.locator('.wall')
  await expect(wall.locator('.latency-mini')).toHaveCount(4)
  expect(calls).toHaveLength(4)
  await expect(wall.locator('.next-item')).toContainText('Shop')
  await wall.getByRole('button', { name: 'Open chart · Billing' }).click()
  await expect(wall.locator('h1')).toHaveText('Billing')
  await expect(wall.locator('.detail-stats')).toContainText('126 ms')
  await expect(wall.locator('.wall-head')).toContainText('Paused')
  await wall.getByRole('button', { name: '6 h', exact: true }).click()
  await wall.getByRole('button', { name: 'Next view' }).click()
  await expect(wall.locator('h1')).toHaveText('Orders')
  expect(calls).toHaveLength(4)
  await page.getByRole('button', { name: 'Settings' }).click()
  await unlock(page)
  await page.getByRole('button', { name: 'Displays' }).click()
  const mode = page.getByRole('combobox', { name: 'Display mode' })
  await expect(mode).toHaveValue('tour')
  await mode.selectOption('single')
  await page.getByRole('combobox', { name: 'Display service' }).selectOption({ label: 'Main · Billing' })
  await page.getByLabel('Seconds per open incident').fill('6')
  await page.locator('[name=by]').fill('Operator')
  await page.locator('[name=note]').fill('Test service dashboard')
  await page.getByRole('button', { name: 'Save and activate' }).click()
  await expect(page.locator('.notice')).toHaveText('Done')
  await page.getByRole('button', { name: 'Wallboard', exact: true }).click()
  await expect(wall.locator('h1')).toHaveText('Billing')
  await expect(wall.locator('.next-item')).toHaveCount(0)
  await expect(wall.getByRole('button', { name: 'Next view' })).toHaveCount(0)
  await page.clock.install({ time: new Date(Date.now() + 65000) })
  await page.reload()
  await unlock(page)
  await expect(wall.locator('h1')).toHaveText('Billing')
  await expect(wall.locator('.detail-stats')).toContainText('99.98%')
  await expect(wall.locator('.detail-stats')).toContainText('17 s')
  account.state = 'DOWN'
  await page.clock.setFixedTime(new Date(Date.now() + 133000))
  await page.reload()
  await unlock(page)
  await expect(wall).toHaveAttribute('data-mode', 'incident')
  await expect(wall.locator('h1')).toHaveText('Shop')
  await expect(wall.locator('.incident-count')).toContainText('/ 4 open')
  await wall.getByRole('button', { name: 'Next open incident' }).click()
  await expect(wall.locator('h1')).toHaveText('Billing')
  expect(account.violations).toEqual([])
})
