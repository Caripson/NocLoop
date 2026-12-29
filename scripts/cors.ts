import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { chromium, firefox, webkit } from 'playwright'
import { serve } from './server.ts'
import { brand } from '../brand.ts'
import { credential } from '../packages/core/provider.ts'

// A separate opt-in diagnostic. Browser JS sees only CORS-exposed response headers.
// One engine per invocation. Never log response bodies, monitor IDs or request URLs.
async function measure() {
  const type = [chromium, firefox, webkit].find((t) => process.argv.includes('--engine=' + t.name()))
  if (!type || !process.argv.includes('--approved') || process.env.DEBUG || process.env.PWDEBUG) throw Error()
  const env = parseEnv(readFileSync('.env', 'utf8'))
  const token = credential.parse(env.UPTIMEROBOT_READ_ONLY_KEY)
  if (token === env['main-key']?.trim()) throw Error()
  const browser = await type.launch({
    executablePath: type === firefox ? process.env.PW_FIREFOX_PATH : undefined,
  })
  const { server, origin } = await serve()
  try {
    const page = await browser.newPage({ serviceWorkers: 'block' })
    let options = 0
    if (type === chromium) {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Network.enable')
      cdp.on('Network.requestWillBeSent', (evt) => {
        if (evt.request.method === 'OPTIONS' && evt.request.url.startsWith('https://api.uptimerobot.com/v3/'))
          options++
      })
    }
    await page.goto(origin + brand.base + 'app/#en')
    const measurements = await page.evaluate(async (token) => {
      const root = 'https://api.uptimerobot.com/v3/'
      const results: { route: string; status: number; readable: boolean; ms: number; exposed: string[] }[] =
        []
      let available = 7
      async function read(route: string, relative: string) {
        if (available <= 0) return null
        available--
        const start = performance.now()
        try {
          const r = await fetch(root + relative, {
            headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
            method: 'GET',
            mode: 'cors',
            credentials: 'omit',
            cache: 'no-store',
            redirect: 'error',
            referrerPolicy: 'no-referrer',
            signal: AbortSignal.timeout(8000),
          })
          const visible = [
            'x-ratelimit-limit',
            'x-ratelimit-remaining',
            'x-ratelimit-reset',
            'retry-after',
          ].filter((k) => r.headers.has(k))
          if (r.headers.has('x-ratelimit-remaining'))
            available = Math.min(available, Number(r.headers.get('x-ratelimit-remaining')) - 1)
          const row = {
            route,
            status: r.status,
            readable: false,
            ms: Math.round(performance.now() - start),
            exposed: visible,
          }
          results.push(row)
          if (!r.ok || Number(r.headers.get('content-length')) > 4 * 1024 * 1024) {
            available = 0
            return null
          }
          const value = await r.json()
          row.readable = !!value && typeof value === 'object'
          return value
        } catch {
          available = 0
          results.push({
            route,
            status: 0,
            readable: false,
            ms: Math.round(performance.now() - start),
            exposed: [],
          })
          return null
        }
      }
      const m = await read('monitors', 'monitors?limit=1')
      if (m?.nextLink) {
        const link = new URL(m.nextLink, root)
        const cursor = link.searchParams.get('cursor')
        if (
          link.origin === 'https://api.uptimerobot.com' &&
          /^\/v3\/monitors\/?$/.test(link.pathname) &&
          cursor &&
          /^\d{1,32}$/.test(cursor)
        )
          await read('page', 'monitors?limit=1&cursor=' + cursor)
      }
      await read('open', 'incidents?limit=100&status=open')
      const now = Date.now(),
        iso = (n: number) => encodeURIComponent(new Date(n).toISOString())
      const history = await read('history', 'incidents?limit=100&started_after=' + iso(now - 85 * 86400000))
      const id = history?.data?.[0]?.id
      if (typeof id === 'string' && /^[a-zA-Z0-9_-]{1,96}$/.test(id)) await read('detail', 'incidents/' + id)
      const monitor = m?.data?.[0]?.id
      if (Number.isSafeInteger(monitor) && monitor > 0) {
        const args = '?from=' + iso(now - 86400000) + '&to=' + iso(now)
        await read('uptime', 'monitors/' + monitor + '/stats/uptime' + args)
        await read(
          'response-time',
          'monitors/' + monitor + '/stats/response-time' + args + '&includeTimeSeries=true',
        )
      }
      return results
    }, token)
    console.log(type.name(), JSON.stringify({ options: type === chromium ? options : null, measurements }))
    if (measurements.length !== 7 || measurements.some((x) => !x.readable)) process.exitCode = 1
  } finally {
    server.close()
    await browser.close()
  }
}
measure().catch(() => {
  console.error('No result. Check approval, engine selection and read-only credential.')
  process.exitCode = 1
})
