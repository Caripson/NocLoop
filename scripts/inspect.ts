import { chromium } from 'playwright'
import { serve } from './server.ts'
import { mkdirSync } from 'node:fs'
const { server, origin } = await serve()
const browser = await chromium.launch()
try {
  mkdirSync('artifacts', { recursive: true })
  for (const size of [1366, 390]) {
    const page = await browser.newPage({
      viewport: { width: size, height: size === 390 ? 844 : 840 },
      deviceScaleFactor: size === 390 ? 1 : 0.8,
    })
    page.on('pageerror', (err) => console.error(err.message))
    for (const route of process.argv.slice(2)) {
      await page.goto(origin + '/' + route)
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: 'artifacts/view-' + size + '-' + route.replaceAll('/', '') + '.png' })
    }
  }
} finally {
  await browser.close()
  server.close()
}
