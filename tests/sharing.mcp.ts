import { test, expect, type Page } from '@playwright/test'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { brand } from '../brand.ts'
import { start, pairCode } from '../apps/companion/server.ts'
import { toolNames } from '../packages/contracts/mcp.ts'

const key = 'only-TEST-KEY-012345'
const phrase = 'this password is only a test'
const monitor = 'TESTCANARY site label'
const source = 'https://nocloop-preview.github.io' + brand.base
const connector = 'http://127.0.0.1:4197'
const preview = 'http://127.0.0.1:4187' + brand.base
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
function payload(url: URL) {
  if (url.pathname.includes('/stats/')) return { status: 403, body: {} }
  const incident = {
    id: 'case45',
    monitor: { id: 123 },
    type: 'Downtime',
    cause: 502,
    startedAt: '2026-01-01T00:00:00Z',
    resolvedAt: null,
    status: 'Open',
  }
  if (url.pathname.endsWith('/case45')) return { status: 200, body: incident }
  const first = { id: 123, friendlyName: monitor, status: 'DOWN', interval: 300, url: 'DO-NOT-STORE' }
  const data = url.pathname.endsWith('/monitors')
    ? [first, { ...first, id: 124, friendlyName: 'Hidden other customer', status: 'UP' }]
    : [incident]
  return { status: 200, body: { data, nextLink: null } }
}
async function configure(page: Page, local?: { url: string; code: () => string }) {
  const violations: string[] = []
  const context = page.context()
  const observations = { calls: 0, connects: 0 }
  await context.route('**/*', async (r) => {
    const req = r.request()
    const url = new URL(req.url())
    const headers = await req.allHeaders()
    // WebKit exposes same-origin blob images to route handlers.
    if (
      url.protocol === 'blob:' &&
      url.origin === new URL(local?.url ?? source).origin &&
      req.resourceType() === 'image'
    )
      return r.continue()
    if (url.origin === connector) {
      observations.connects++
      if (req.method() !== 'GET' || headers.authorization || headers.cookie || headers.referer)
        violations.push('bridge headers')
      return r.continue()
    }
    if (local && url.origin === local.url) return r.continue()
    if (!local && url.href.startsWith(source)) {
      if (req.method() !== 'GET' || headers.authorization || url.search) violations.push('site request')
      return r.fulfill({ response: await page.request.get(preview + url.href.slice(source.length)) })
    }
    if (
      !local &&
      url.origin === 'https://api.uptimerobot.com' &&
      req.method() === 'GET' &&
      headers.authorization === 'Bearer ' + key
    ) {
      observations.calls++
      const { status, body } = payload(url)
      return r.fulfill({ status, json: body })
    }
    violations.push('unexpected ' + req.method() + ' ' + req.resourceType())
    return r.abort()
  })
  async function pair() {
    if (!local) throw Error()
    await button(page, 'Pair').click()
    await page.locator('[name=code]').fill(local.code())
    await button(page, 'Pair').click()
  }
  if (local) {
    await page.goto(local.url)
    await pair()
  } else {
    await page.goto(source + 'app/#en')
    await page.locator('[name=phrase]').fill(phrase)
    await page.locator('[name=repeat]').fill(phrase)
    await button(page, 'Create vault').click()
    await page.locator('[name=token]').fill(key)
    await page.getByRole('checkbox').check()
    await button(page, 'Connect').click()
  }
  await page.getByRole('searchbox').fill('TESTCANARY')
  await button(page, 'Select matches').click()
  await button(page, 'Start wallboard').click()
  await expect(page.locator('.wall')).toHaveAttribute('data-mode', 'incident')
  if (local) await pair()
  else {
    await button(page, 'Settings').click()
    await page.locator('[name=phrase]').fill(phrase)
    await button(page, 'Unlock').click()
  }
  await button(page, 'AI & MCP').click()
  await expect(button(page, 'Open connector')).toBeEnabled()
  expect(observations.connects).toBe(0)
  return { violations, observations }
}

