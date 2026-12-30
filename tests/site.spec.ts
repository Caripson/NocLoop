import { test, expect } from '@playwright/test'
import { brand } from '../brand.ts'

const origin = 'http://127.0.0.1:4187'
test.describe('static navigation', () => {
  test.use({ javaScriptEnabled: false })
  test('account setup is direct and any commission is disclosed before a separate choice', async ({
    page,
  }) => {
    const external: string[] = []
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.origin === origin) return route.continue()
      external.push(url.hostname)
      return route.abort()
    })
    const signup = 'https://dashboard.uptimerobot.com/sign-up'
    const root = origin + brand.base
    const enabled: boolean[] = []
    for (const sv of [false, true]) {
      const start = root + (sv ? 'sv/' : '')
      await page.goto(start)
      const note = page.locator('.account-note')
      await expect(note).toBeVisible()
      await expect(note).toContainText(sv ? 'konto hos UptimeRobot' : 'UptimeRobot account')
      await expect(note.locator('a')).toHaveAttribute('href', signup)
      await page.locator('#mcp a').click()
      await expect(page).toHaveURL(start + 'guide/#mcp')
      await expect(page.locator('h2#mcp')).toBeInViewport()
      await expect(page.locator('article')).toContainText('npm run --silent mcp:config')
      await expect(page.locator('article')).toContainText('WebMCP')
      await page.locator('.guide-index a[href="#account"]').click()
      const setup = page.locator('#account + ol')
      await expect(setup.locator('a').first()).toHaveAttribute('href', signup)
      await expect(setup).toContainText('HTTP(S)')
      await expect(setup.locator('strong')).toHaveText('Read-only API Key')
      await page.goto(start + 'about/')
      const block = page.locator('#uptimerobot')
      enabled.push(await block.isVisible())
      if (!enabled.at(-1)) {
        await expect(page.locator('a[rel~=sponsored]')).toHaveCount(0)
        continue
      }
      await expect(block.locator('h2')).toHaveText(
        sv ? 'Reklam för UptimeRobot' : 'Advertisement for UptimeRobot',
      )
      await expect(block.locator('#commission')).toContainText(brand.author)
      await expect(block.locator('#commission')).toContainText(sv ? 'provision' : 'commission')
      const choices = block.locator('a')
      await expect(choices).toHaveCount(2)
      await expect(choices.first()).toHaveAttribute('href', 'https://uptimerobot.com/')
      await expect(choices.last()).toHaveAttribute(
        'href',
        /^https:\/\/uptimerobot\.com\/\?red=[a-zA-Z0-9_-]+$/,
      )
      await expect(choices.last()).toHaveAttribute('rel', 'sponsored nofollow noreferrer')
      await expect(choices.last()).toHaveAttribute('aria-describedby', 'commission')
      await expect(choices.last()).toHaveAccessibleDescription(sv ? /provision/ : /commission/)
      for (const width of [320, 1280]) {
        await page.setViewportSize({ width, height: 800 })
        await expect(choices.first()).toBeVisible()
        await expect(choices.last()).toBeVisible()
        const [direct, affiliate] = await choices.evaluateAll((links) =>
          links.map((link) => link.getBoundingClientRect().width),
        )
        expect(Math.abs(direct - affiliate)).toBeLessThan(1)
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      }
    }
    expect(enabled[0]).toBe(enabled[1])
    expect(external).toEqual([])
  })

  test('guides, privacy and bilingual incident examples still work before scripts load', async ({ page }) => {
    const violations: string[] = []
    await page.route('**/*', (route) => {
      const r = route.request()
      const target = new URL(r.url())
      if (target.origin === origin && r.method() === 'GET' && !target.search) return route.continue()
      violations.push(r.resourceType())
      return route.abort()
    })
    for (const path of ['/', brand.base]) {
      for (const lang of ['sv', 'en']) {
        const base = origin + path
        const start = base + (lang === 'sv' ? 'sv/' : '')
        await page.goto(start)
        await expect(page.locator('.scene-switch')).toBeHidden()
        await expect(page.locator('[data-scene=incident]')).toBeVisible()
        await expect(page.locator('[data-scene=incident]')).toContainText('00:00:15')
        await expect(page.locator('form,input')).toHaveCount(0)
        await expect(page.locator('.actions .primary')).toHaveAttribute(
          'href',
          new RegExp('app/#' + lang + '$'),
        )
        await page.locator('.install').click()
        await expect(page).toHaveURL(start + 'guide/#local')
        await expect(page.locator('#local')).toBeInViewport()
        await expect(page.locator('pre').first()).toContainText('npm run setup:local')
        await page.locator('.guide-index a[href="#display"]').click()
        await expect(page.locator('#display')).toBeInViewport()
        await page.locator('.guide-index a[href$="#support"]').click()
        await expect(page).toHaveURL(start + 'about/#support')
        await expect(page.locator('#support')).toBeInViewport()
        await expect(page.locator('.support').last()).toContainText('UptimeRobot v3')
        await page.locator('.site-footer a[href$="#privacy"]').click()
        await expect(page.locator('#privacy')).toBeInViewport()
        await expect(page.locator('html')).toHaveAttribute('lang', lang)
        const picker = page.locator('.language-picker')
        await picker.locator('summary').click()
        await expect(picker.locator('.language-contribute a')).toHaveAttribute(
          'href',
          new RegExp('translate/#' + lang + '$'),
        )
        await expect(picker.locator('[aria-current]')).toHaveAttribute('lang', lang)
        const next = lang === 'sv' ? 'en' : 'sv'
        await picker.locator('a[hreflang="' + next + '"]').click()
        await expect(page.locator('html')).toHaveAttribute('lang', next)
        await expect(page).toHaveURL(base + (next === 'sv' ? 'sv/' : ''))
      }
    }
    expect(violations).toEqual([])
  })
})
