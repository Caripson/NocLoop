import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { languages } from '../packages/contracts/language.ts'
test('isolated offline file and playback', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) requests.push(req.url())
  })
  await page.goto(pathToFileURL(resolve('artifacts/NocLoop-demo.html')).href)
  await page.getByText(/P1 ·/).first().click()
  await expect(page.locator('.wall')).toHaveAttribute('data-mode', 'incident')
  expect(requests).toEqual([])
})
test.describe('touch interaction', () => {
  test.use({ hasTouch: true })
  test('phone has accessible patrol controls and independent rehearsal and rotation clocks', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('http://127.0.0.1:4187/demo/#en')
    const pause = page.getByRole('button', { name: 'Pause', exact: true })
    const rotate = page.getByRole('button', { name: 'Pause or resume' })
    await expect(pause).toBeInViewport()
    await expect(page.getByRole('region', { name: 'Service status' })).toHaveAttribute('tabindex', '0')
    await rotate.tap()
    await expect(page.locator('.wall-head')).toContainText('Paused')
    const previous = await page.locator('output').textContent()
    await expect(page.locator('output')).not.toHaveText(previous!)
    await pause.tap()
    await rotate.tap()
    await expect(page.locator('.wall-head')).not.toContainText('Paused')
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  })
})
for (const lang of languages)
  test('1080p, 4K, portrait and phone with reduced motion · ' + lang, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    for (const [width, height] of [
      [1920, 1080],
      [3840, 2160],
      [1080, 1920],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height })
      for (const frame of [5, 25, 35, 65, 155]) {
        await page.goto('http://127.0.0.1:4187/demo/?frame=' + frame + '#' + lang)
        await page.locator('.wall').waitFor()
        await expect(page.locator('html')).toHaveAttribute('lang', lang)
        await page.evaluate(() => document.fonts.ready)
        const fit = await page.locator('.wall').evaluate((el) => ({
          width: el.scrollWidth - el.clientWidth,
          height: el.scrollHeight - el.clientHeight,
        }))
        expect(fit.width).toBeLessThanOrEqual(1)
        if (width >= 1080) expect(fit.height, JSON.stringify({ width, height, frame })).toBeLessThanOrEqual(2)
        if (width === 1920 || width === 3840) {
          const ratio = width / 1920
          for (const [selector, minimum] of [
            ['.wall-head strong', 48],
            ['.source span', 28],
            [frame === 5 ? '.metric strong' : '.facts small', 28],
          ] as const) {
            const size = await page
              .locator(selector)
              .first()
              .evaluate((node) => parseFloat(getComputedStyle(node).fontSize))
            expect(size, selector).toBeGreaterThanOrEqual(minimum * ratio)
          }
        }
      }
    }
  })
test('blocked fullscreen keeps the manual controls visible', async ({ page }) => {
  await page.goto('http://127.0.0.1:4187/demo/#en')
  await page.evaluate(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(Error())
  })
  await page.getByRole('button', { name: 'Fullscreen' }).click()
  await expect(page.getByText('Fullscreen blocked')).toBeVisible()
})
