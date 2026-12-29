import { test, expect } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import { brand } from '../brand.ts'
import { messageIds } from '../packages/contracts/translation.ts'
const origin = 'http://127.0.0.1:4187'
const url = origin + brand.base
test('contribute one line in either UI language, reopen it locally and keep drafts out of requests and storage', async ({
  page,
  context,
}) => {
  const violations: string[] = []
  await page.route('**/*', async (r) => {
    const req = r.request()
    const u = new URL(req.url())
    if (
      u.origin !== origin ||
      req.method() !== 'GET' ||
      u.search ||
      req.postData() ||
      /Kierros/.test(u.href) ||
      ['xhr', 'fetch', 'eventsource'].includes(req.resourceType())
    ) {
      violations.push(req.resourceType())
      return r.abort()
    }
    return r.continue()
  })
  await page.goto(url + 'about/')
  await page.locator('.site-footer a[href*="translate"]').click()
  await expect(page).toHaveURL(url + 'translate/#sv')
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute(
    'content',
    /connect-src 'none'/,
  )
  const save = page.locator('aside .primary')
  const patrol = page.locator('[name="wall.patrol"]')
  await expect(save).toBeDisabled()
  await page.locator('input[name=language]').fill('fi')
  await expect(page.locator('input[name=name]')).toHaveValue('Suomi')
  await patrol.fill('Kierros')
  await expect(save).toBeEnabled()
  await expect(page.locator('progress')).toHaveAttribute('max', String(messageIds.length))
  await expect(page.locator('progress')).toHaveJSProperty('value', 1)
  await page.locator('a.lang').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(patrol).toHaveValue('Kierros')
  await page.getByRole('button', { name: 'First empty line' }).click()
  await expect(page.locator('[name="wall.confirmedOutage"]')).toBeFocused()
  const planned = { language: 'fi', name: 'Suomi', messages: { 'wall.patrol': 'Kierros' } }
  await page.locator('summary').click()
  await expect(page.locator('textarea[readonly]')).toHaveValue(JSON.stringify(planned, null, 2) + '\n')
  await expect(page.locator('a[target="_blank"]')).toHaveAttribute(
    'href',
    'https://github.com/' + brand.repo + '/issues/new?template=translation.yml',
  )
  const got = page.waitForEvent('download')
  await save.click()
  const downloaded = await got
  expect(downloaded.suggestedFilename()).toBe('fi.json')
  const path = await downloaded.path()
  expect(JSON.parse(await readFile(path, 'utf8'))).toEqual(planned)
  await page.goto(origin + '/translate/#en')
  await expect(patrol).toHaveValue('')
  const choice = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Open draft' }).click()
  await (await choice).setFiles(path)
  await expect(patrol).toHaveValue('Kierros')
  const input = page.locator('input[type=file]')
  await input.setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...planned, privateData: 'hidden' })),
  })
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(patrol).toHaveValue('Kierros')
  await patrol.fill('Luonnos')
  page.once('dialog', (d) => void d.dismiss())
  await input.setInputFiles(path)
  await expect(patrol).toHaveValue('Luonnos')
  page.once('dialog', (d) => void d.accept())
  await input.setInputFiles(path)
  await expect(patrol).toHaveValue('Kierros')
  expect(
    await page.evaluate(async () => [
      localStorage.length,
      sessionStorage.length,
      (await caches.keys()).length,
      typeof indexedDB.databases === 'function' ? (await indexedDB.databases()).length : 0,
    ]),
  ).toEqual([0, 0, 0, 0])
  expect(await context.cookies()).toEqual([])
  expect(violations).toEqual([])
})
test('find text by area or either source language, validate placeholders, paginate and support mobile', async ({
  page,
}) => {
  await page.goto(url + 'demo/#en')
  await page.getByRole('link', { name: 'Help translate' }).click()
  await expect(page.locator('h1')).toHaveText('Translate ' + brand.name)
  const search = page.getByRole('searchbox')
  const save = page.locator('aside .primary')
  await page.locator('input[name=language]').fill('pt-BR')
  await expect(page.locator('[name=name]')).toHaveValue('Português (Brasil)')
  await page.locator('.filters select').selectOption('theme')
  await expect(page.locator('.phrase textarea')).toHaveCount(6)
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.locator('.position')).toContainText('7–')
  await page.getByRole('button', { name: 'Previous' }).click()
  await expect(page.locator('.position')).toContainText('1–')
  await search.fill('Bekräftat avbrott')
  await expect(search).toBeFocused()
  await expect(search).toHaveValue('Bekräftat avbrott')
  await expect(page.locator('.phrase')).toHaveCount(0)
  await page.getByRole('button', { name: 'Show all lines' }).click()
  await search.fill('Bekräftat avbrott')
  await expect(page.locator('[name="wall.confirmedOutage"]')).toBeVisible()
  await search.fill('token goes directly')
  const notice = page.locator('[name="source.readOnlyKeyNotice"]')
  await notice.fill('sem nome')
  await expect(notice).toHaveAttribute('aria-invalid', 'true')
  await expect(save).toBeDisabled()
  await search.fill('patrol')
  await page.getByRole('button', { name: /Review line/ }).click()
  await expect(notice).toBeFocused()
  await notice.fill('{brand} · texto')
  await expect(notice).toHaveAttribute('aria-invalid', 'false')
  await expect(save).toBeEnabled()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  const result = await new AxeBuilder({ page }).analyze()
  expect(result.violations.map((v) => v.id)).toEqual([])
})
