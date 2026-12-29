import { test, expect } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { brand } from '../brand.ts'
import { themeFile } from '../packages/contracts/model.ts'
import { uploadLogo } from './theme.fixture.ts'

const origin = 'http://127.0.0.1:4187'
const url = origin + brand.base
const standalone = pathToFileURL('artifacts/' + brand.name + '-theme.html').href

test('offline designer exports only artwork and imports into an offline unlocked browser without a monitoring account', async ({
  page,
  context,
}) => {
  const traffic: string[] = [],
    errors: string[] = []
  await page.goto(url + 'app/#en')
  const phrase = 'isolated branding test phrase'
  await page.locator('[name=phrase]').fill(phrase)
  await page.locator('[name=repeat]').fill(phrase)
  await page.locator('.login form button').click()
  await page.getByRole('button', { name: 'Theme', exact: true }).click()
  const file = await context.newPage()
  context.on('request', (req) => {
    if (/^https?:/.test(req.url())) traffic.push(req.resourceType())
  })
  file.on('pageerror', (err) => errors.push(err.message))
  await context.setOffline(true)
  await file.goto(standalone + '#en')
  await expect(file.locator('a, [name=token], [name=phrase]')).toHaveCount(0)
  await expect(file.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute(
    'content',
    /connect-src 'none'/,
  )
  await file.getByRole('button', { name: 'Forest', exact: true }).click()
  await file.locator('[name=displayTitle]').fill('Fjord Workshop')
  const logo = await uploadLogo(file, '.studio-stage img')
  await file.getByRole('checkbox').check()
  const stage = file.locator('.studio-stage .wall')
  await expect(stage).toHaveAttribute('data-mode', 'patrol')
  await expect(stage).toHaveCSS('background-color', 'rgb(11, 41, 36)')
  await expect(stage.locator('.wall-identity')).toHaveText('Fjord Workshop')
  await expect(stage.locator('img.plate')).toHaveCount(1)
  await file.getByRole('button', { name: 'P1 · Outage' }).click()
  await expect(stage).toHaveAttribute('data-mode', 'incident')
  await file.getByRole('button', { name: 'Expand preview' }).click()
  const dialog = file.getByRole('dialog')
  await expect(dialog.locator('.wall-identity')).toHaveText('Fjord Workshop')
  await dialog.getByRole('button', { name: 'Recovery', exact: true }).click()
  await expect(dialog.locator('.wall')).toHaveAttribute('data-mode', 'recovery')
  await dialog.getByRole('button', { name: 'Close preview' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(stage).toHaveAttribute('data-mode', 'recovery')
  const save = file.waitForEvent('download')
  await file.getByRole('button', { name: 'Download theme file' }).click()
  const result = await save
  const path = await result.path()
  const raw = await readFile(path, 'utf8')
  expect(themeFile.parse(JSON.parse(raw))).toEqual({
    version: 1,
    theme: { background: '#0b2924', accent: '#aceda0', title: 'Fjord Workshop', logo, plate: true },
  })
  expect(raw).not.toContain(phrase)
  expect(raw).not.toContain('PRIVATE-file')
  await file.reload()
  await expect(file.locator('[name=displayTitle]')).toHaveValue('')
  await file.locator('.theme-transfer summary').click()
  await file.locator('[name=themeFile]').setInputFiles(path)
  await expect(file.locator('.studio-stage img.plate')).toBeVisible()
  await page.bringToFront()
  await page.locator('.theme-transfer summary').click()
  await page.locator('[name=themeFile]').setInputFiles(path)
  await expect(page.locator('.theme-preview img.plate')).toBeVisible()
  await page.getByRole('button', { name: 'Save theme' }).click()
  await expect(page.locator('.notice')).toHaveText('Done')
  await page.getByRole('button', { name: 'Wallboard', exact: true }).click()
  await expect(page.locator('.wall-identity')).toHaveText('Fjord Workshop')
  await expect(page.locator('.wall .caution')).toBeVisible()
  expect(traffic).toEqual([])
  expect(errors).toEqual([])
})

test('hosted designer is discoverable in both languages and keeps the preview isolated on small screens', async ({
  page,
  context,
}) => {
  const unexpected: string[] = []
  await page.route('**/*', (r) => {
    const req = r.request()
    const endpoint = new URL(req.url())
    if (
      endpoint.origin !== origin ||
      req.method() !== 'GET' ||
      endpoint.search ||
      req.postData() ||
      ['fetch', 'xhr', 'eventsource'].includes(req.resourceType())
    ) {
      unexpected.push(req.resourceType())
      return r.abort()
    }
    return r.continue()
  })
  for (const [index, l] of ['sv', 'en'].entries()) {
    const root = index ? origin + '/' : url
    await page.goto(root + (l === 'sv' ? '' : 'en/'))
    await page.locator('.site-footer a[href*="theme"]').click()
    await expect(page).toHaveURL(root + 'theme/#' + l)
    await expect(page.locator('html')).toHaveAttribute('lang', l)
    await page.locator('[name=displayTitle]').fill('North West Office')
    await page.locator('.presets button').last().click()
    await page.locator('input[name=accent]').fill('oops')
    await expect(page.locator('.theme-actions .primary')).toBeDisabled()
    await page.locator('input[name=accent]').fill('#671f22')
    await expect(page.locator('.theme-actions .primary')).toBeEnabled()
    await uploadLogo(page, '.studio-stage img')
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: width > 400 ? 900 : 844 })
      await page.evaluate(() => document.fonts.ready)
      for (const [i, mode] of ['patrol', 'incident', 'recovery'].entries()) {
        await page.locator('.canvas .scenes button').nth(i).click()
        const wall = page.locator('.studio-stage .wall')
        await expect(wall).toHaveAttribute('data-mode', mode)
        expect(
          await page.evaluate(() =>
            [
              document.documentElement,
              ...document.querySelectorAll('.studio-stage,.studio-stage .tables,.studio-stage .wall'),
            ]
              .filter(
                (el) =>
                  el.scrollWidth > el.clientWidth + 1 ||
                  (el.classList.contains('tables') && el.scrollHeight > el.clientHeight + 1),
              )
              .map((el) => el.className || el.tagName),
          ),
        ).toEqual([])
      }
    }
    await page.locator('.mini-preview').click()
    await expect(page.getByRole('dialog').locator('.wall-identity')).toHaveText('North West Office')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.locator('.mini-preview')).toBeFocused()
    const report = await new AxeBuilder({ page }).analyze()
    expect(report.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
    await page.reload()
    await expect(page.locator('[name=displayTitle]')).toHaveValue('')
    await expect(page.locator('.studio-stage .wall-identity')).toHaveCount(0)
    await page.setViewportSize({ width: 1280, height: 850 })
  }
  expect(
    await page.evaluate(async () => [
      localStorage.length,
      sessionStorage.length,
      (await caches.keys()).length,
      typeof indexedDB.databases === 'function' ? (await indexedDB.databases()).length : 0,
    ]),
  ).toEqual([0, 0, 0, 0])
  expect(await context.cookies()).toEqual([])
  expect(unexpected).toEqual([])
})
