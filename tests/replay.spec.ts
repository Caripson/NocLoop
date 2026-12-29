import { expect, test } from '@playwright/test'
import { brand } from '../brand.ts'
import { blank, fresh, portable } from '../apps/web/vault.ts'
import { configuredModel, pollingTime, sample } from '../fixtures/v3.ts'
test('browser replays the same two customers, takes over, locks, reconciles and resumes', async ({
  page,
  context,
}) => {
  const origin = 'http://127.0.0.1:4187',
    phrase = 'synthetic-rehearsal-backup',
    key = 'synthetic-fixture-key'
  const data = blank('en')
  data.model = configuredModel()
  const backup = await fresh(phrase, portable(data))
  const violations: string[] = []
  let step = 0
  await context.route('**/*', async (r) => {
    const request = r.request(),
      headers = await request.allHeaders(),
      url = new URL(request.url())
    if (url.origin === origin && !url.search && request.method() === 'GET' && !headers.authorization)
      return r.continue()
    if (
      url.origin !== 'https://api.uptimerobot.com' ||
      request.method() !== 'GET' ||
      headers.authorization !== 'Bearer ' + key
    ) {
      violations.push('outside allowlist')
      return r.abort()
    }
    return r.fulfill(sample(step, request.url()))
  })
  async function at(second: number) {
    step = second
    await page.clock.setFixedTime(new Date(pollingTime(second)))
  }
  await at(0)
  await page.goto(origin + brand.base + 'app/#en')
  await page.getByRole('button', { name: 'Restore backup' }).click()
  await page.locator('[name=file]').setInputFiles({
    name: 'rehearsal.vault',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup.e)),
  })
  await page.locator('[name=phrase]').fill(phrase)
  await page.locator('[name=repeat]').fill(phrase)
  await page.locator('.login form button').click()
  await page.locator('[name=token]').fill(key)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
  await page.getByRole('button', { name: 'Select all', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Wallboard', exact: true }).click()
  const wall = page.locator('.wall')
  await expect(wall).toContainText('50 services')
  await expect(wall).toContainText('Connected')
  await at(12)
  await expect(wall.locator('.caution')).toContainText('Suspected outage')
  await expect(wall).toHaveAttribute('data-mode', 'patrol')
  await at(18)
  await expect(wall).toHaveAttribute('data-mode', 'incident')
  await expect(wall.locator('h1')).toHaveText('Payment gateway')
  await at(25)
  await expect(wall).toContainText('Suspected dependency')
  await at(35)
  await expect(wall.locator('h1')).toHaveText('Customer portal')
  await expect(wall).toContainText('Platform team')
  await page.getByRole('button', { name: 'Lock', exact: true }).click()
  await expect(wall).toHaveCount(0)
  await at(65)
  await page.locator('[name=phrase]').fill(phrase)
  await page.getByRole('button', { name: 'Unlock', exact: true }).click()
  await expect(wall.locator('.caution')).toContainText('API rate limited')
  await expect(wall.locator('h1')).toHaveText('Customer portal')
  await at(130)
  await expect(wall.locator('h1')).toHaveText('Card terminal')
  await at(150)
  await expect(wall).toHaveAttribute('data-mode', 'recovery')
  await expect(wall).toContainText('Report created')
  await at(154)
  await expect(wall).toHaveAttribute('data-mode', 'patrol')
  await expect(wall).toContainText('Reported up')
  await expect(wall).toContainText('UptimeRobot did not provide a last successful check time.')
  await expect(wall).not.toContainText('CANARY')
  expect(violations).toEqual([])
})
