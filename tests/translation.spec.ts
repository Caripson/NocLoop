import { test, expect } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { languages, tx } from '../packages/contracts/language.ts'
import { brand } from '../brand.ts'
import { messageIds } from '../packages/contracts/translation.ts'
const origin = 'http://127.0.0.1:4187'
const url = origin + brand.base
const simulation = (code: string, fallback: 'en' | 'sv') =>
  tx(languages.find((l) => l === code) ?? fallback)('wall.simulation')
test('standalone contributor file works without a server or internet and round-trips a single line', async ({
  page,
  context,
}) => {
  const traffic: string[] = [],
    errors: string[] = []
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) traffic.push(req.url())
  })
  page.on('pageerror', (err) => errors.push(err.message))
  await context.setOffline(true)
  const path = pathToFileURL(resolve('artifacts/' + brand.name + '-translate.html')).href
  await page.goto(path)
  await expect(page.locator('.brand')).toHaveText(brand.name)
  await expect(page.locator('a:not([href^="#"])')).toHaveCount(0)
  await expect(page.locator('select.lang')).toHaveValue('en')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.locator('select[name=target]').selectOption('de')
  await page.locator('[name="wall.recovered"]').fill('Wiederhergestellt')
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save JSON file' }).click()
  const raw = await readFile(await (await file).path(), 'utf8')
  expect(JSON.parse(raw)).toEqual({
    language: 'de',
    name: 'Deutsch',
    messages: { 'wall.recovered': 'Wiederhergestellt' },
  })
  await page.reload()
  await expect(page.locator('[name="wall.recovered"]')).toHaveValue('')
  await page
    .locator('[type=file]')
    .setInputFiles({ name: 'de.json', mimeType: 'application/json', buffer: Buffer.from(raw) })
  await expect(page.locator('[name="wall.recovered"]')).toHaveValue('Wiederhergestellt')
  expect(traffic).toEqual([])
  expect(errors).toEqual([])
})
test('review suggestions on a fictional wall, search the draft and edit a distant line offline', async ({
  page,
  context,
}) => {
  const unexpected: string[] = []
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) unexpected.push(req.resourceType())
  })
  page.on('pageerror', (err) => unexpected.push(err.name))
  await context.setOffline(true)
  await page.goto(pathToFileURL(resolve('artifacts/' + brand.name + '-translate.html')).href + '#sv')
  const draft = {
    language: 'fi',
    name: 'Suomi',
    messages: {
      'wall.patrol': 'Kierros',
      'wall.confirmedOutage': 'Vahvistettu häiriö',
      'wall.recovered': 'Palautunut',
      'wall.healthy': 'Kunnossa',
      'wall.owner': 'Vastuuhenkilö',
      'wall.services': 'palvelua',
      'wall.duration': 'Kesto',
      'theme.preview': 'Esikatselu',
    },
  }
  await page.locator('input[type=file]').setInputFiles({
    name: 'fi.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(draft)),
  })
  await page.getByRole('searchbox').fill('Patrull')
  const review = page.getByRole('button', { name: 'Granska mina förslag' })
  await review.click()
  const modal = page.getByRole('dialog', { name: 'Mina förslag' })
  await expect(modal.locator('.review-line')).toHaveCount(8)
  await modal.getByRole('button', { name: 'Patrull' }).click()
  await expect(modal.locator('.wall-head strong')).toHaveText('Kierros')
  await expect(modal.locator('.metric.up .state').first()).toHaveText('Kunnossa')
  await expect(modal.locator('.source')).toContainText(simulation('fi', 'sv'))
  await modal.getByRole('button', { name: 'P1 · Avbrott' }).click()
  await expect(modal.locator('.wall-head strong')).toContainText('Vahvistettu häiriö')
  await expect(modal.locator('.people')).toContainText('Vastuuhenkilö')
  await page.setViewportSize({ width: 320, height: 640 })
  await modal.getByRole('button', { name: 'Återställning' }).click()
  await expect(modal.locator('.wall-head strong')).toHaveText('Palautunut')
  await expect(modal.locator('.elapsed')).toContainText('Kesto')
  await expect(modal.locator('a')).toHaveCount(0)
  expect(await modal.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1)
  await modal.getByRole('button', { name: 'Lista' }).click()
  await modal.getByRole('searchbox').fill('ESIKATSELU')
  await expect(modal.locator('.review-line')).toHaveCount(1)
  await modal.getByRole('button', { name: 'Ändra theme.preview' }).click()
  await expect(modal).toHaveCount(0)
  const field = page.locator('[name="theme.preview"]')
  await expect(field).toBeFocused()
  await field.fill('<b>Esikatselu</b>')
  await expect(review).toHaveCount(0)
  await field.fill('Esikatselu 2')
  await review.click()
  await expect(modal).toContainText('Esikatselu 2')
  await page.keyboard.press('Escape')
  await expect(review).toBeFocused()
  await review.click()
  await modal.getByRole('button', { name: 'Stäng granskning' }).click()
  await expect(review).toBeFocused()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Spara JSON-fil' }).click()
  const proposed = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(proposed).toEqual({ ...draft, messages: { ...draft.messages, 'theme.preview': 'Esikatselu 2' } })
  expect(unexpected).toEqual([])
})
test('contributors can combine local drafts and review each wording conflict before applying', async ({
  page,
  context,
}) => {
  const outbound: string[] = []
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) outbound.push(r.resourceType())
  })
  await context.setOffline(true)
  await page.goto(pathToFileURL(resolve('artifacts/' + brand.name + '-translate.html')).href + '#en')
  const first = page.locator('[name="wall.patrol"]')
  const second = page.locator('[name="wall.confirmedOutage"]')
  const third = page.locator('[name="wall.recovered"]')
  const combine = page.getByRole('button', { name: 'Combine drafts', exact: true })
  const dialog = page.getByRole('dialog')
  const apply = dialog.getByRole('button', { name: 'Merge', exact: true })
  async function include(proposal: unknown) {
    const pending = page.waitForEvent('filechooser')
    await combine.click()
    await (
      await pending
    ).setFiles({
      name: 'suggestion.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(proposal)),
    })
  }
  await page.locator('select[name=target]').selectOption('de')
  await first.fill('Rundgang')
  await second.fill('Bestätigter Ausfall')
  const additions = {
    language: 'de',
    name: 'Deutsch',
    messages: {
      'wall.patrol': 'Kontrollgang',
      'wall.confirmedOutage': 'Ausfall bestätigt',
      'wall.recovered': 'Wiederhergestellt',
    },
  }
  await include({ ...additions, language: 'de-AT' })
  await expect(page.getByRole('alert')).toContainText('same language code')
  await include({ ...additions, messages: { ...additions.messages, 'wall.recovered': '<script>' } })
  await expect(page.getByRole('alert')).toContainText('Could not read')
  await expect(third).toHaveValue('')
  await include(additions)
  await expect(dialog).toContainText('New lines 1')
  await expect(dialog).toContainText('Different suggestions 2')
  await expect(apply).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(combine).toBeFocused()
  await expect(first).toHaveValue('Rundgang')
  await expect(third).toHaveValue('')
  await page.setViewportSize({ width: 390, height: 844 })
  await include(additions)
  await dialog.getByRole('radio', { name: /Your draft.*Rundgang/ }).check()
  await expect(apply).toBeDisabled()
  await dialog.getByRole('radio', { name: /From file.*Ausfall bestätigt/ }).check()
  await expect(apply).toBeEnabled()
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await apply.click()
  await expect(dialog).toHaveCount(0)
  await expect(combine).toBeFocused()
  await expect(first).toHaveValue('Rundgang')
  await expect(second).toHaveValue('Ausfall bestätigt')
  await expect(third).toHaveValue('Wiederhergestellt')
  await expect(page.getByRole('status')).toContainText('Drafts combined')
  const combined = { ...additions, messages: { ...additions.messages, 'wall.patrol': 'Rundgang' } }
  await include(combined)
  await expect(dialog).toContainText('Identical lines 3')
  await expect(apply).toBeDisabled()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save JSON file' }).click()
  expect(JSON.parse(await readFile(await (await file).path(), 'utf8'))).toEqual(combined)
  expect(outbound).toEqual([])
})
test('each registered language is selectable in a new vault, the demo and its standalone file', async ({
  page,
}) => {
  for (const lang of languages) {
    const t = tx(lang)
    for (const base of [
      url + 'app/',
      url + 'demo/',
      pathToFileURL(resolve('artifacts/' + brand.name + '-demo.html')).href,
    ]) {
      await page.goto(base + '#' + lang)
      await expect(page.locator('html')).toHaveAttribute('lang', lang)
      await expect(page.locator('select.lang')).toHaveValue(lang)
      if (base === url + 'app/')
        await expect(page.locator('.login form button')).toContainText(t('vault.createVault'))
      else await expect(page.locator('.wall-head')).toContainText(t('wall.patrol'))
    }
  }
})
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
  await page.goto(url + 'sv/about/')
  await page.locator('.site-footer a[href*="translate"]').click()
  await expect(page).toHaveURL(url + 'translate/#sv')
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute(
    'content',
    /connect-src 'none'/,
  )
  const save = page.locator('aside .primary')
  const patrol = page.locator('[name="wall.patrol"]')
  await expect(save).toBeDisabled()
  await page.locator('select[name=target]').selectOption('fi')
  await expect(page.locator('.rowLabel bdi').first()).toHaveText('Suomi')
  await patrol.fill('Kierros')
  await expect(save).toBeEnabled()
  await expect(page.locator('progress')).toHaveAttribute('max', String(messageIds.length))
  await expect(page.locator('progress')).toHaveJSProperty('value', 1)
  await page.locator('select.lang').selectOption('en')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(patrol).toHaveValue('Kierros')
  await page.getByRole('button', { name: 'Review my suggestions' }).click()
  const dialog = page.getByRole('dialog', { name: 'My suggestions' })
  await expect(dialog.locator('.review-line')).toHaveCount(1)
  await dialog.getByRole('button', { name: 'Patrol', exact: true }).click()
  await expect(dialog.locator('.wall-head strong')).toHaveText('Kierros')
  await expect(dialog.locator('.source')).toContainText(simulation('fi', 'en'))
  const check = await new AxeBuilder({ page }).analyze()
  expect(check.violations.map((v) => v.id)).toEqual([])
  await dialog.getByRole('button', { name: 'Close review' }).click()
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
  // The text is still unchanged while File.text() is pending. Wait for the
  // first prompt to close before attaching a handler for the second import.
  await Promise.all([page.waitForEvent('dialog').then((d) => d.dismiss()), input.setInputFiles(path)])
  await expect(page.getByRole('button', { name: 'Open draft' })).toBeEnabled()
  await expect(patrol).toHaveValue('Luonnos')
  await Promise.all([page.waitForEvent('dialog').then((d) => d.accept()), input.setInputFiles(path)])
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
  await page.locator('select[name=target]').selectOption('pt-BR')
  await expect(page.locator('.rowLabel bdi').first()).toHaveText('Português (Brasil)')
  await page.locator('.filters select[name=section]').selectOption('theme')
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
  await expect(page.locator('.phrase p[lang="sv"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Show matches · Svenska' }).click()
  await expect(page.locator('[name="wall.confirmedOutage"]')).toBeVisible()
  await expect(page.locator('.phrase p[lang="sv"]').first()).toContainText('Bekräftat avbrott')
  await page.locator('[name=compare]').selectOption('')
  await search.fill('token goes directly')
  await expect(page.locator('.phrase p[lang="sv"]')).toHaveCount(0)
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

