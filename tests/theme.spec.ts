import { test, expect } from '@playwright/test'
import { Resvg } from '@resvg/resvg-js'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { AxeBuilder } from '@axe-core/playwright'
import { start, pairCode } from '../apps/companion/server.ts'
import { screen } from '../apps/companion/screens.ts'
import { Journal } from '../apps/companion/storage.ts'
import { themeFile } from '../packages/contracts/model.ts'
import { canonicalLogo, logoPrefix } from '../packages/contracts/logo.ts'
import { replay } from '../fixtures/scenario.ts'
import { configuredModel, sample } from '../fixtures/v3.ts'
import { uploadLogo } from './theme.fixture.ts'

test('share only the artwork, preview safely and keep the selected inactive screen isolated', async ({
  page,
  browser,
}) => {
  const original = 'http://127.0.0.1:4187/'
  const phrase = 'fixture-only-vault-passphrase'
  const title = 'Fjord Drift'
  const unexpected: string[] = []
  await page.route('**/*', (r) => {
    const req = r.request()
    if (
      req.url().startsWith(original) &&
      req.method() === 'GET' &&
      !req.postData() &&
      !new URL(req.url()).search
    )
      return r.continue()
    unexpected.push(req.resourceType())
    return r.abort()
  })
  await page.goto(original + 'app/#en')
  await page.fill('input[name=phrase]', phrase)
  await page.fill('input[name=repeat]', phrase)
  await page.locator('.login form button').click()
  await page.getByRole('button', { name: 'Theme', exact: true }).click()
  await page.getByRole('button', { name: 'Ocean' }).click()
  await page.fill('[name=displayTitle]', title)
  const logo = await uploadLogo(page)
  await page.locator('.theme-transfer summary').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  const result = await new AxeBuilder({ page }).analyze()
  expect(result.violations.map((v) => v.id)).toEqual([])
  const wait = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download theme file' }).click()
  const file = await wait
  expect(file.suggestedFilename()).toMatch(/^nocloop-[a-f0-9-]+\.theme\.json$/)
  const path = await file.path()
  const raw = readFileSync(path, 'utf8')
  const theme = { title, accent: '#7ce2f9', background: '#09243c', logo, plate: false }
  expect(themeFile.parse(JSON.parse(raw))).toEqual({ version: 1, theme })
  expect(raw).not.toContain(phrase)
  expect(raw).not.toContain('PRIVATE-file')
  expect(unexpected).toEqual([])
  await page.getByRole('button', { name: 'Lock', exact: true }).click()
  const data = mkdtempSync(join(tmpdir(), 'nocloop-theme-'))
  const journal = new Journal(data)
  journal.write({ ...journal.state, model: { ...configuredModel(), revision: 1 } })
  journal.close()
  const service = await start({
    directory: data,
    port: 0,
    token: 'fake-theme-test-key',
    fetch: async (address) => {
      const response = sample(35, String(address))
      return Response.json(response.json ?? {}, { status: response.status })
    },
  })
  const admin = await browser.newPage()
  const origin = 'http://127.0.0.1:' + service.port
  let saved = false
  try {
    await admin.goto(origin)
    await admin.getByRole('button', { name: 'Pair', exact: true }).click()
    await admin.fill('input[name=code]', pairCode(data))
    await admin.getByRole('button', { name: 'Pair', exact: true }).click()
    await admin.getByRole('button', { name: 'Theme', exact: true }).click()
    const target = admin.locator('.theme-heading select')
    await target.selectOption('B')
    await admin.locator('.theme-transfer summary').click()
    const upload = admin.locator('[name=themeFile]')
    for (const bad of [
      { version: 1, theme, services: [] },
      { version: 1, theme: { ...theme, logo: 'https://example.invalid/logo.png' } },
      { version: 2, theme },
    ]) {
      await upload.setInputFiles({
        name: 'invalid.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(bad)),
      })
      await expect(admin.locator('.theme-editor [role=alert]')).toBeVisible()
      await expect(admin.locator('.theme-preview img')).toHaveCount(0)
    }
    await upload.setInputFiles(path)
    await expect(admin.locator('.theme-preview img')).toBeVisible()
    await expect(admin.locator('.theme-editor [role=status]')).toContainText('in preview')
    await target.selectOption('main')
    await target.selectOption('B')
    await expect(admin.locator('.theme-preview img')).toHaveCount(0)
    await admin.locator('.theme-transfer summary').click()
    await upload.setInputFiles(path)
    await expect(admin.locator('.theme-preview img')).toBeVisible()
    await admin.getByRole('button', { name: 'Save theme' }).click()
    await expect(admin.locator('.notice')).toHaveText('Done')
    await expect(target).toHaveValue('B')
    await expect(admin.locator('[name=displayTitle]')).toHaveValue(title)
    const snapshot = await admin.request.get(origin + '/api/v1/snapshot')
    expect(await snapshot.text()).not.toContain(title)
    saved = true
  } finally {
    await admin.close()
    await service.close()
    try {
      if (saved) {
        const after = new Journal(data)
        try {
          expect(screen(after.state.model, 'fixture', 'B').config.profiles[0].theme?.title).toBe(title)
          expect(screen(after.state.model, 'fixture', 'main').config.profiles[0].theme).toBeUndefined()
        } finally {
          after.close()
        }
      }
    } finally {
      rmSync(data, { recursive: true, force: true })
    }
  }
})

