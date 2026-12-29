import { test, expect } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { brand } from '../brand.ts'

const base = 'http://127.0.0.1:4187' + brand.base
const demo = base + 'demo/?tour=1#en'

test('four-site tour, individual chart inspection and an interrupting group of outages', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.name))
  await page.goto(demo)
  const seek = page.locator('.transport input[type=range]')
  const wall = page.locator('.wall')
  const name = wall.locator('h1')
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await seek.fill('0')
  await expect(wall.locator('.wall-head')).toContainText('1 / 5')
  await expect(wall.locator('.next-item')).toContainText('Web shop')
  await expect(wall.locator('.latency-mini')).toHaveCount(4)
  await expect(wall.locator('.metric.neutral')).toHaveCount(4)
  await expect(wall.locator('.metric.up')).toHaveCount(0)
  await expect(wall.locator('.metric.heading')).not.toContainText('Last OK')
  await expect(wall.locator('.probe-note')).toHaveCount(1)
  await wall.getByRole('button', { name: 'Open chart · Web shop' }).click()
  await expect(name).toHaveText('Web shop')
  await expect(wall.locator('.wall-head')).toContainText('Paused')
  await expect(wall.locator('.detail-context')).toContainText('Last OK · Unknown')
  const path = wall.locator('.data-line')
  await expect(wall.locator('.sampling-note')).toContainText('Gaps')
  await expect(wall.locator('.plot-drawing .sampling-note')).toHaveCount(0)
  expect((await path.getAttribute('d'))?.split('M')).toHaveLength(3)
  await wall.getByRole('button', { name: '1 h', exact: true }).click()
  await expect(wall.locator('.sampling-note')).toHaveCount(0)
  expect((await path.getAttribute('d'))?.split('M')).toHaveLength(2)
  const slider = wall.getByRole('slider')
  await slider.press('Home')
  const first = await slider.getAttribute('aria-valuetext')
  await slider.press('ArrowRight')
  expect(await slider.getAttribute('aria-valuetext')).not.toBe(first)
  await expect(name).toHaveText('Web shop')
  await slider.press('Escape')
  await expect(name).toHaveText('Overview')
  await wall.getByRole('button', { name: 'Next view' }).click()
  await expect(name).toHaveText('Web shop')
  await wall.getByRole('button', { name: 'Back to overview' }).click()
  for (const [second, title] of [
    [8, 'Web shop'],
    [18, 'Payment gateway'],
    [28, 'Customer portal'],
    [38, 'API gateway'],
    [48, 'Overview'],
    [53, 'Payment gateway'],
    [63, 'Web shop'],
    [68, 'Customer portal'],
    [78, 'Payment gateway'],
    [88, 'Web shop'],
    [98, 'Customer portal'],
    [130, 'Web shop'],
    [150, 'Web shop'],
    [180, 'Web shop'],
  ] as const) {
    await seek.fill(String(second))
    await expect(name).toHaveText(title)
    await expect(wall).toHaveAttribute(
      'data-mode',
      second < 53 || second >= 180 ? 'patrol' : second < 150 ? 'incident' : 'recovery',
    )
    if (second >= 68 && second < 130) await expect(wall.locator('.incident-count')).toContainText('/ 3 open')
    if (second === 130) await expect(wall.locator('.incident-count')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('chart controls are keyboard accessible and the timeline stays inside each display', async ({
  page,
}) => {
  for (const scheme of ['dark', 'light'] as const) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    for (const frame of [0, 8, 68]) {
      await page.goto(base + 'demo/?tour=1&frame=' + frame + (scheme === 'dark' ? '#en' : '#sv'))
      const panel = page.locator('.wall')
      await panel.waitFor()
      await page.evaluate(() => document.fonts.ready)
      for (const [width, height] of [
        [1920, 1080],
        [1366, 768],
        [1080, 1920],
        [3840, 2160],
        [390, 844],
        [320, 700],
      ]) {
        await page.setViewportSize({ width, height })
        const [dx, dy] = await panel.evaluate((e) => [
          e.scrollWidth - e.clientWidth,
          e.scrollHeight - e.clientHeight,
        ])
        expect(dx, JSON.stringify({ width, height, frame, scheme })).toBeLessThanOrEqual(1)
        if (width >= 1080) expect(dy, JSON.stringify({ width, height, frame, scheme })).toBeLessThanOrEqual(2)
      }
      if (frame === 8) {
        await page.setViewportSize({ width: 1366, height: 768 })
        const result = await new AxeBuilder({ page })
          .include('.wall')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze()
        expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
      }
    }
  }
})

test('offline patrol is self-contained and a manual incident jump only resets the current dwell', async ({
  page,
}) => {
  const requests: string[] = []
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) requests.push('network')
  })
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(resolve('artifacts/NocLoop-demo.html')).href + '#en')
  await page.getByRole('button', { name: 'Four-site patrol' }).click()
  const seek = page.locator('.transport input[type=range]')
  await seek.fill('8')
  await expect(page.locator('.plot-drawing')).toBeVisible()
  await seek.fill('68')
  await expect(page.locator('.wall h1')).toHaveText('Customer portal')
  await page.getByRole('button', { name: 'Next open incident' }).click()
  await expect(page.locator('.wall h1')).toHaveText('Payment gateway')
  await seek.fill('78')
  await expect(page.locator('.wall h1')).toHaveText('Web shop')
  expect(requests).toEqual([])
})
