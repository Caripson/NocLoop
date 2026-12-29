import { expect, type Page } from '@playwright/test'
export async function uploadLogo(page: Page, selector = '.theme-preview img') {
  const raw = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1200
    canvas.height = 320
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#09496a'
    ctx.fillRect(0, 0, 1200, 320)
    ctx.fillStyle = '#edf8ff'
    ctx.font = 'bold 188px sans-serif'
    ctx.fillText('FJORD', 190, 230)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await page
    .locator('#profile-logo')
    .setInputFiles({ name: 'PRIVATE-file.png', mimeType: 'image/png', buffer: Buffer.from(raw, 'base64') })
  const image = page.locator(selector)
  await expect(image).toBeVisible()
  await image.evaluate(async (node: HTMLImageElement) => node.decode())
  expect(await image.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([
    480, 128,
  ])
  const mask = await image.getAttribute('src')
  expect(mask).toMatch(/^data:image\/png;base64,/)
  expect(mask!.length).toBeLessThan(32791)
  return mask
}