test('branded portrait and landscape screens fit neutral readings and share one poller', async ({
  page,
  browser,
}) => {
  const directory = mkdtempSync(join(tmpdir(), 'nocloop-profile-'))
  const journal = new Journal(directory)
  const model = configuredModel()
  model.revision = 1
  model.config = replay(0, 'sv').m.config
  const logo = canonicalLogo(
    logoPrefix +
      new Resvg(
        '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="128"><rect width="480" height="128" fill="#125499"/><path d="M25 69h120l48-55 72 92 44-37h140" stroke="white" fill="none" stroke-width="16"/></svg>',
      )
        .render()
        .asPng()
        .toString('base64'),
  )
  const title = 'Nordvästra Sveriges Industrigrupp AB'
  const display = model.config.profiles[0]
  display.zone = 'Europe/Stockholm'
  display.theme = { title, logo, plate: true, accent: '#83321e', background: '#faf8f3' }
  journal.write({ ...journal.state, model })
  journal.close()
  const requests: string[] = []
  const service = await start({
    directory,
    port: 0,
    token: 'fake-theme-test-key',
    fetch: async (address) => {
      const url = new URL(String(address))
      if (url.pathname === '/v3/monitors' || url.searchParams.get('status') === 'open')
        requests.push(url.pathname)
      const response = sample(12, String(address))
      return Response.json(response.json ?? {}, { status: response.status })
    },
  })
  const extra = await browser.newPage()
  try {
    const url = 'http://127.0.0.1:' + service.port
    await page.goto(url)
    await page.emulateMedia({ colorScheme: 'light' })
    await expect(page.locator('.metric.neutral').first()).toBeVisible()
    await expect(page.locator('.metric.up')).toHaveCount(0)
    await expect(page.locator('.wall-identity')).toHaveText(title)
    await expect(page.locator('.wall-identity img')).toHaveJSProperty('naturalWidth', 480)
    await page.locator('.look-trigger').click()
    await page.locator('.look-menu').getByRole('button', { name: 'Mörkt' }).click()
    await expect(page.locator('.tv-bar')).toHaveCSS('background-color', 'rgb(16, 25, 43)')
    await expect(page.locator('.wall')).toHaveCSS('background-color', 'rgb(250, 248, 243)')
    await page.reload()
    await expect(page.locator('.wall-identity')).toHaveText(title)
    await expect(page.locator('.tv-bar')).toHaveCSS('background-color', 'rgb(16, 25, 43)')
    await expect(page.locator('.wall')).toHaveCSS('background-color', 'rgb(250, 248, 243)')
    await page.evaluate(() => document.fonts.ready)
    await extra.goto(url)
    await expect(extra.locator('.wall-identity')).toHaveText(title)
    for (const [width, height] of [
      [1080, 1920],
      [1920, 1080],
      [3840, 2160],
      [1366, 768],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height })
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
        .toBeLessThanOrEqual(1)
      if (width >= 1080)
        await expect
          .poll(
            () => page.locator('.source').evaluate((el) => el.getBoundingClientRect().bottom - innerHeight),
            { message: width + '×' + height },
          )
          .toBeLessThanOrEqual(2)
    }
    expect(requests).toEqual(['/v3/monitors', '/v3/incidents'])
  } finally {
    await extra.close()
    await page.close()
    await service.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
for (const scene of [12, 25]) {
  test(
    'long public fields keep the source visible and preserve the full scope at scene ' + scene,
    async ({ page }) => {
      const directory = mkdtempSync(join(tmpdir(), 'nocloop-long-'))
      const journal = new Journal(directory)
      const model = configuredModel()
      model.revision = 1
      model.config = replay(0, 'sv').m.config
      const display = model.config.profiles[0]
      display.sound = true
      display.theme = {
        title: 'Fjord Industries International',
        logo: null,
        background: '#09243c',
        accent: '#7ce2f9',
        plate: false,
      }
      display.views = [{ site: '*', seconds: 120 }]
      for (const [i, s] of model.config.services.entries()) {
        s.alias =
          'Larm, styrning och behörighetskontroll · produktionslinje i Västra verkstaden ' +
          String(i + 1).padStart(2, '0')
        s.owner = 'Samordnare för teknisk drift och säkerhet i Västra verkstaden'
        s.next = 'Kontrollera status för huvudlänken och växla till reservlänken vid behov'
        s.supplier = 'Nätverkstjänster och övervakning i Västsverige'
      }
      journal.write({ ...journal.state, model })
      journal.close()
      let polls = 0
      const service = await start({
        directory,
        port: 0,
        token: 'fake-long-display',
        fetch: async (url) => {
          if (new URL(String(url)).pathname === '/v3/monitors') polls++
          const result = sample(scene, String(url))
          return Response.json(result.json ?? {}, { status: result.status })
        },
      })
      try {
        await page.addInitScript(() => {
          Object.defineProperty(window, 'AudioContext', {
            value: class {
              async resume() {
                throw new DOMException('Denied', 'NotAllowedError')
              }
              async close() {}
            },
          })
        })
        await page.goto('http://127.0.0.1:' + service.port)
        const footer = page.locator('.source')
        const visible = async () => {
          await expect
            .poll(() => footer.evaluate((el) => el.getBoundingClientRect().bottom + scrollY - innerHeight))
            .toBeLessThanOrEqual(2)
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
            await page.evaluate(() => innerWidth + 1),
          )
        }
        await expect(page.locator('.wall-identity')).toHaveText(display.theme.title)
        if (scene === 25) {
          const service = model.config.services[16]
          await expect(page.locator('.wall h1')).toHaveText(service.alias)
          await expect(page.locator('.people')).toContainText(service.owner)
          await expect(page.locator('.people')).toContainText(service.next)
          await expect(page.locator('.facts')).toContainText(service.supplier)
        } else {
          await expect(page.locator('.metric.neutral').first()).toBeVisible()
        }
        await page.evaluate(() => document.fonts.ready)
        for (const [width, height] of [
          [1920, 1080],
          [3840, 2160],
          [1080, 1920],
          [1366, 768],
        ]) {
          await page.setViewportSize({ width, height })
          await visible()
        }
        if (scene === 12) {
          const rows = page.locator('.metric strong')
          await page.keyboard.press('Space')
          await expect(page.locator('.wall-head')).toContainText('Paus')
          const seen = new Set<string>()
          for (let index = 0; index < 50 && seen.size < 50; index++) {
            await visible()
            const names = await rows.allTextContents()
            for (const name of names) seen.add(name)
            await page.keyboard.press('ArrowRight')
            await expect(rows.first()).not.toHaveText(names[0])
          }
          expect(seen).toEqual(new Set(model.config.services.map((s) => s.alias)))
          await page.keyboard.press('ArrowLeft')
          await expect(rows.last()).toHaveText(model.config.services.at(-1)!.alias)
        }
        expect(polls).toBe(1)
        const sound = page.getByRole('button', { name: 'Testa ljud' })
        await sound.click()
        await expect(sound).toHaveAttribute('aria-pressed', 'false')
        await expect(page.locator('.wall .message')).toHaveText('Ljud blockerat')
        await visible()
      } finally {
        await page.close()
        await service.close()
        rmSync(directory, { recursive: true, force: true })
      }
    },
  )
}
