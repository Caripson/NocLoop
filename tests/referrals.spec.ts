import { expect, test, type Page } from '@playwright/test'
import { brand } from '../brand.ts'
import { destinations, preferenceDays, referralPages } from '../packages/views/referrals.ts'

const base = 'http://127.0.0.1:4187' + brand.base
const storage = 'nocloop.uptimerobot.v1'
const choice = (page: Page) => page.locator('html')
const modal = (page: Page) => page.getByRole('dialog')
const settings = (page: Page) => page.locator('.site-footer [data-link-settings]')
const saved = (page: Page) =>
  page.evaluate((name) => JSON.parse(localStorage.getItem(name) ?? 'null'), storage)

// The request never reaches UptimeRobot, including in the configured release
// build. Record the navigation before returning an empty synthetic document.
async function visit(page: Page, path = '') {
  const outbound: string[] = []
  await page.context().route('**/*', async (route) => {
    const req = route.request()
    if (req.url().startsWith(base) && req.method() === 'GET') return route.continue()
    outbound.push(req.url())
    if (req.headers().referer || req.headers().authorization || req.headers().cookie)
      outbound.push('unexpected private header')
    return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Intercepted</title>' })
  })
  await page.goto(base + path)
  const enabled = (await settings(page).count()) === 1
  if (!enabled) {
    await expect(page.locator('[data-affiliate], #cc-main, [rel~=sponsored]')).toHaveCount(0)
    await expect(page.locator('script[src*="referrals-"]')).toHaveCount(0)
  }
  return { outbound, enabled }
}

test('the first signup click asks before leaving and honours either choice', async ({ page, context }) => {
  const { outbound, enabled } = await visit(page)
  const signup = page.locator('.account-note a')
  await expect(signup).toHaveAttribute('href', destinations.signup)
  if (!enabled) {
    await signup.click()
    await expect(page).toHaveURL(destinations.signup)
    expect(outbound).toEqual([destinations.signup])
    return
  }
  await expect(choice(page)).toHaveAttribute('data-referrals', 'ask')
  expect(await saved(page)).toBeNull()
  await signup.click()
  await expect(modal(page)).toContainText(brand.author)
  await expect(modal(page)).toContainText('commission')
  await expect(modal(page)).toContainText('30-day')
  await expect(modal(page).locator('.referral-row')).toHaveCount(3)
  await page.keyboard.press('Escape')
  await expect(modal(page)).toBeHidden()
  expect(await saved(page)).toBeNull()
  expect(outbound).toEqual([])
  const tagged = await signup.getAttribute('data-affiliate')
  expect(tagged).toMatch(/^https:\/\/dashboard\.uptimerobot\.com\/sign-up\?red=[a-zA-Z0-9_-]+$/)
  await signup.click()
  await modal(page).getByRole('button', { name: 'Use affiliate links' }).click()
  await expect(page).toHaveURL(tagged!)
  expect(outbound).toEqual([tagged])
  await page.goto(base + 'sv/guide/')
  expect((await saved(page)).categories).toEqual(['necessary', 'affiliate'])
  await page.evaluate((name) => localStorage.removeItem(name), storage)
  await page.reload()
  await page.locator('[data-provider=signup]').click()
  await expect(modal(page)).toContainText('provision')
  await modal(page).getByRole('button', { name: 'Använd direktlänkar' }).click()
  await expect(page).toHaveURL(destinations.signup)
  expect(outbound).toEqual([tagged, destinations.signup])
  expect(await context.cookies()).toEqual([])
})

test('moving the pointer across the affiliate list keeps all dialog text in place', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const { enabled } = await visit(page)
  test.skip(!enabled, 'This build has no affiliate settings')
  await settings(page).click()
  await expect(modal(page).locator('.referral-row')).toHaveCount(3)
  await page.evaluate(() => document.fonts.ready)
  const text = modal(page).locator('.pm__section-title, .pm__section-desc, .referral-row > *')
  const positions = () =>
    text.evaluateAll((nodes) =>
      nodes.map((node) => {
        const { x, y, width, height } = node.getBoundingClientRect()
        return [x, y, width, height]
      }),
    )
  await page.mouse.move(0, 0)
  const before = await positions()
  for (const section of await modal(page).locator('.pm__section').all()) {
    await section.hover()
    expect(await positions()).toEqual(before)
  }
  await page.mouse.move(0, 0)
  expect(await positions()).toEqual(before)
})