test('copy is explicit and exports only valid suggestions, with manual selection when clipboard access fails', async ({
  page,
}) => {
  const writes: string[] = []
  await page.exposeFunction('testCopy', async (value: string) => {
    writes.push(value)
  })
  // A test double keeps this drill out of the system clipboard, including on developer machines.
  await page.addInitScript(() => {
    const fixture = window as unknown as { testCopy: (value: string) => Promise<void> }
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (value: string) => fixture.testCopy(value) },
    })
  })
  await page.goto(url + 'sv/')
  await page.locator('.language-picker summary').click()
  await page.locator('.language-contribute a').click()
  await expect(page).toHaveURL(url + 'translate/#sv')
  const copy = page.getByRole('button', { name: 'Kopiera JSON' })
  await expect(copy).toHaveCount(0)
  await page.locator('select[name=target]').selectOption('de')
  const patrol = page.locator('[name="wall.patrol"]')
  await patrol.fill('Rundgang')
  await expect(copy).toBeVisible()
  expect(writes).toEqual([])
  await copy.click()
  await expect(page.locator('.copy-draft p')).toContainText('Kopierat')
  expect(writes.map((text) => JSON.parse(text))).toEqual([
    { language: 'de', name: 'Deutsch', messages: { 'wall.patrol': 'Rundgang' } },
  ])
  await patrol.fill('Alert <>')
  await expect(copy).toHaveCount(0)
  await patrol.fill('Überblick')
  await expect(page.locator('.copy-draft p')).toBeEmpty()
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: () => Promise.reject(new DOMException('Denied', 'NotAllowedError')),
      },
    }),
  )
  await copy.click()
  const manual = page.locator('.copy-draft textarea')
  await expect(manual).toBeVisible()
  await expect(manual).toBeFocused()
  expect(
    await manual.evaluate((el: HTMLTextAreaElement) => [
      el.selectionStart,
      el.selectionEnd === el.value.length,
    ]),
  ).toEqual([0, true])
  expect(JSON.parse(await manual.inputValue()).messages).toEqual({ 'wall.patrol': 'Überblick' })
  await expect(page.locator('.copy-draft p')).toContainText('markerade texten')
  expect(writes).toHaveLength(1)
})

