import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import {
  blank,
  fresh as createEnvelope,
  open,
  portable,
  Vault,
  type Envelope,
  type Records,
} from '../apps/web/vault.ts'
import { replay } from '../fixtures/scenario.ts'
import { png } from '../apps/companion/images.ts'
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

async function records(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ keys: IDBValidKey[]; values: Envelope[] }>((resolve, reject) => {
        const req = indexedDB.open('nocloop-v1')
        req.onerror = () => reject(Error('database'))
        req.onsuccess = () => {
          const db = req.result
          const tx = db.transaction('vault')
          const store = tx.objectStore('vault')
          const values = store.getAll(),
            keys = store.getAllKeys()
          tx.oncomplete = () => resolve({ keys: keys.result, values: values.result })
          tx.onabort = () => reject(Error('read'))
          db.close()
        }
      }),
  )
}
async function restoreImages(page: Page) {
  const data = blank('en')
  data.model = replay(150, 'en').m
  data.images = data.model.reports
    .slice(0, 2)
    .map((p) => ({ key: p.key, phase: p.phase, at: Date.now(), png: png(p).toString('base64') }))
  const old = await createEnvelope(phrase, portable(data))
  await page.goto(base + 'app/#en')
  await page.getByRole('button', { name: 'Restore backup' }).click()
  await page.locator('[name=file]').setInputFiles({
    name: 'legacy.vault',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(old.e)),
  })
  await form(page, phrase, true)
  await page.locator('.operator').waitFor()
  return data
}
test('legacy image migration is atomic, keeps ciphertext stable and preserves portable backup, rotation and erase', async ({
  page,
}) => {
  const data = await restoreImages(page)
  const theme = page.getByRole('button', { name: 'Theme', exact: true })
  const save = page.getByRole('button', { name: 'Save theme' })
  const done = page.locator('.notice')
  await theme.click()
  const initial = await records(page)
  expect(initial.keys).toEqual(['current'])
  expect(initial.values[0].format).toBe(1)
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value, key) {
      if (key === 'current' && value.format === 2) throw new DOMException('Full', 'QuotaExceededError')
      return put.call(this, value, key)
    }
  })
  await save.click()
  await expect(done).toContainText('Could not save')
  expect(await records(page)).toEqual(initial)
  await page.reload()
  await form(page, phrase)
  await theme.click()
  const title = page.locator('[name=displayTitle]')
  await title.fill('North Studio')
  await save.click()
  await expect(done).toHaveText('Done')
  const first = await records(page)
  expect(first.values).toHaveLength(3)
  expect(new Set(first.values.map((row) => row.iv)).size).toBe(3)
  expect(first.values.every((row) => row.format === 2)).toBe(true)
  expect(JSON.stringify(first)).not.toMatch(/North Studio|Payment gateway|iVBORw0KGgo|PRIVATE|operator@/)
  const index = first.keys.indexOf('current')
  const photos = first.keys.flatMap((id, i) => (id === 'current' ? [] : [i]))
  await expect(open(first.values[index], phrase)).rejects.toThrow()
  const missing: Records = { keys: [...first.keys], values: [...first.values] }
  missing.keys.splice(photos[0], 1)
  missing.values.splice(photos[0], 1)
  await expect(Vault.unlock(missing, phrase)).rejects.toThrow()
  const swapped = structuredClone(first)
  swapped.values[photos[0]] = first.values[photos[1]]
  await expect(Vault.unlock(swapped, phrase)).rejects.toThrow()
  const partial = structuredClone(first)
  partial.values[photos[0]].ciphertext = partial.values[photos[0]].ciphertext.slice(0, -8)
  await expect(Vault.unlock(partial, phrase)).rejects.toThrow()
  await page.reload()
  await form(page, phrase)
  await theme.click()
  await expect(title).toHaveValue('North Studio')
  await title.fill('Northern Operations')
  await save.click()
  await expect(done).toHaveText('Done')
  const later = await records(page)
  expect(later.keys).toEqual(first.keys)
  for (const i of photos) expect(later.values[i]).toEqual(first.values[i])
  expect(later.values[index].iv).not.toEqual(first.values[index].iv)
  expect(later.values[index].revision).toBe(first.values[index].revision + 1)
  const unlocked = await Vault.unlock(later, phrase)
  expect(unlocked.data.images).toEqual(data.images)
  expect(unlocked.vault.size).toEqual(later.values.reduce((sum, row) => sum + row.ciphertext.length, 0))
  unlocked.vault.close()
  await expect(unlocked.vault.write(unlocked.data)).rejects.toThrow()
  const settings = page.getByRole('button', { name: 'Vault', exact: true })
  await settings.click()
  const meter = page.locator('#vault-size')
  await expect(meter).toHaveAccessibleName('Encrypted vault data')
  await expect(meter).toHaveJSProperty(
    'value',
    later.values.reduce((sum, row) => sum + row.ciphertext.length, 0),
  )
  await expect(meter).toHaveJSProperty('max', 32 * 1024 * 1024)
  await expect(meter).toHaveAttribute('aria-valuetext', / KiB \/ 32 MiB$/)
  await expect(meter).toHaveAccessibleDescription(/additional space/)
  await page.locator('[name=phrase]').fill(phrase)
  const waiting = page.waitForEvent('download')
  await page.getByText('Save encrypted backup').click()
  const file = await (await waiting).path()
  const archived = await open(JSON.parse(readFileSync(file, 'utf8')), phrase)
  expect(archived.data.images).toEqual(data.images)
  expect(archived.data.model.config.profiles[0].theme?.title).toBe('Northern Operations')
  expect(archived.data.token).toBe('')
  await page.locator('[name=first]').fill(next)
  await page.locator('[name=second]').fill(next)
  await page.getByText('Change and lock').click()
  await page.locator('.login form').waitFor()
  const changed = await records(page)
  expect(changed.keys).toEqual(['current'])
  expect(changed.values[0].salt).not.toEqual(later.values[index].salt)
  await expect(Vault.unlock(changed, phrase)).rejects.toThrow()
  await form(page, next)
  await theme.click()
  await expect(title).toHaveValue('Northern Operations')
  await save.click()
  await expect(done).toHaveText('Done')
  expect((await records(page)).values).toHaveLength(3)
  await settings.click()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Delete vault', exact: true }).click()
  await page.locator('[name=repeat]').waitFor()
  expect((await records(page)).keys).toEqual([])
})

