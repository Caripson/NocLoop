import { chromium, firefox, webkit } from 'playwright'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from './server.ts'
import { blank, encode, fresh } from '../apps/web/vault.ts'
import { png } from '../apps/companion/images.ts'
import { replay } from '../fixtures/scenario.ts'
import { brand } from '../brand.ts'
import { readVault } from './read-fixture.ts'

const password = 'synthetic local performance test'
type Counters = { writes: number; ciphertext: number }
type BenchmarkWindow = Window & { counters: Counters }
const temporary = mkdtempSync(join(tmpdir(), 'nocloop-performance-'))
const { origin, server } = await serve()
try {
  const sample = replay(150, 'en').m
  const example = sample.reports.find((r) => r.phase === 'resolved')!
  const now = Date.now()
  const image = encode(png(example))
  for (const count of [0, 64]) {
    const fixture = blank('en')
    fixture.model.config = sample.config
    for (let i = 0; i < count; i++) {
      const key = 'sample-' + i
      fixture.model.reports.push({ ...example, key, created: now })
      fixture.images.push({ key, phase: example.phase, at: now, png: image })
    }
    const { e } = await fresh(password, fixture)
    const file = join(temporary, 'test.vault')
    writeFileSync(file, JSON.stringify(e), { mode: 0o600 })
    for (const engine of [chromium, firefox, webkit]) {
      const browser = await engine.launch({
        executablePath: engine === firefox ? process.env.PW_FIREFOX_PATH : undefined,
      })
      try {
        const page = await browser.newPage({ serviceWorkers: 'block' })
        await page.addInitScript(() => {
          // Logical payload only. Browser caching and physical writes vary by platform.
          const counters = { writes: 0, ciphertext: 0 }
          ;(window as unknown as BenchmarkWindow).counters = counters
          for (const method of ['put', 'add'] as const) {
            const native = IDBObjectStore.prototype[method]
            IDBObjectStore.prototype[method] = function (value, key) {
              if (this.name === 'vault') {
                counters.writes++
                counters.ciphertext += value.ciphertext.length
              }
              return native.call(this, value, key)
            }
          }
        })
        let unexpected = 0
        await page.route('**/*', (r) => {
          const req = r.request()
          if (req.url().startsWith(origin + '/') && req.method() === 'GET' && !new URL(req.url()).search)
            return r.continue()
          unexpected++
          return r.abort()
        })
        await page.goto(origin + brand.base + 'app/#en')
        await page.getByRole('button', { name: 'Restore backup' }).click()
        await page.locator('[name=file]').setInputFiles(file)
        await page.fill('input[name=phrase]', password)
        await page.fill('input[name=repeat]', password)
        await page.locator('.login form button').click()
        await page.locator('.operator').waitFor()
        const unlock: number[] = [],
          save: number[] = [],
          written: Counters[] = []
        async function time(button: string, ready: string) {
          return page.evaluate(
            ([button, ready]) =>
              new Promise<number>((resolve, reject) => {
                const start = performance.now()
                const fail = setTimeout(() => {
                  observer.disconnect()
                  reject(Error('UI action timeout'))
                }, 30000)
                const observer = new MutationObserver(() => {
                  if (!document.querySelector(ready)) return
                  clearTimeout(fail)
                  observer.disconnect()
                  resolve(Math.round(performance.now() - start))
                })
                observer.observe(document, { subtree: true, childList: true, attributes: true })
                document.querySelector<HTMLButtonElement>(button)!.click()
              }),
            [button, ready],
          )
        }
        for (let n = 0; n < 6; n++) {
          await page.reload()
          await page.fill('input[name=phrase]', password)
          unlock.push(await time('.login form button', '.operator'))
          await page.getByRole('button', { name: 'Theme', exact: true }).click()
          await page.fill('[name=displayTitle]', 'Synthetic ' + n)
          save.push(await time('.theme-actions button.primary', '.operator .notice'))
          if ((await page.locator('.operator .notice').textContent()) !== 'Done') throw Error('Edit failed')
          written.push(await page.evaluate(() => (window as unknown as BenchmarkWindow).counters))
        }
        const { vaultBytes } = await readVault(page, password)
        await page.getByRole('button', { name: 'Vault', exact: true }).click()
        const meter = await page.locator('#vault-size').evaluate((element: HTMLMeterElement) => element.value)
        if (meter !== vaultBytes) throw Error('Vault meter does not match stored data')
        const estimatedOriginBytes = await page.evaluate(
          async () => (await navigator.storage?.estimate?.().catch(() => undefined))?.usage ?? null,
        )
        if (unexpected) throw Error('Unexpected request')
        const median = (values: number[]) => values.slice(1).sort((a, b) => a - b)[2]
        console.log(
          JSON.stringify({
            name: engine.name(),
            version: browser.version(),
            nativeBase64: await page.evaluate(
              () => 'toBase64' in Uint8Array.prototype && 'fromBase64' in Uint8Array,
            ),
            images: count,
            bytes: e.ciphertext.length,
            vaultBytes,
            estimatedOriginBytes,
            unlockMs: unlock,
            saveMs: save,
            medianUnlock: median(unlock),
            medianSave: median(save),
            firstWrite: written[0],
            medianWrittenBytes: median(written.map((v) => v.ciphertext)),
            medianWrittenRecords: median(written.map((v) => v.writes)),
            unexpected,
          }),
        )
      } finally {
        await browser.close()
      }
    }
  }
} finally {
  server.closeAllConnections()
  server.close()
  rmSync(temporary, { recursive: true, force: true })
}
