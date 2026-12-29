import { chromium } from 'playwright'
import { writeFileSync, mkdirSync } from 'node:fs'
import { serve } from './server.ts'
const { server, origin } = await serve()
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', (err) => console.error(err.message))
  await page.route('**/*', (r) =>
    r
      .request()
      .url()
      .startsWith(origin + '/')
      ? r.continue()
      : r.abort(),
  )
  const canvas = await browser.newPage()
  mkdirSync('screens', { recursive: true })
  for (const l of ['sv', 'en'])
    for (const [mode, frame] of [
      ['patrol', 5],
      ['incident', 25],
      ['recovery', 155],
    ]) {
      await page.goto(origin + '/demo/?frame=' + frame + '#' + l)
      await page.locator('[data-mode="' + mode + '"]').waitFor({ timeout: 5000 })
      await page.evaluate(() => document.fonts.ready)
      const png = await page.screenshot()
      const webp = await canvas.evaluate(
        async (url) => {
          const im = new Image()
          im.src = url
          await im.decode()
          const c = document.createElement('canvas')
          c.width = im.width
          c.height = im.height
          c.getContext('2d')!.drawImage(im, 0, 0)
          return c.toDataURL('image/webp', 0.94).split(',')[1]
        },
        'data:image/png;base64,' + png.toString('base64'),
      )
      writeFileSync('screens/' + mode + '-' + l + '.webp', Buffer.from(webp, 'base64'))
      console.log(l, mode, await page.locator('.wall').evaluate((el) => [el.scrollHeight, el.clientHeight]))
    }
} finally {
  await browser.close()
  server.close()
}
