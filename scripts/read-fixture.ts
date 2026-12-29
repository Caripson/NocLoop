import type { Page } from 'playwright'
import { Vault, type Records } from '../apps/web/vault.ts'

export async function readVault(page: Page, phrase: string) {
  const raw = await page.evaluate(
    () =>
      new Promise<Records>((resolve, reject) => {
        const request = indexedDB.open('nocloop-v1')
        request.onerror = () => reject(Error('Vault not available'))
        request.onsuccess = () => {
          const db = request.result
          const tx = db.transaction('vault')
          const store = tx.objectStore('vault')
          const keys = store.getAllKeys(undefined, 66)
          const rows = store.getAll(undefined, 66)
          tx.oncomplete = () => resolve({ keys: keys.result, values: rows.result })
          tx.onabort = () => reject(Error('Vault read failed'))
          db.close()
        }
      }),
  )
  const { vault, data } = await Vault.unlock(raw, phrase)
  const vaultBytes = vault.size
  vault.close()
  return { data, vaultBytes }
}
