import { test, expect } from '@playwright/test'
import { brand } from '../brand.ts'

const origin = 'http://127.0.0.1:4187'
test.describe('static navigation', () => {
  test.use({ javaScriptEnabled: false })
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