for (const browserName of ['chromium', 'firefox', 'webkit'] as const) {
  test.describe(browserName, () => {
    for (const mode of ['pages', 'local']) {
      test(
        mode + ' shares with a real stdio client only on consent, and revokes on lock',
        async ({ playwright }) => {
          const browser = await playwright[browserName].launch({
            executablePath: browserName === 'firefox' ? process.env.PW_FIREFOX_PATH : undefined,
          })
          const page = await browser.newPage({ serviceWorkers: 'block' })
          const directory = mkdtempSync(join(tmpdir(), 'nocloop-mcp-'))
          const service =
            mode === 'local'
              ? await start({
                  directory,
                  port: 0,
                  token: key,
                  fetch: async (input) => {
                    const { status, body } = payload(new URL(String(input)))
                    return Response.json(body, { status })
                  },
                })
              : undefined
          const config = JSON.parse(
            execFileSync(process.execPath, ['apps/mcp/config.ts'], { encoding: 'utf8' }),
          ).mcpServers.nocloop
          const client = new Client({ name: 'nocloop-test', version: '1.0.0' })
          const transport = new StdioClientTransport({ ...config, cwd: directory, stderr: 'pipe' })
          let log = ''
          transport.stderr?.on('data', (data) => {
            log += String(data)
          })
          page.on('console', (message) => {
            log += message.text()
          })
          page.on('pageerror', (err) => {
            log += err.message
          })
          const ask = (name: string) => client.callTool({ name, arguments: {} })
          try {
            // Cover the initialization handshake as well as current discovery.
            await client.connect(transport, service ? { prior: { kind: 'legacy' } } : {})
            const { tools } = await client.listTools()
            expect(tools.map((t) => t.name).sort()).toEqual([...toolNames].sort())
            expect(
              tools.every((t) => t.annotations?.readOnlyHint && t.inputSchema.additionalProperties === false),
            ).toBe(true)
            const { violations, observations } = await configure(
              page,
              service
                ? { url: 'http://127.0.0.1:' + service.port, code: () => pairCode(directory) }
                : undefined,
            )
            expect((await ask('nocloop_status')).isError).toBe(true)
            const pending = page.waitForEvent('popup')
            await button(page, 'Open connector').click()
            const popup = await pending
            popup.on('console', (m) => {
              log += m.text()
            })
            await expect(popup.locator('#host')).toHaveText(new URL(page.url()).origin)
            expect((await ask('nocloop_status')).isError).toBe(true)
            await button(popup, 'Allow read access').click()
            await expect(page.locator('.mcp-on')).toBeVisible()
            const before = observations.calls
            const results = await Promise.all(toolNames.map(ask))
            await expect(page.locator('.mcp-panel')).toContainText('Successful reads · 3')
            for (const result of results) {
              expect(result.isError).toBeFalsy()
              expect(result.structuredContent).toMatchObject({ sharedServices: 1 })
            }
            expect(results[0].structuredContent).toMatchObject({ services: [{ service: 1, state: 'down' }] })
            expect(results[1].structuredContent).toMatchObject({
              incidents: [{ service: 1, acknowledged: false }],
            })
            expect(results[2].structuredContent).toMatchObject({ timings: [{ service: 1 }] })
            expect(observations.calls).toBe(before)
            expect(violations).toEqual([])
            const output = log + JSON.stringify(results)
            for (const value of [
              key,
              phrase,
              monitor,
              'Hidden other customer',
              'DO-NOT-STORE',
              'case45',
              'csrf',
              'TESTCANARY',
            ])
              expect(output.includes(value)).toBe(false)
            if (service) {
              await button(page, 'Wallboard').click()
              await expect(page.locator('.wall')).toBeVisible()
              expect((await ask('nocloop_status')).isError).toBeFalsy()
              await button(page, 'Stop MCP').click()
            } else if (browserName === 'firefox') {
              await page.close()
            } else {
              await button(page, 'Lock').click()
            }
            await expect.poll(() => popup.isClosed()).toBe(true)
            expect((await ask('nocloop_status')).isError).toBe(true)
          } finally {
            await client.close()
            await browser.close()
            await service?.close()
            rmSync(directory, { recursive: true, force: true })
          }
        },
      )
    }
  })
}
type WebTool = { name: string }
type BrowserTools = Document & {
  modelContext: {
    getTools: () => Promise<WebTool[]>
    executeTool: (tool: WebTool, input: object) => Promise<string>
  }
}
for (const flag of [
  '--enable-experimental-web-platform-features',
  '--enable-blink-features=WebMCP,WebMCPTesting',
]) {
  test('browser tools register on demand and disappear on revocation ' + flag, async ({ playwright }) => {
    const browser = await playwright.chromium.launch({ args: [flag] })
    try {
      const page = await browser.newPage()
      const { observations, violations } = await configure(page)
      const list = () =>
        page.evaluate(async () =>
          (await (document as BrowserTools).modelContext.getTools()).map((t) => t.name),
        )
      expect(await list()).toEqual([])
      const before = observations.calls
      await button(page, 'Enable WebMCP').click()
      await expect(page.locator('.mcp-on')).toBeVisible()
      expect((await list()).sort()).toEqual([...toolNames].sort())
      const values = await page.evaluate(async () => {
        const api = (document as BrowserTools).modelContext
        const rows = []
        for (const tool of await api.getTools())
          rows.push([tool.name, JSON.parse(await api.executeTool(tool, {}))])
        return Object.fromEntries(rows)
      })
      expect(values.nocloop_status).toMatchObject({ services: [{ service: 1, state: 'down' }] })
      expect(values.nocloop_incidents.incidents).toHaveLength(1)
      expect(values.nocloop_response_times.timings).toHaveLength(1)
      for (const value of [phrase, key, monitor, 'case45', 'DO-NOT-STORE'])
        expect(JSON.stringify(values).includes(value)).toBe(false)
      expect(violations).toEqual([])
      expect(observations.calls).toBe(before)
      expect(observations.connects).toBe(0)
      await button(page, 'Stop MCP').first().click()
      expect(await list()).toEqual([])
      await button(page, 'Enable WebMCP').click()
      await expect(page.locator('.mcp-on')).toBeVisible()
      if (flag === '--enable-experimental-web-platform-features') {
        await button(page, 'Source').click()
        await button(page, 'Select all').click()
        await button(page, 'Start wallboard').click()
        await expect(page.locator('.wall')).toBeVisible()
        // A newly configured monitor stays outside the existing display.
        // Only a deliberate change to that display expands its scope.
        await expect(page.locator('.wall')).not.toContainText('Hidden other customer')
        await button(page, 'Settings').click()
        await page.locator('[name=phrase]').fill(phrase)
        await button(page, 'Unlock').click()
        await button(page, 'Displays').click()
        await page.locator('.forms details summary').first().click()
        await page.getByRole('checkbox', { name: /Hidden other customer/ }).check()
        await page.locator('[name=by]').fill('Operator')
        await page.locator('[name=note]').fill('Expand display')
        await button(page, 'Save and activate').click()
        await expect(button(page, 'Stop MCP')).toHaveCount(0)
      } else await button(page, 'Lock').click()
      expect(await list()).toEqual([])
    } finally {
      await browser.close()
    }
  })
}