test('the page list covers every provider link, with the same destination after opt-in and withdrawal', async ({
  page,
  context,
}) => {
  const { outbound, enabled } = await visit(page)
  const other = await context.newPage()
  await other.goto(base + 'sv/guide/')
  if (enabled) {
    await settings(page).click()
    await expect(modal(page)).toBeVisible()
    await modal(page).getByRole('button', { name: 'Use affiliate links' }).click()
    await expect(choice(other)).toHaveAttribute('data-referrals', 'affiliate')
    const record = await saved(page)
    expect(record.expirationTime).toBeCloseTo(Date.now() + preferenceDays * 86400000, -5)
  }
  for (const prefix of ['', 'sv/', 'en/']) {
    for (const { path, links } of referralPages) {
      await page.goto(base + prefix + path)
      const anchors = page.locator('a[href*="uptimerobot.com/"]')
      const expected = !enabled && path === 'about/' ? [] : links
      await expect(anchors).toHaveCount(expected.length)
      for (const [index, key] of expected.entries()) {
        const link = anchors.nth(index)
        const direct = destinations[key]
        if (enabled) {
          await expect(link).toHaveAttribute('href', (await link.getAttribute('data-affiliate')) as string)
          const target = new URL((await link.getAttribute('href'))!)
          expect([...target.searchParams.keys()]).toEqual(['red'])
          expect(target.searchParams.get('red')).toMatch(/^[a-zA-Z0-9_-]{1,48}$/)
          target.search = ''
          expect(target.href).toBe(direct)
          await expect(link).toHaveAttribute('rel', 'sponsored nofollow noreferrer')
          await expect(link.locator('.ad-label')).toHaveText(prefix === 'sv/' ? 'Reklam' : 'Ad')
        } else await expect(link).toHaveAttribute('href', direct)
      }
    }
  }
  if (enabled) {
    await settings(other).click()
    await expect(modal(other)).toContainText('Du använder annonslänkar')
    await modal(other).getByRole('button', { name: 'Använd direktlänkar' }).click()
    await expect(choice(page)).toHaveAttribute('data-referrals', 'direct')
    await expect(page.locator('[data-provider=website]')).toHaveAttribute('href', destinations.website)
    await page.goto(base)
    await expect(choice(page)).toHaveAttribute('data-referrals', 'direct')
    await expect(page.locator('[data-provider=pricing]')).toHaveAttribute('href', destinations.pricing)
    await expect(page.locator('.ad-label:visible')).toHaveCount(0)
    await page.locator('[data-provider=pricing]').click()
    await expect(page).toHaveURL(destinations.pricing)
    expect(outbound).toEqual([destinations.pricing])
  } else expect(outbound).toEqual([])
  for (const path of ['app/', 'theme/', 'demo/', 'translate/']) {
    await page.goto(base + path)
    await expect(
      page.locator('script[src*="referrals-"],#cc-main,[data-affiliate],[data-link-settings]'),
    ).toHaveCount(0)
  }
})

test('an expired preference asks again and equal-sized choices work on small screens', async ({ page }) => {
  const { outbound, enabled } = await visit(page, 'sv/about/')
  if (!enabled) {
    await expect(settings(page)).toHaveCount(0)
    return
  }
  await settings(page).click()
  await modal(page).locator('[data-role=all]').click()
  await page.evaluate((name) => {
    const value = JSON.parse(localStorage.getItem(name)!)
    value.expirationTime = Date.now() - 1
    localStorage.setItem(name, JSON.stringify(value))
  }, storage)
  await page.reload()
  await expect(choice(page)).toHaveAttribute('data-referrals', 'ask')
  await page.locator('[data-provider=website]').click()
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 684 })
    const actions = modal(page).locator('button[data-role]')
    await expect(actions).toHaveCount(2)
    const [yes, no] = await actions.evaluateAll((nodes) =>
      nodes.map((el) => el.getBoundingClientRect().width),
    )
    expect(Math.abs(yes - no)).toBeLessThan(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
  await modal(page).getByRole('button', { name: 'Stäng utan att ändra' }).click()
  await settings(page).click()
  await modal(page).locator('[data-role=necessary]').click()
  expect(outbound).toEqual([])
  await expect(page).toHaveURL(base + 'sv/about/')
})

test('a direct choice works even with browser storage blocked', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Denied', 'SecurityError')
      },
    }),
  )
  const { outbound, enabled } = await visit(page, 'guide/')
  await page.locator('#account + ol a').last().click()
  if (enabled) await modal(page).getByRole('button', { name: 'Use direct links' }).click()
  await expect(page).toHaveURL(destinations.integrations)
  expect(outbound).toEqual([destinations.integrations])
})
