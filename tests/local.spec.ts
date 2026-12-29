import { test, expect } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { start, pairCode } from '../apps/companion/server.ts'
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
    await admin.goto(origin)
    await admin.getByText('Parkoppla', { exact: true }).click()
    await admin.locator('input[name=code]').fill(pairCode(directory))
    await admin.getByText('Parkoppla', { exact: true }).click()
    await admin.getByText('Välj alla', { exact: true }).click()
    await admin.getByText('Starta driftvy', { exact: true }).click()
    await expect(page.locator('.wall')).toHaveAttribute('data-mode', 'incident')
    await admin.close()
    await service.close()
    await expect(page.locator('.wall .caution')).toBeVisible({ timeout: 15000 })
    state = 'UP'
    service = await start({ ...opts, port })
    await expect(page.locator('.wall')).toHaveAttribute('data-mode', 'recovery', { timeout: 10000 })
  } finally {
    await admin.close()
    await page.close()
    await service.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