test('English editor compares a Swedish correction with the installed Swedish wallboard', async ({
  page,
  context,
}) => {
  await context.setOffline(true)
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await page.goto(pathToFileURL(resolve('artifacts/' + brand.name + '-translate.html')).href)
  await page.locator('select[name=target]').selectOption('sv')
  await expect(page.locator('.rowLabel bdi').first()).toHaveText('Svenska')
  await page.locator('[name="wall.patrol"]').fill('Rond')
  await page.locator('[name="wall.confirmedOutage"]').fill('Bekräftat avbrott')
  const review = page.getByRole('button', { name: 'Review my suggestions' })
  await review.click()
  const dialog = page.getByRole('dialog', { name: 'My suggestions' })
  const row = dialog.locator('.review-line').filter({ hasText: 'wall.patrol' })
  await expect(row).toContainText('Current wording · Svenska')
  await expect(row.locator('p[lang=sv]')).toHaveText('Patrull')
  await expect(row.locator('bdi[lang=sv]')).toHaveText('Rond')
  await expect(dialog.getByText('Already in use.', { exact: true })).toHaveCount(1)
  await dialog.getByRole('button', { name: 'Patrol', exact: true }).click()
  await expect(dialog.locator('figcaption')).toContainText('Remaining text · Svenska')
  await expect(dialog.locator('.wall-head strong')).toHaveText('Rond')
  await expect(dialog.locator('.source')).toContainText(tx('sv')('wall.simulation'))
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('.language-name')).toHaveText('English')
  await page.keyboard.press('Escape')
  await expect(review).toBeFocused()
  await page.getByRole('button', { name: 'Copy JSON' }).click()
  const manual = page.locator('.copy-draft textarea')
  await expect(manual).toBeFocused()
  expect(JSON.parse(await manual.inputValue())).toEqual({
    language: 'sv',
    name: 'Svenska',
    messages: { 'wall.patrol': 'Rond', 'wall.confirmedOutage': 'Bekräftat avbrott' },
  })
})

