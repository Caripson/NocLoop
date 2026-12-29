import { brand } from '../brand.ts'
import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { chromium, firefox, webkit } from 'playwright'
import { serve } from './server.ts'
import { randomUUID } from 'node:crypto'
async function main() {
  if (!process.argv.includes('--approved') || process.env.DEBUG || process.env.PWDEBUG) throw Error()
  const env = parseEnv(readFileSync('.env', 'utf8')),
    key = env.UPTIMEROBOT_READ_ONLY_KEY?.trim()
  if (!key || key === env['main-key']?.trim()) throw Error()
  const { server, origin } = await serve()
  try {
    for (const type of [chromium, webkit, firefox]) {
      if (process.argv.includes('--firefox-only') && type !== firefox) continue
      const browser = await type.launch({
        executablePath: type === firefox ? process.env.PW_FIREFOX_PATH : undefined,
      })
      try {
        const page = await browser.newPage({ serviceWorkers: 'block' })
        page.setDefaultTimeout(14000)
        let count = 0,
          quota = false,
          failed = false
        page.on('response', (res) => {
          if (res.url().startsWith('https://api.uptimerobot.com/v3/')) {
            count++
            failed ||= res.status() !== 200
          }
        })
        await page.goto(origin + brand.base + 'app/#en')
        const phrase = randomUUID()
        await page.locator('[name=phrase]').fill(phrase)
        await page.locator('[name=repeat]').fill(phrase)
        await page.getByText('Create vault', { exact: true }).click()
        await page.locator('[name=token]').fill(key)
        await page.getByRole('checkbox').check()
        await page.getByRole('button', { name: 'Connect', exact: true }).click()
        await page
          .locator('.checklist')
          .waitFor({ timeout: 11000 })
          .catch(() => {})
        const synced = (await page.locator('.checklist').count()) > 0
        quota = await page.locator('.info').evaluate((el) => /6\/8/.test(el.textContent ?? ''))
        console.log(type.name(), { readable: synced, requests: count, failed, localBudgetMatches: quota })
        if (!synced || failed || count !== 2) {
          process.exitCode = 1
          break
        }
      } finally {
        await browser.close()
      }
    }
  } finally {
    server.close()
  }
}
main().catch(() => {
  console.error('Live browser check did not complete. No details retained.')
  process.exitCode = 1
})
