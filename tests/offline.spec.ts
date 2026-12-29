import { test, expect } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { brand } from '../brand.ts'

const path = (file: string) => pathToFileURL(resolve('artifacts', file + '.html')).href

test('offline start page links only to its three neighbours and forwards the selected language', async ({
  context,
  page,
}) => {
  const unexpected: string[] = []
  await context.setOffline(true)
  page.on('request', (req) => {
    if (!['file:', 'data:'].includes(new URL(req.url()).protocol)) unexpected.push(req.resourceType())
  })
  page.on('pageerror', (err) => unexpected.push(err.name))
  await page.addInitScript(() => {
    for (const key of ['localStorage', 'sessionStorage', 'indexedDB', 'caches']) {
      Object.defineProperty(window, key, {
        get() {
          document.documentElement.setAttribute('data-storage-access', key)
          throw new DOMException('Denied', 'SecurityError')
        },
      })
    }
  })
  const html = page.locator('html')
  await page.goto(path('Start'))
  await expect(page.locator('select.lang')).toHaveValue('en')
  for (const lang of ['en', 'sv']) {
    await page.locator('select.lang').selectOption(lang)
    await expect(html).toHaveAttribute('lang', lang)
    for (const [i, file] of ['demo', 'theme', 'translate'].entries()) {
      const links = page.getByRole('link')
      await expect(links).toHaveCount(3)
      await expect(html).not.toHaveAttribute('data-storage-access', /.+/)
      const link = links.nth(i)
      const tool = brand.name + '-' + file
      await expect(link).toHaveAttribute('href', './' + tool + '.html#' + lang)
      await link.click()
      await expect(page).toHaveURL(path(tool) + '#' + lang)
      await expect(html).toHaveAttribute('lang', lang)
      await expect(page.locator('select.lang')).toHaveValue(lang)
      await expect(html).not.toHaveAttribute('data-storage-access', /.+/)
      await page.goBack()
      await expect(page.locator('.kit-tools')).toBeVisible()
      await expect(html).toHaveAttribute('lang', lang)
    }
  }
  expect(unexpected).toEqual([])
})

test('localized offline previews, narrow screens and manual appearance choices', async ({
  page,
  context,
}) => {
  await context.setOffline(true)
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await page.goto(path('Start'))
  await page.locator('.kit').waitFor()
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(8, 14, 27)')
  for (const [lang, width] of [
    ['en', 1366],
    ['sv', 320],
    ['en', 390],
  ] as const) {
    await page.setViewportSize({ width, height: 844 })
    await page.locator('select.lang').selectOption(lang)
    await page.evaluate(() => document.fonts.ready)
    for (const id of ['patrol', 'incident', 'recovery']) {
      const button = page.locator('[data-preview="' + id + '"]')
      await button.click()
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      const scene = page.locator('[data-scene]:visible')
      await expect(scene).toHaveAttribute('data-scene', id)
      if (id === 'incident')
        await expect(scene).toContainText(lang === 'en' ? 'Payment gateway' : 'Betalväxel')
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      expect(
        await scene.evaluate((el) => [el.scrollHeight - el.clientHeight, el.scrollWidth - el.clientWidth]),
      ).toEqual([0, 0])
    }
  }
  await page.locator('.look-trigger').click()
  await page.getByRole('button', { name: 'Light', exact: true }).click()
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(251, 252, 255)')
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
  await page.reload()
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(8, 14, 27)')
})
