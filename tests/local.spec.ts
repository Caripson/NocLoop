import { test, expect } from '@playwright/test'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { createServer } from 'node:http'
import { mime } from '../scripts/server.ts'
import { screen } from '../apps/companion/screens.ts'
import { replay } from '../fixtures/scenario.ts'
import { uploadLogo } from './theme.fixture.ts'
import { tmpdir } from 'node:os'
import { start, pairCode } from '../apps/companion/server.ts'
import { brand } from '../brand.ts'
test('silent heartbeat loss removes healthy styling within 15 s and a ready server recovers within 10 s', async ({
  page,
}) => {
  let first = true,
    ready = false
  const service = createServer((req, res) => {
    const url = req.url ?? ''
    if (url === '/api/v1/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' })
      res.write(': open\n\n')
      if (!first && !ready) return
      const model = screen(replay(first ? 0 : 35, 'en').m, 'fixture-only')
      first = false
      model.last = Date.now()
      for (const o of model.observations) {
        o.observed = model.last
        if (o.state === 'UP') o.success = model.last
      }
      res.write('event: snapshot\ndata: ' + JSON.stringify(model) + '\n\n')
      // Deliberately leave this connection open without a single heartbeat.
      return
    }
    const file =
      url === '/' ? 'local/index.html' : /^\/assets\/[a-zA-Z0-9_.-]+$/.test(url) ? url.slice(1) : ''
    if (!file || !mime[extname(file)]) return res.writeHead(404).end()
    res.writeHead(200, { 'Content-Type': mime[extname(file)] })
    res.end(readFileSync(join('dist-local', file)))
  })
  await new Promise<void>((resolve) => service.listen(0, '127.0.0.1', resolve))
  try {
    const addr = service.address()
    if (!addr || typeof addr === 'string') throw Error('Missing port')
    await page.goto('http://127.0.0.1:' + addr.port + '/')
    const up = page.locator('.metric.up')
    await expect(up.first()).toBeVisible()
    const before = performance.now()
    await page.waitForFunction(
      () => document.querySelector('.wall .caution')?.textContent?.includes('Disconnected'),
      null,
      { timeout: 15000 },
    )
    const warningMs = Math.round(performance.now() - before)
    expect(warningMs).toBeLessThanOrEqual(15000)
    await expect(up).toHaveCount(0)
    const restart = performance.now()
    ready = true
    await page.waitForFunction(
      () => document.querySelector('.wall h1')?.textContent === 'Customer portal',
      null,
      { timeout: 10000 },
    )
    const reconnectMs = Math.round(performance.now() - restart)
    expect(reconnectMs).toBeLessThanOrEqual(10000)
    console.log(JSON.stringify({ engine: test.info().project.name, warningMs, reconnectMs }))
    await expect(page.locator('.wall .caution')).toHaveCount(0)
  } finally {
    await page.close()
    service.closeAllConnections()
    service.close()
  }
})
test('anonymous TV and separate operator, SSE, background restart and recovery', async ({
  browser,
  page,
}) => {
  const directory = mkdtempSync(join(tmpdir(), 'nocloop-e2e-'))
  let state = 'DOWN'
  const opts = {
    directory,
    port: 0,
    token: 'FAKE-local-token',
    fetch: async (url: RequestInfo | URL) => {
      const u = new URL(String(url))
      const mon = { id: 1, friendlyName: 'Local Synthetic', status: state, interval: 300 }
      const i = {
        id: 'i42',
        startedAt: '2026-01-01T00:00:00Z',
        monitor: { id: 1 },
        cause: 500,
        type: 'Downtime',
        status: state === 'UP' ? 'Resolved' : 'Open',
        resolvedAt: state === 'UP' ? '2026-01-01T00:03:00Z' : null,
      }
      if (u.pathname.endsWith('/i42')) return Response.json(i)
      if (u.pathname.includes('/stats/')) return new Response(null, { status: 403 })
      return Response.json({
        data: u.pathname.endsWith('/monitors') ? [mon] : state === 'DOWN' ? [i] : [],
        nextLink: null,
      })
    },
  }
  let service = await start(opts)
  const port = service.port
  const origin = 'http://127.0.0.1:' + port
  const admin = await browser.newPage()
  try {
    await page.goto(origin)
    await expect(page.locator('.wall')).toBeVisible()
    await expect(page.locator('body')).not.toContainText('Local Synthetic')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page).toHaveTitle(brand.name + ' · Companion')
    await admin.goto(origin)
    await admin.getByText('Pair', { exact: true }).click()
    await admin.locator('select.lang').selectOption('sv')
    await expect(admin.locator('html')).toHaveAttribute('lang', 'sv')
    await expect(admin).toHaveTitle(brand.name + ' · Lokal tjänst')
    await expect(admin.locator('h1')).toHaveText('Öppna operatörsläget')
    await expect(page).toHaveTitle(brand.name + ' · Companion')
    await admin.locator('select.lang').selectOption('en')
    await expect(admin).toHaveTitle(brand.name + ' · Companion')
    await admin.locator('input[name=code]').fill(pairCode(directory))
    await admin.getByText('Pair', { exact: true }).click()
    await admin.getByRole('button', { name: 'Theme', exact: true }).click()
    await admin.getByRole('button', { name: 'Ocean', exact: true }).click()
    await admin.locator('[name=displayTitle]').fill('Fjord Sverige')
    const logo = await uploadLogo(admin)
    await admin.getByRole('button', { name: 'Save theme' }).click()
    await expect(page.locator('.wall-identity')).toHaveText('Fjord Sverige')
    await admin.getByRole('button', { name: 'Source', exact: true }).click()
    await admin.getByText('Select all', { exact: true }).click()
    await admin.getByText('Start wallboard', { exact: true }).click()
    await expect(page.locator('.wall')).toHaveAttribute('data-mode', 'incident')
    await admin.close()
    await service.close()
    await expect(page.locator('.wall .caution')).toBeVisible({ timeout: 15000 })
    state = 'UP'
    service = await start({ ...opts, port })
    await expect(page.locator('.wall')).toHaveAttribute('data-mode', 'recovery', { timeout: 10000 })
    await expect(page.locator('.wall-identity img')).toHaveAttribute('src', logo!)
    await expect(page.locator('.wall')).toHaveCSS('background-color', 'rgb(9, 36, 60)')
  } finally {
    await admin.close()
    await page.close()
    await service.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
