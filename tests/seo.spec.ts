import { test, expect } from '@playwright/test'
import { brand } from '../brand.ts'

const root = 'http://127.0.0.1:4187' + brand.base
const paths = ['', 'guide/', 'about/', 'sv/', 'sv/guide/', 'sv/about/']
const tools = ['app/', 'demo/', 'theme/', 'translate/']

test.describe('public pages without client JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('the sitemap lists just the six canonical pages with matching reciprocal languages', async ({
    page,
    request,
  }) => {
    await page.goto(root)
    const published = (await page.locator('link[rel=canonical]').getAttribute('href'))!
    expect(published).toMatch(/^https:\/\/.+\/$/)
    const response = await request.get(root + 'sitemap.xml')
    expect(response.headers()['content-type']).toContain('xml')
    const entries = await page.evaluate(
      (source) => {
        const doc = new DOMParser().parseFromString(source, 'application/xml')
        const ns = 'http://www.sitemaps.org/schemas/sitemap/0.9'
        const html = 'http://www.w3.org/1999/xhtml'
        return Array.from(doc.getElementsByTagNameNS(ns, 'url'), (entry) => ({
          loc: entry.getElementsByTagNameNS(ns, 'loc')[0].textContent,
          links: Array.from(entry.getElementsByTagNameNS(html, 'link'), (link) =>
            ['rel', 'hreflang', 'href'].map((name) => link.getAttribute(name)),
          ),
        }))
      },
      await response.text(),
    )
    expect(entries.map((entry) => entry.loc)).toEqual(paths.map((path) => published + path))
    const robots = await (await request.get(root + 'robots.txt')).text()
    expect(robots).toContain('Sitemap: ' + published + 'sitemap.xml')
    const titles = new Set<string>()
    const descriptions = new Set<string>()
    for (const [i, path] of paths.entries()) {
      const section = path.replace(/^sv\//, '')
      const code = path.startsWith('sv/') ? 'sv' : 'en'
      await page.goto(root + path)
      const title = await page.title()
      expect(title).toContain(brand.name)
      expect(title.length).toBeLessThan(70)
      titles.add(title)
      const description = (await page.locator('meta[name=description]').getAttribute('content'))!
      descriptions.add(description)
      await expect(page.locator('h1')).toHaveCount(1)
      await expect(page.locator('h1')).toBeVisible()
      const headings = await page
        .locator('h1,h2,h3,h4,h5,h6')
        .evaluateAll((elements) => elements.map((e) => Number(e.tagName[1])))
      expect(headings[0]).toBe(1)
      expect(headings.every((level, i) => !i || level <= headings[i - 1] + 1)).toBe(true)
      await expect(page.locator('img:not([alt])')).toHaveCount(0)
      await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /^index,follow/)
      await expect(page.locator('link[rel=sitemap]')).toHaveAttribute('href', published + 'sitemap.xml')
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', published + path)
      expect(
        await page.locator('footer a[href$="sitemap.xml"]').evaluate((e) => (e as HTMLAnchorElement).href),
      ).toBe(root + 'sitemap.xml')
      const alternates = await page
        .locator('link[rel=alternate]')
        .evaluateAll((links) =>
          links.map((link) => ['rel', 'hreflang', 'href'].map((name) => link.getAttribute(name))),
        )
      expect(alternates).toEqual([
        ['alternate', 'en', published + section],
        ['alternate', 'sv', published + 'sv/' + section],
        ['alternate', 'x-default', published + section],
      ])
      expect(entries[i].links).toEqual(alternates)
      const image = published + 'screens/incident-' + code + '.webp'
      for (const [key, value] of Object.entries({ card: 'summary_large_image', title, description, image }))
        await expect(page.locator('meta[name="twitter:' + key + '"]')).toHaveAttribute('content', value)
      const raw = await page.locator('script[type="application/ld+json"]').textContent()
      const schema = JSON.parse(raw!)
      expect(schema).toMatchObject({
        '@context': 'https://schema.org',
        url: published + path,
        name: title,
        inLanguage: code,
        description,
      })
      if (!section) {
        expect(schema.mainEntity).toMatchObject({
          '@type': 'SoftwareApplication',
          name: brand.name,
          author: { name: brand.author },
          screenshot: image,
          license: 'https://github.com/' + brand.repo + '/blob/main/LICENSE',
        })
        await expect(page.locator('.pitch p').first()).toHaveText(schema.mainEntity.description)
        expect(schema.mainEntity.aggregateRating).toBeUndefined()
      } else {
        expect(schema.breadcrumb.itemListElement.map((item: { item: string }) => item.item)).toEqual([
          published + (code === 'sv' ? 'sv/' : ''),
          published + path,
        ])
        await expect(page.locator('h1')).toHaveText(schema.breadcrumb.itemListElement[1].name)
      }
    }
    expect(titles.size).toBe(6)
    expect(descriptions.size).toBe(6)
  })

  test('tools and missing URLs stay out of search, icons resolve at every depth', async ({
    page,
    request,
  }) => {
    for (const path of [...paths, ...tools, 'en/', 'en/guide/', 'en/about/']) {
      const response = await page.goto(root + path)
      expect(response?.status()).toBe(200)
      const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')
      const connections =
        path === 'app/' ? 'https://api.uptimerobot.com' : tools.includes(path) ? "'none'" : "'self'"
      expect(policy?.split('; ').find((rule) => rule.startsWith('connect-src '))).toBe(
        'connect-src ' + connections,
      )
      const icons = await page
        .locator('link[rel=icon]')
        .evaluateAll((elements) => elements.map((e) => (e as HTMLLinkElement).href))
      expect(icons).toEqual(['favicon.ico', 'favicon-96.png', 'favicon.svg'].map((name) => root + name))
      await expect(page.locator('link[rel=apple-touch-icon]')).toHaveAttribute('sizes', '180x180')
      if (tools.includes(path)) {
        await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex')
        await expect(page.locator('link[rel=canonical]')).toHaveCount(0)
      }
    }
    const ico = await request.get(root + 'favicon.ico')
    expect(ico.headers()['content-type']).toContain('icon')
    const blob = await ico.body()
    expect([...blob.subarray(0, 6)]).toEqual([0, 0, 1, 0, 5, 0])
    for (const [i, n] of [16, 32, 48, 64, 96].entries()) {
      const entry = 6 + i * 16
      const length = blob.readUInt32LE(entry + 8)
      const start = blob.readUInt32LE(entry + 12)
      expect([...blob.subarray(entry, entry + 2)]).toEqual([n, n])
      expect(start + length).toBeLessThanOrEqual(blob.length)
      expect(blob.toString('ascii', start + 1, start + 4)).toBe('PNG')
      expect(blob.readUInt32BE(start + 16)).toBe(n)
      expect(blob.readUInt32BE(start + 20)).toBe(n)
    }
    const missing = await request.get(root + 'missing/demo/unknown')
    expect(missing.status()).toBe(404)
    const body = await missing.text()
    expect(body).toContain('<meta name="robots" content="noindex"')
    expect(body).toContain('Page not found')
  })
})