test('English source text stands alone until the contributor chooses a comparison', async ({ page }) => {
  await page.goto(url + 'translate/')
  const sources = page.locator('.phrase p[lang]')
  const english = page.locator('.phrase p[lang=en]')
  const swedish = page.locator('.phrase p[lang=sv]')
  const first = page.locator('[name="wall.patrol"]')
  const compare = page.locator('[name=compare]')
  const target = page.locator('[name=target]')
  await expect(sources).toHaveCount(6)
  await expect(english).toHaveCount(6)
  await expect(english.first().locator('bdi')).toHaveText('Patrol')
  await expect(swedish).toHaveCount(0)
  await expect(target).toHaveAccessibleName('Translate into')
  await expect(target).toHaveValue('')
  await expect(compare).toHaveAccessibleName('Compare with')
  await target.selectOption('de')
  await expect(first).toHaveAttribute('lang', 'de')
  await expect(page.locator('.rowLabel').first()).toHaveText('Deutsch')
  await first.fill('Kontrollgang')
  await compare.selectOption('sv')
  await expect(swedish).toHaveCount(6)
  await expect(english).toHaveCount(6)
  await expect(swedish.first()).toContainText('Patrull')
  await expect(first).toHaveValue('Kontrollgang')
  await expect(page.locator('select.lang')).toHaveValue('en')
  await compare.selectOption('')
  await expect(swedish).toHaveCount(0)
  await compare.selectOption('sv')
  await page.locator('select.lang').selectOption('sv')
  await expect(compare).toHaveValue('')
  await expect(sources).toHaveCount(6)
  await expect(english).toHaveCount(0)
  await expect(swedish).toHaveCount(6)
  await expect(target).toHaveAccessibleName('Översätt till')
  await expect(target).toHaveValue('de')
  await expect(first).toHaveValue('Kontrollgang')
  await expect(first).toHaveAttribute('lang', 'de')
  await compare.selectOption('en')
  await expect(english).toHaveCount(6)
  await expect(swedish).toHaveCount(6)
  await page.locator('select.lang').selectOption('en')
  await expect(english).toHaveCount(6)
  await expect(swedish).toHaveCount(0)
  await expect(page.locator('.language-name')).toHaveText('English')
  await expect(page.locator('progress')).toHaveJSProperty('value', 1)
})

