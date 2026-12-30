import { uploadLogo } from '../tests/theme.fixture.ts'
import { languageName, tx } from '../packages/contracts/language.ts'
import { brand } from '../brand.ts'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'
import { serve } from './server.ts'
import { renderEvidence } from '../apps/companion/images.ts'
import { replay } from '../fixtures/scenario.ts'
const { server, origin } = await serve()
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  await page.emulateMedia({ reducedMotion: 'reduce' })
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
  // Verify the visible copy too. A translated picker alone cannot establish
  // the language of a wallboard, a hero preview or a contribution draft.
  async function checkCopy(target: string, language: 'en' | 'sv', source = page) {
    const t = tx(language)
    const en = language === 'en'
    const hero: [string, string][] = [
      ['.pitch h1', en ? 'Spot outages.' : 'Se avbrottet.'],
      ['.specimen', t('wall.nextAction')],
    ]
    const views: Record<string, [string, string][]> = {
      home: hero,
      language: [...hero, ['.language-contribute', en ? 'Help translate' : 'Hjälp till att översätta']],
      login: [
        ['.gate-intro h1', t('vault.yourWallboardInThisBrowser')],
        ['.gate-intro div:first-of-type p', t('vault.yourKeyReadingsAndIncidentsAreEncrypted')],
      ],
      offline: [
        ['.kit-tools', en ? 'Run the demo' : 'Starta demon'],
        ['.specimen', t('wall.nextAction')],
      ],
      patrol: [
        ['.wall [role=status]', t('wall.patrol')],
        ['.wall .source', t('wall.simulation')],
      ],
      tour: [
        ['.wall h1', t('wall.overview')],
        ['.wall .metric.heading', t('wall.upFor')],
        ['.wall .next-item', t('sample.webShop')],
      ],
      chart: [
        ['.wall h1', t('sample.webShop')],
        ['.wall .detail-stats', t('wall.latestSample')],
        ['.wall .plot-heading', t('wall.responseTime')],
      ],
      incident: [
        ['.wall [role=status]', t('wall.confirmedOutage')],
        ['.wall', t('wall.nextAction')],
      ],
      recovery: [
        ['.wall [role=status]', t('wall.recovered')],
        ['.wall', t('wall.reviewTheIncident')],
      ],
      theme: [
        ['.theme-heading', t('theme.displayTheme')],
        ['.theme-editor', t('theme.saveTheme')],
      ],
      mcp: [
        ['.mcp-panel h2', t('mcp.title')],
        ['.mcp-panel details', t('sample.webShop')],
        ['.mcp-panel .primary', t('mcp.open')],
      ],
      designer: [
        ['.studio-title h1', t('theme.buildTitle')],
        ['.studio-stage', t('wall.nextAction')],
      ],
      translate: [
        ['h1', (en ? 'Translate ' : 'Översätt ') + brand.name],
        ['#draft', en ? 'Your draft' : 'Ditt utkast'],
      ],
      review: [
        ['#review-title', en ? 'My suggestions' : 'Mina förslag'],
        ['dialog .wall [role=status]', en ? 'Service outage confirmed' : 'Avbrott bekräftat'],
      ],
    }
    const checks = views[target.split('/').at(-1)!.split('-')[0]]
    if (!checks) throw Error('Missing language checks for ' + target)
    if (target.includes('translate-') || target.includes('review-')) {
      const sources = source.locator('.phrase p[lang]')
      if (
        (await sources.count()) !== 6 ||
        (await source.locator('.phrase p[lang="' + language + '"]').count()) !== 6 ||
        (await source.locator('select[name=target]').inputValue()) !== language ||
        (await source.locator('.rowLabel bdi').first().textContent()) !== languageName(language)
      )
        throw Error('Wrong source or draft language for ' + target)
      const sample = await sources.locator('bdi').allTextContents()
      for (const [i, key] of (['wall.patrol', 'wall.confirmedOutage', 'wall.recovered'] as const).entries())
        if (sample[i] !== t(key)) throw Error('Unexpected original text in ' + key + ' for ' + target)
    }
    const normalise = (s: string) => s.replace(/\s+/gu, ' ').toLowerCase()
    for (const [selector, expected] of checks) {
      const label = source.locator(selector)
      await label.waitFor({ state: 'visible', timeout: 5000 })
      if (!normalise(await label.innerText()).includes(normalise(expected))) {
        throw Error('Unexpected text in ' + selector + ' for ' + target + '. Expected ' + expected)
      }
    }
  }
  async function save(target: string, fullPage = false, source = page) {
    const language = /-sv[.-]/.test(target) ? 'sv' : 'en'
    await source.locator('html[lang="' + language + '"]').waitFor({ timeout: 5000 })
    const face = source.locator('.language-face')
    if (await face.count()) {
      const current = await face.locator('.language-name').innerText()
      if (current !== languageName(language)) throw Error('Wrong language indicator for ' + target)
    }
    await source.evaluate(() => document.fonts.ready)
    await source.mouse.move(3, 3)
    await checkCopy(target, language, source)
    const png = await source.screenshot({ fullPage })
    await saveWebP(target, png)
  }
  async function pair(view: string, lang: 'en' | 'sv', fullPage = false, source = page) {
    for (const colorScheme of ['light', 'dark'] as const) {
      await source.emulateMedia({ reducedMotion: 'reduce', colorScheme })
      await source.evaluate(
        () =>
          new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      )
      await save(
        'docs/screens/' + view + '-' + lang + (colorScheme === 'dark' ? '-dark' : '') + '.webp',
        fullPage,
        source,
      )
    }
  }
  async function saveWebP(target: string, png: Buffer) {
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
    writeFileSync(target, Buffer.from(webp, 'base64'))
  }
  mkdirSync('screens', { recursive: true })
  for (const l of ['en', 'sv'])
    for (const [mode, frame] of [
      ['patrol', 5],
      ['incident', 25],
      ['recovery', 155],
    ]) {
      await page.goto(origin + '/demo/?frame=' + frame + '#' + l)
      await page.locator('[data-mode="' + mode + '"]').waitFor({ timeout: 5000 })
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ reducedMotion: 'reduce', colorScheme })
        await save('screens/' + mode + '-' + l + (colorScheme === 'light' ? '-light' : '') + '.webp')
      }
      console.log(l, mode, await page.locator('.wall').evaluate((el) => [el.scrollHeight, el.clientHeight]))
    }

  mkdirSync('docs/brand', { recursive: true })
  const mark = readFileSync('mark.svg', 'utf8')
  writeFileSync(
    'docs/brand/NocLoop.svg',
    mark.replace('aria-hidden="true"', 'role="img" aria-label="NocLoop"') + '\n',
  )
  writeFileSync('docs/brand/NocLoop-touch.png', readFileSync('touch.png'))
  writeFileSync(
    'docs/brand/NocLoop.png',
    new Resvg(mark, { fitTo: { mode: 'width', value: 1200 } }).render().asPng(),
  )
  mkdirSync('docs/screens', { recursive: true })
  for (const language of ['en', 'sv'] as const) {
    for (const [view, frame] of [
      ['tour', 0],
      ['chart', 8],
    ] as const) {
      await page.goto(origin + '/demo/?tour=1&frame=' + frame + '#' + language)
      const wall = page.locator('.wall')
      await wall
        .locator(frame ? '.data-line' : '.latency-mini')
        .first()
        .waitFor()
      if (
        await wall.evaluate(
          (el) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1,
        )
      )
        throw Error('Clipped patrol')
      await pair(view, language)
    }
  }
  await page.setViewportSize({ width: 1440, height: 910 })
  for (const colorScheme of ['dark', 'light'] as const) {
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme })
    for (const [view, route] of [
      ['home', '/'],
      ['login', '/app/'],
      ['home-sv', '/sv/'],
      ['login-sv', '/app/#sv'],
    ]) {
      await page.goto(origin + route)
      await page.locator('.look-trigger').waitFor()
      await save('docs/screens/' + view + '-' + colorScheme + '.webp')
      if (view.startsWith('home')) {
        await page.locator('.language-picker summary').click()
        await page.locator('.language-contribute a').waitFor()
        await save(
          'docs/screens/language-' +
            (view === 'home' ? 'en' : 'sv') +
            (colorScheme === 'dark' ? '-dark' : '') +
            '.webp',
        )
      }
    }
    const kit = await browser.newPage({
      viewport: { width: 1440, height: 910 },
      offline: true,
      colorScheme,
      reducedMotion: 'reduce',
    })
    try {
      for (const lang of ['en', 'sv']) {
        await kit.goto(pathToFileURL('artifacts/Start.html').href + (lang === 'sv' ? '#sv' : ''))
        await kit.locator('.kit-tools').waitFor()
        await save('docs/screens/offline-' + lang + '-' + colorScheme + '.webp', false, kit)
      }
    } finally {
      await kit.close()
    }
  }
  await page.setViewportSize({ width: 1420, height: 1010 })
  for (const l of ['en', 'sv'] as const) {
    const t = tx(l)
    const report = replay(150, l).m.reports.find((v) => v.key === 'p1' && v.phase === 'resolved')!
    for (const audience of ['operator', 'customer'] as const)
      await saveWebP(
        'docs/screens/report-' + audience + '-' + l + '.webp',
        renderEvidence(report, audience, l),
      )
    await page.goto(origin + '/translate/#' + l)
    // Show an editorial correction in the same language as the interface.
    await page.locator('select[name=target]').selectOption(l)
    await page.fill('[name="wall.patrol"]', l === 'sv' ? 'Rond' : 'Service patrol')
    await page.fill(
      '[name="wall.confirmedOutage"]',
      l === 'sv' ? 'Avbrott bekräftat' : 'Service outage confirmed',
    )
    await page.fill('[name="wall.recovered"]', l === 'sv' ? 'I drift igen' : 'Service restored')
    await page.locator('h1').click()
    await pair('translate', l)
    await page
      .getByRole('button', { name: l === 'sv' ? 'Granska mina förslag' : 'Review my suggestions' })
      .click()
    await page.locator('.review-scenes button').nth(2).click()
    await page.locator('dialog .wall.incident').waitFor()
    await page.mouse.move(8, 8)
    await pair('review', l)
    await page.goto(origin + '/theme/#' + l)
    await page.getByRole('button', { name: t('theme.ocean'), exact: true }).click()
    await page.fill('[name=displayTitle]', l === 'sv' ? 'Fjord Drift' : 'Fjord Operations')
    await uploadLogo(page, '.studio-stage img')
    await page.locator('.canvas .scenes button').nth(1).click()
    await page.locator('.studio-title h1').click()
    await pair('designer', l, true)
    // Use a clean, synthetic vault per locale. Never open a persistent profile.
    const demo = await browser.newPage({ viewport: { width: 1420, height: 1030 } })
    try {
      await demo.emulateMedia({ reducedMotion: 'reduce' })
      await demo.route('**/*', (r) =>
        r
          .request()
          .url()
          .startsWith(origin + '/')
          ? r.continue()
          : r.abort(),
      )
      await demo.goto(origin + '/app/#' + l)
      await demo.fill('[name=phrase]', 'fictional preview password')
      await demo.fill('[name=repeat]', 'fictional preview password')
      await demo.locator('.login form button').click()
      await demo.getByRole('button', { name: t('operator.theme'), exact: true }).click()
      await demo.getByRole('button', { name: t('theme.ocean'), exact: true }).click()
      await demo.fill('[name=displayTitle]', l === 'sv' ? 'Fjord Drift' : 'Fjord Operations')
      await uploadLogo(demo)
      await demo.locator('.theme-preview').click()
      await pair('theme', l, true, demo)
      const choose = (name: string) => demo.getByRole('button', { name, exact: true }).click()
      // Only synthetic responses can enter a screenshot profile. The
      // catch-all above rejects any other off-site URL.
      await demo.route('https://api.uptimerobot.com/**', (r) => {
        const path = new URL(r.request().url()).pathname
        if (path.includes('/stats/')) return r.fulfill({ status: 403 })
        const data =
          path === '/v3/monitors'
            ? [t('sample.webShop'), t('sample.bookings'), t('sample.apiGateway'), t('sample.signIn')].map(
                (friendlyName, i) => ({ id: i + 1, friendlyName, interval: 300, status: 'UP' }),
              )
            : []
        return r.fulfill({ json: { data, nextLink: null } })
      })
      await choose(t('operator.source'))
      await demo.locator('[name=token]').fill('fictional-preview-credential')
      await demo.getByRole('checkbox').check()
      await choose(t('source.connect'))
      await choose(t('source.selectAll'))
      await choose(t('source.startWallboard'))
      await choose(t('vault.settings'))
      await demo.fill('[name=phrase]', 'fictional preview password')
      await choose(t('vault.unlock'))
      await choose(t('mcp.tab'))
      await demo.locator('.mcp-panel summary').click()
      await demo.locator('.mcp-panel h2').click()
      await pair('mcp', l, true, demo)
    } finally {
      await demo.close()
    }
  }
} finally {
  await browser.close()
  server.close()
}
