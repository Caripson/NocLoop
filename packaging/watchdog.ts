import { chromium, type Browser, type Page } from 'playwright'
import { setTimeout as delay } from 'node:timers/promises'
import { isAbsolute } from 'node:path'

export class Watch {
  private lastTick = ''
  private changedAt = 0
  private failures: number[] = []
  inspect(tick: string, visible: boolean, now: number) {
    if (!visible) {
      this.changedAt = now
      return 'ok'
    }
    if (tick && tick !== this.lastTick) {
      this.lastTick = tick
      this.changedAt = now
      return 'ok'
    }
    if (!this.changedAt) this.changedAt = now
    return now - this.changedAt >= 15000 ? 'stalled' : 'ok'
  }
  retry(now: number) {
    this.failures = this.failures.filter((t) => now - t < 120000)
    if (this.failures.length >= 3) return false
    this.failures.push(now)
    this.lastTick = ''
    this.changedAt = 0
    return true
  }
}
async function inspect(page: Page) {
  return page.evaluate(() => ({
    visible: document.visibilityState === 'visible',
    tick: document.querySelector('.wall-clock time')?.textContent ?? '',
    pairing: !!document.querySelector('.gate'),
  }))
}
export async function kiosk(port: number, executablePath: string | undefined) {
  if (
    !Number.isInteger(port) ||
    port < 1024 ||
    port > 65535 ||
    (executablePath && !isAbsolute(executablePath))
  )
    throw Error()
  const url = 'http://127.0.0.1:' + port + '/'
  const watch = new Watch()
  let stopping = false,
    browser: Browser | undefined
  const stop = () => {
    stopping = true
    void browser?.close()
  }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  try {
    while (!stopping) {
      let page: Page | undefined,
        crashed = false
      try {
        browser = await chromium.launch({
          executablePath,
          headless: false,
          chromiumSandbox: true,
          args: ['--kiosk', '--no-first-run'],
        })
        page = await browser.newPage({ viewport: null, serviceWorkers: 'block', acceptDownloads: false })
        page.on('crash', () => {
          crashed = true
        })
        // The supervisor can only show this origin and cannot sign in.
        await page.route('**/*', (r) => {
          const request = r.request()
          if (
            request.method() === 'GET' &&
            request.url().startsWith(url) &&
            !request.url().startsWith(url + 'api/v1/operator')
          )
            return r.continue()
          return r.abort()
        })
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 8000 })
        while (!stopping && !page.isClosed() && !crashed) {
          const cancel = new AbortController()
          const state = await Promise.race([
            inspect(page),
            delay(5500, null, { signal: cancel.signal }),
          ]).finally(() => cancel.abort())
          if (
            !state ||
            state.pairing ||
            watch.inspect(state.tick, state.visible, performance.now()) === 'stalled'
          )
            break
          await delay(4000)
        }
        if (page.isClosed() && !crashed) return
      } catch {
        if (stopping || (page?.isClosed() && !crashed)) return
      } finally {
        await browser?.close().catch(() => {})
      }
      if (!watch.retry(performance.now())) throw Error('Retry limit')
      console.warn('Skärmen svarar inte. Nytt försök om 10 s. · Display unavailable. Retrying in 10 s.')
      await delay(10000)
    }
  } finally {
    process.removeListener('SIGINT', stop)
    process.removeListener('SIGTERM', stop)
  }
}
if (import.meta.main)
  kiosk(Number(process.env.NOCLOOP_PORT ?? 4178), process.env.NOCLOOP_CHROMIUM).catch(() => {
    console.error('Kontrollera tjänsten, skärmen och Chromium. · Check service, display and Chromium.')
    process.exitCode = 1
  })
