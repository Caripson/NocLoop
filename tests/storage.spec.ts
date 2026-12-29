import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { open } from '../apps/web/vault.ts'
const base = 'http://127.0.0.1:4187/NocLoop/'
const phrase = 'test-only-long-phrase',
  next = 'changed test passphrase'
async function form(p: Page, pw: string, repeat = false) {
  await p.locator('[name=phrase]').fill(pw)
  if (repeat) await p.locator('[name=repeat]').fill(pw)
  await p.locator('.login form button').click()
}
async function fresh(p: Page) {
  await p.goto(base + 'app/#en')
  await form(p, phrase, true)
  await p.getByRole('button', { name: 'Vault', exact: true }).click()
}
test('backup, empty profile restore, change and deletion', async ({ browser, page }) => {
  await fresh(page)
  await page.locator('[name=phrase]').fill(phrase)
  const wait = page.waitForEvent('download')
  await page.getByText('Save encrypted backup').click()
  const download = await wait,
    file = await download.path()
  const raw = JSON.parse(readFileSync(file, 'utf8'))
  expect((await open(raw, phrase)).data.token).toBe('')
  const other = await browser.newPage()
  await other.goto(base + 'app/#en')
  await other.getByRole('button', { name: 'Restore backup' }).click()
  await other
    .locator('[name=file]')
    .setInputFiles({ name: 'bad.vault', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await form(other, phrase, true)
  await expect(other.getByRole('alert')).toBeVisible()
  await other.locator('[name=file]').setInputFiles(file)
  await form(other, phrase, true)
  await expect(other.locator('[name=token]')).toHaveValue('')
  await other.close()
  await page.locator('[name=first]').fill(next)
  await page.locator('[name=second]').fill(next)
  await page.getByText('Change and lock').click()
  await form(page, phrase)
  await expect(page.getByRole('alert')).toBeVisible()
  await form(page, next)
  await page.getByRole('button', { name: 'Vault', exact: true }).click()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Delete vault', exact: true }).click()
  await expect(page.locator('[name=repeat]')).toBeVisible()
})
test('unreadable storage, tampering, failed transaction, isolated demo', async ({ page }) => {
  await fresh(page)
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = function () {
      throw new DOMException('Full', 'QuotaExceededError')
    }
  })
  await page.locator('[name=first]').fill(next)
  await page.locator('[name=second]').fill(next)
  await page.getByText('Change and lock').click()
  await expect(page.locator('.notice')).toBeVisible()
  await page.reload()
  await form(page, phrase)
  await expect(page.locator('[name=token]')).toBeVisible()
  await page.goto(base + 'demo/')
  await expect(page.locator('.wall')).toBeVisible()
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => {
      const r = indexedDB.open('nocloop-v1')
      r.onsuccess = () => ok(r.result)
    })
    await new Promise<void>((ok) => {
      const tx = db.transaction('vault', 'readwrite')
      const store = tx.objectStore('vault')
      const get = store.get('current')
      get.onsuccess = () => store.put({ ...get.result, revision: get.result.revision + 1 }, 'current')
      tx.oncomplete = () => ok()
    })
    db.close()
  })
  await page.goBack()
  await expect(page.locator('[name=phrase]')).toBeVisible()
  await form(page, phrase)
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.locator('[name=repeat]')).toHaveCount(0)
})
test('unavailable storage is never downgraded', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }))
  await page.goto(base + 'app/#en')
  await expect(page.getByText('Secure storage unavailable')).toBeVisible()
  await expect(page.locator('input')).toHaveCount(0)
})
