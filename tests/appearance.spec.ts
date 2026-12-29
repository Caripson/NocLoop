import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { brand } from '../brand.ts'
const base = 'http://127.0.0.1:4187' + brand.base
const storage = 'nocloop.appearance.v1'
const root = (page: Page) => page.locator('html')
const trigger = (page: Page) => page.locator('.look-trigger')
const stored = (page: Page) =>
  page.evaluate(() => ({ local: { ...localStorage }, session: sessionStorage.length }))
async function choose(page: Page, name: string) {
  await trigger(page).click()
  const menu = page.locator('.look-menu')
  const rect = await menu.boundingBox()
  expect(rect!.x).toBeGreaterThanOrEqual(0)
  expect(rect!.x + rect!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 0.5)
  await menu.getByRole('button', { name, exact: true }).click()
  await expect(trigger(page)).toBeFocused()
  await expect(menu).toHaveCount(0)
}

test('system colours, keyboard choice, live tab sync and clearing the public preference', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto(base)
  const html = root(page)
  await expect(html).toHaveCSS('background-color', 'rgb(8, 14, 27)')
  await expect(page.locator('.mode-dark:visible')).toHaveCount(3)
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(html).toHaveCSS('background-color', 'rgb(251, 252, 255)')
  await expect(page.locator('.mode-light:visible')).toHaveCount(3)
  await expect(trigger(page)).toHaveAccessibleName('Appearance')
  await trigger(page).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.look-menu [aria-pressed=true]')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(trigger(page)).toBeFocused()
  expect(await stored(page)).toEqual({ local: {}, session: 0 })
  const other = await context.newPage()
  await other.emulateMedia({ colorScheme: 'light' })
  await other.goto(base + 'translate/#en')
  await expect(other.locator('.paper').first()).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await choose(page, 'Dark')
  await expect(other.locator('.paper').first()).toHaveCSS('background-color', 'rgb(16, 25, 43)')
  await expect(html).toHaveCSS('background-color', 'rgb(8, 14, 27)')
  expect(await stored(page)).toEqual({ local: { [storage]: 'dark' }, session: 0 })
  await page.reload()
  await expect(html).toHaveAttribute('data-appearance', 'dark')
  await expect(page.locator('.mode-dark:visible')).toHaveCount(3)
  await page.locator('.actions .primary').click()
  await expect(page.locator('.login')).toHaveCSS('background-color', 'rgb(16, 25, 43)')
  await choose(other, 'Light')
  await expect(page.locator('.login')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await choose(page, 'Use system setting')
  await expect(root(other)).toHaveAttribute('data-appearance', 'system')
  expect(await stored(page)).toEqual({ local: {}, session: 0 })
  await other.close()
})

test('hosted demo never reads or writes real storage, even when choosing colours', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.addInitScript(() => {
    for (const resource of ['localStorage', 'sessionStorage', 'indexedDB', 'caches']) {
      Object.defineProperty(window, resource, {
        get() {
          document.documentElement.setAttribute('data-storage-access', resource)
          throw new DOMException('Denied', 'SecurityError')
        },
      })
    }
  })
  await page.goto(base + 'demo/#en')
  await expect(page.locator('.wall')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await trigger(page).click()
  await expect(page.locator('.look-menu small')).toHaveText('This choice lasts until you reload the page.')
  await page.locator('.look-menu').getByRole('button', { name: 'Dark' }).click()
  await expect(page.locator('.wall')).toHaveCSS('background-color', 'rgb(11, 19, 34)')
  await expect(root(page)).not.toHaveAttribute('data-storage-access', /.+/)
  await page.reload()
  await expect(page.locator('.wall')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(root(page)).not.toHaveAttribute('data-storage-access', /.+/)
})

test('in-memory fallback, three interactive examples and narrow bilingual displays', async ({ page }) => {
  const failures: string[] = []
  page.on('pageerror', (err) => failures.push(err.message))
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Denied', 'SecurityError')
      },
    }),
  )
  await page.setViewportSize({ width: 320, height: 680 })
  await page.emulateMedia({ colorScheme: 'light' })
  for (const entry of [
    '',
    'sv/',
    'guide/',
    'sv/about/',
    'app/#sv',
    'demo/#en',
    'theme/#sv',
    'translate/#en',
  ]) {
    await page.goto(base + entry)
    await trigger(page).waitFor()
    await page.evaluate(() => document.fonts.ready)
    const sv = (await root(page).getAttribute('lang')) === 'sv'
    await choose(page, sv ? 'Mörkt' : 'Dark')
    await expect(root(page)).toHaveAttribute('data-appearance', 'dark')
    if (entry === '' || entry === 'sv/') {
      const preview = page.locator('[data-scene]:visible')
      await expect(preview).toContainText('00:00:15')
      for (const [mode, expected] of [
        ['patrol', 'Stockholm'],
        ['recovery', '00:02:06'],
        ['incident', sv ? 'Göteborg' : 'Gothenburg'],
      ]) {
        const button = page.locator('[data-preview="' + mode + '"]')
        await button.click()
        await expect(button).toHaveAttribute('aria-pressed', 'true')
        await expect(preview).toContainText(expected)
        expect(
          await preview.evaluate((el) => [
            el.scrollWidth - el.clientWidth,
            el.scrollHeight - el.clientHeight,
          ]),
          mode,
        ).toEqual([0, 0])
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth), entry).toBeLessThanOrEqual(320)
    await choose(page, sv ? 'Ljust' : 'Light')
  }
  expect(failures).toEqual([])
})

test('standalone files can switch without any site, storage or network', async ({ page }) => {
  const network: string[] = []
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) network.push(req.url())
  })
  await page.emulateMedia({ colorScheme: 'light' })
  for (const tool of ['demo', 'theme', 'translate']) {
    await page.goto(pathToFileURL(resolve('artifacts/' + brand.name + '-' + tool + '.html')).href)
    await choose(page, 'Dark')
    await expect(root(page)).toHaveCSS('background-color', 'rgb(8, 14, 27)')
    await page.reload()
    await expect(root(page)).toHaveCSS('background-color', 'rgb(246, 248, 253)')
  }
  expect(network).toEqual([])
})

test('dark mode accessibility on the site, in the app and in contribution tools', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  for (const route of ['', 'guide/', 'app/#en', 'demo/#en', 'theme/#en', 'translate/#en']) {
    await page.goto(base + route)
    await trigger(page).waitFor()
    if (route === 'demo/#en') await page.getByText(/P2 ·/).first().click()
    if (route === '') await trigger(page).click()
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(
      result.violations.map((v) => [route, v.id, v.nodes.map((n) => [n.target, n.failureSummary])]),
    ).toEqual([])
  }
})