test('deleting one incident drops only its image and an unexpected record blocks the next edit', async ({
  page,
}) => {
  const data = await restoreImages(page)
  await page.getByRole('button', { name: 'Theme', exact: true }).click()
  await page.getByRole('button', { name: 'Save theme' }).click()
  await expect(page.locator('.notice')).toHaveText('Done')
  const before = await records(page)
  expect(before.keys).toHaveLength(3)
  const removed = data.images[0]
  await page.getByRole('button', { name: 'Reports', exact: true }).click()
  await page
    .getByRole('combobox', { name: 'Report', exact: true })
    .selectOption(removed.key + '_' + removed.phase)
  await page.getByText('Delete incident reports', { exact: true }).click()
  await page.locator('[name=by]').fill('Fixture')
  await page.locator('[name=note]').fill('Remove test report')
  await page.getByRole('button', { name: 'Delete reports', exact: true }).click()
  await expect(page.locator('.notice')).toHaveText('Done')
  const after = await records(page)
  expect(after.keys).toHaveLength(2)
  const remaining = after.keys.findIndex((key) => key !== 'current')
  expect(after.values[remaining]).toEqual(before.values[before.keys.indexOf(after.keys[remaining])])
  const { vault, data: updated } = await Vault.unlock(after, phrase)
  expect(updated.images).toEqual(data.images.slice(1))
  expect(updated.model.reports.some((report) => report.key === removed.key)).toBe(false)
  vault.close()
  // Change an opaque row's key behind the unlocked editor. The number of
  // records and the root revision still match, but the expected set does not.
  await page.evaluate(
    ({ key, row }) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('nocloop-v1')
        request.onerror = () => reject(Error('open'))
        request.onsuccess = () => {
          const db = request.result
          const tx = db.transaction('vault', 'readwrite')
          const store = tx.objectStore('vault')
          store.delete(key)
          store.add(row, crypto.randomUUID())
          tx.oncomplete = () => resolve()
          tx.onabort = () => reject(Error('edit'))
          db.close()
        }
      }),
    { key: String(after.keys[remaining]), row: after.values[remaining] },
  )
  const altered = await records(page)
  await page.getByRole('button', { name: 'Theme', exact: true }).click()
  await page.locator('[name=displayTitle]').fill('Must not commit')
  await page.getByRole('button', { name: 'Save theme' }).click()
  await expect(page.locator('.notice')).toContainText('Could not save')
  await expect(page.locator('.notice')).toHaveAttribute('role', 'alert')
  await expect(page.locator('.notice')).toHaveClass(/save-error/)
  expect(await records(page)).toEqual(altered)
  await page.reload()
  await form(page, phrase)
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.locator('[name=repeat]')).toHaveCount(0)
})