test('opening tools never attempts dynamic code under the strict script policy', async ({ page }) => {
  const violations: string[] = []
  await page.exposeFunction('policyIssue', (directive: string) => {
    violations.push(directive)
  })
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (event) => {
      const report = (window as Window & { policyIssue?: (rule: string) => void }).policyIssue
      report?.(event.effectiveDirective + ' ' + event.blockedURI)
    }),
  )
  for (const path of tools) {
    await page.goto(root + path)
    await page.locator('h1').first().waitFor()
    await page.evaluate(() => document.fonts.ready)
    expect(violations, path).toEqual([])
  }
})

test('the Pages hostname explains shared storage before vault setup', async ({ page }) => {
  const site = 'https://nocloop-preview.github.io' + brand.base
  await page.route('**/*', async (route) => {
    const url = route.request().url()
    if (!url.startsWith(site)) return route.abort()
    return route.fulfill({ response: await page.request.get(root + url.slice(site.length)) })
  })
  for (const lang of ['en', 'sv']) {
    await page.goto(site + 'app/#' + lang)
    await page.reload()
    const note = page.locator('.shared-host')
    await expect(note).toBeVisible()
    await expect(note).toContainText(lang === 'en' ? 'share browser storage' : 'delar webbläsarlagring')
    await expect(note.locator('a').first()).toHaveAttribute('href', '../demo/?tour=1#' + lang)
    await expect(page.locator('input[type=password]').first()).toBeVisible()
  }
})
