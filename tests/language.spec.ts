import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { brand } from '../brand.ts'
import { languageName, tx } from '../packages/contracts/language.ts'
import { AxeBuilder } from '@axe-core/playwright'

const base = 'http://127.0.0.1:4187' + brand.base
test.use({ locale: 'sv-SE' })

async function current(page: Page, code: 'en' | 'sv') {
  await expect(page.locator('html')).toHaveAttribute('lang', code)
  const picker = page.locator('.language-picker')
  await expect(picker.locator('.language-name')).toHaveText(languageName(code))
  await expect(picker.locator('.language-code')).toHaveText(code.toUpperCase())
  if (page.viewportSize()!.width > 1080) await expect(picker.locator('.language-name')).toBeVisible()
  else await expect(picker.locator('.language-code')).toBeVisible()
}

async function preview(page: Page, code: 'en' | 'sv', canonical: string, site: string) {
  const en = code === 'en'
  const meta = (key: string) => page.locator('meta[property="og:' + key + '"]')
  const description = await page.locator('meta[name=description]').getAttribute('content')
  expect(description).toBeTruthy()
  await expect(meta('title')).toHaveAttribute('content', await page.title())
  await expect(meta('description')).toHaveAttribute('content', description!)
  await expect(meta('url')).toHaveAttribute('content', canonical)
  await expect(meta('locale')).toHaveAttribute('content', en ? 'en_GB' : 'sv_SE')
  await expect(meta('locale:alternate')).toHaveAttribute('content', en ? 'sv_SE' : 'en_GB')
  await expect(meta('image:alt')).toHaveAttribute(
    'content',
    en ? /Simulated payment gateway/ : /Simulerat avbrott/,
  )
  const asset = 'screens/incident-' + code + '.webp'
  await expect(meta('image')).toHaveAttribute('content', site + asset)
  const dimensions = await page.evaluate(async (source) => {
    const image = new Image()
    image.src = source
    await image.decode()
    return [image.naturalWidth, image.naturalHeight].map(String)
  }, base + asset)
  await expect(meta('image:width')).toHaveAttribute('content', dimensions[0])
  await expect(meta('image:height')).toHaveAttribute('content', dimensions[1])
  return description!
}

test('English is the default even on a Swedish device, with matching text, images and canonical links', async ({
  page,
}) => {
  const descriptions = new Set<string>()
  let site = ''
  for (const section of ['', 'guide/', 'about/']) {
    await page.goto(base + section)
    await current(page, 'en')
    const canonical = await page.locator('[rel=canonical]').getAttribute('href')
    const alternate = (lang: string) => page.locator('link[hreflang="' + lang + '"]')
    await expect(alternate('en')).toHaveAttribute('href', canonical!)
    await expect(alternate('x-default')).toHaveAttribute('href', canonical!)
    const swedish = await alternate('sv').getAttribute('href')
    expect(swedish).toBe(canonical!.slice(0, canonical!.length - section.length) + 'sv/' + section)
    if (!section) site = canonical!
    expect(canonical).toBe(site + section)
    descriptions.add(await preview(page, 'en', canonical!, site))
    await expect(page.locator('.mast .primary')).toHaveText('Open app')
    if (!section) {
      await expect(page.locator('h1')).toContainText('Spot outages.')
      await expect(page.locator('[data-scene=incident]')).toContainText('Payment gateway')
      await expect(page.locator('.steps img[src*="screens/"][src*="-en"]')).toHaveCount(6)
    }
    const menu = page.locator('details.language-picker')
    await menu.locator('summary').click()
    await expect(menu.locator('[aria-current]')).toHaveText('English')
    await menu.getByRole('link', { name: 'Svenska' }).click()
    await expect(page).toHaveURL(base + 'sv/' + section)
    await current(page, 'sv')
    await expect(page.locator('[rel=canonical]')).toHaveAttribute('href', swedish!)
    descriptions.add(await preview(page, 'sv', swedish!, site))
    await expect(page.locator('.mast .primary')).toHaveText('Öppna appen')
    if (!section) {
      await expect(page.locator('[data-scene=incident]')).toContainText('Betalväxel')
      await expect(page.locator('.steps img[src*="screens/"][src*="-sv"]')).toHaveCount(6)
    }
    await page.goto(base + 'en/' + section)
    await current(page, 'en')
    await expect(page.locator('[rel=canonical]')).toHaveAttribute('href', canonical!)
  }
  expect(descriptions.size).toBe(6)
})

test('the language menu works on a phone, respects keyboard focus and preserves a guide section', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 })
  await page.goto(base + 'guide/#local')
  await current(page, 'en')
  const picker = page.locator('details.language-picker')
  const toggle = picker.locator('summary')
  await expect(toggle).toHaveAccessibleName(/Language\s+EN/)
  expect(
    await page
      .locator('pre')
      .first()
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBe(0)
  await toggle.focus()
  await page.keyboard.press('Enter')
  await expect(picker.locator('.language-list')).toBeInViewport({ ratio: 0.99 })
  await page.keyboard.press('Tab')
  await page.keyboard.press('Escape')
  await expect(toggle).toBeFocused()
  await expect(picker.locator('.language-list')).toBeHidden()
  await toggle.click()
  await page.locator('.mast .brand').focus()
  await expect(picker.locator('.language-list')).toBeHidden()
  await toggle.click()
  const check = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(check.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
  await picker.getByRole('link', { name: 'Svenska' }).click()
  await expect(page).toHaveURL(base + 'sv/guide/#local')
  await expect(page.locator('#local')).toBeInViewport()
  await current(page, 'sv')
  await toggle.click()
  await picker.getByRole('link', { name: 'English' }).click()
  await expect(page).toHaveURL(base + 'guide/#local')
  await toggle.click()
  await picker.getByRole('link', { name: 'Help translate' }).click()
  await expect(page).toHaveURL(base + 'translate/#en')
  await current(page, 'en')
})

test('the browser, demo, designer and translation editor all show the selected language across reloads', async ({
  page,
}) => {
  for (const tool of ['app', 'theme', 'demo', 'translate']) {
    for (const file of tool === 'app' ? [false] : [false, true]) {
      const url = file
        ? pathToFileURL(resolve('artifacts/' + brand.name + '-' + tool + '.html')).href
        : base + tool + '/'
      await page.goto(url)
      const picker = page.locator('select.lang')
      for (const code of ['en', 'sv', 'en'] as const) {
        const t = tx(code)
        await current(page, code)
        await expect(picker).toHaveValue(code)
        await expect(picker).toHaveAccessibleName(t('wall.language'))
        if (file) await expect(page.locator('.credits > summary')).toHaveText(t('demo.licenses'))
        if (tool === 'app') await expect(page.locator('h1')).toHaveText(t('vault.yourWallboardInThisBrowser'))
        if (tool === 'theme') await expect(page.locator('.studio-title h1')).toHaveText(t('theme.buildTitle'))
        if (tool === 'demo') await expect(page.locator('.tag')).toContainText(t('demo.simulation'))
        if (tool === 'translate')
          await expect(page.locator('h1')).toContainText(code === 'en' ? 'Translate' : 'Översätt')
        if (page.url() === url + '#en') break
        const next = code === 'en' ? 'sv' : 'en'
        await picker.selectOption(next)
        await current(page, next)
        await expect(page).toHaveURL(url + '#' + next)
        await page.reload()
      }
    }
  }
  await page.goto(base + 'app/#unknown')
  await current(page, 'en')
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])
})