test('custom language codes stay editable and keep the original spelling on reopen', async ({
  page,
  context,
}) => {
  await context.setOffline(true)
  await page.goto(pathToFileURL(resolve('artifacts/' + brand.name + '-translate.html')).href)
  const target = page.getByRole('combobox', { name: 'Translate into' })
  const code = page.locator('input[name=language]')
  const name = page.locator('input[name=name]')
  const save = page.locator('aside .primary')
  const field = page.locator('[name="wall.patrol"]')
  await expect(code).toHaveCount(0)
  await target.selectOption('other')
  await field.fill('Ronde')
  await code.fill('fr_ca')
  await name.fill('Français (Canada)')
  await expect(code).toHaveAttribute('aria-invalid', 'true')
  await expect(save).toBeDisabled()
  await code.fill('fr-CA')
  await expect(field).toHaveAttribute('lang', 'fr-CA')
  await expect(name).toHaveValue('Français (Canada)')
  await expect(save).toBeEnabled()
  const file = page.waitForEvent('download')
  await save.click()
  const raw = await readFile(await (await file).path(), 'utf8')
  expect(JSON.parse(raw)).toEqual({
    language: 'fr-CA',
    name: 'Français (Canada)',
    messages: { 'wall.patrol': 'Ronde' },
  })
  await page.reload()
  const imported = { language: 'fr', name: 'français', messages: { 'wall.patrol': 'Ronde' } }
  await page.locator('[type=file]').setInputFiles({
    name: 'fr.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(imported)),
  })
  await expect(target).toHaveValue('other')
  await expect(code).toHaveValue('fr')
  await expect(name).toHaveValue(imported.name)
  await expect(field).toHaveValue('Ronde')
  await page.locator('.share summary').click()
  expect(JSON.parse(await page.locator('textarea[readonly]').inputValue())).toEqual(imported)
})
