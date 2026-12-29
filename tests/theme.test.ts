import test from 'node:test'
import assert from 'node:assert/strict'
import { replay } from '../fixtures/scenario.ts'
import { screen } from '../apps/companion/screens.ts'
import { project } from '../packages/views/evidence.ts'
import { themeSchema, modelSchema } from '../packages/contracts/model.ts'
import { standardTheme, themeStyle, contrast } from '../packages/views/theme.ts'
import { checkLogoSize, exportTheme, importTheme } from '../apps/web/logo.ts'
import { defaults, reduce } from '../packages/core/engine.ts'

test('a theme edit affects only its named profile and audit entry, even mid-incident', () => {
  const { m, now } = replay(35)
  const selected = m.config.profiles.find((item) => item.id === 'B')!
  const change = {
    type: 'theme' as const,
    target: 'B',
    by: 'Fixture',
    note: 'Appearance',
    theme: { ...standardTheme, title: 'Branch B' },
  }
  const { next, decisions } = reduce(m, change, defaults, now)
  assert.deepEqual(decisions, [])
  assert.equal(next.config.profiles.find((item) => item.id === 'B')?.theme?.title, 'Branch B')
  assert.equal(selected.theme, undefined)
  assert.equal(next.config.active, m.config.active)
  assert.equal(next.config.services, m.config.services)
  assert.equal(next.incidents, m.incidents)
  assert.equal(next.reports, m.reports)
  assert.equal(next.last, m.last)
  assert.equal(next.error, m.error)
  assert.equal(next.audit.at(-1)?.target, 'B')
  assert.throws(() => reduce(m, { ...change, target: 'missing' }, defaults, now))
  const reset = reduce(next, { ...change, theme: null }, defaults, now)
  assert.deepEqual(reset.next.config, m.config)
})

test('declared raster dimensions are bounded before any browser decoder runs', () => {
  for (const width of [4000, 4001]) {
    const height = 4000
    // Header fixtures only. No high-resolution bitmap is created.
    const headers: [string, ArrayBuffer][] = []
    const png = new ArrayBuffer(33)
    const p = Buffer.from(png)
    p.write('\x89PNG\r\n\x1a\n', 0, 'latin1')
    p.writeUInt32BE(13, 8)
    p.write('IHDR', 12)
    p.writeUInt32BE(width, 16)
    p.writeUInt32BE(height, 20)
    headers.push(['image/png', png])
    for (const marker of [0xc0, 0xc2]) {
      const jpeg = new ArrayBuffer(32)
      const j = Buffer.from(jpeg)
      j.set([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, marker, 0, 11, 8])
      j.writeUInt16BE(height, 13)
      j.writeUInt16BE(width, 15)
      headers.push(['image/jpeg', jpeg])
    }
    for (const chunk of ['VP8X', 'VP8L', 'VP8 ']) {
      const webp = new ArrayBuffer(30)
      const v = Buffer.from(webp)
      v.write('RIFF')
      v.writeUInt32LE(22, 4)
      v.write('WEBP' + chunk, 8)
      v.writeUInt32LE(10, 16)
      if (chunk === 'VP8X') {
        v.writeUIntLE(width - 1, 24, 3)
        v.writeUIntLE(height - 1, 27, 3)
      } else if (chunk === 'VP8L') {
        v.writeUInt8(0x2f, 20)
        v.writeUInt32LE(((height - 1) << 14) | (width - 1), 21)
      } else {
        v.set([0x9d, 1, 0x2a], 23)
        v.writeUInt16LE(width, 26)
        v.writeUInt16LE(height, 28)
      }
      headers.push(['image/webp', webp])
    }
    for (const [type, raw] of headers) {
      if (width === 4000) assert.doesNotThrow(() => checkLogoSize(type, raw))
      else assert.throws(() => checkLogoSize(type, raw))
      assert.throws(() => checkLogoSize(type, raw.slice(0, 12)))
      assert.throws(() => checkLogoSize('image/svg+xml', raw))
    }
  }
})

test('theme transfers allow only bounded display settings', async () => {
  const values = { ...standardTheme, title: 'Public label' }
  const roundtrip = await exportTheme(values).text()
  const input = (raw: string) => new File([raw], 'test.json', { type: 'application/json' })
  assert.deepEqual(await importTheme(input(roundtrip)), values)
  assert.throws(() => exportTheme({ ...values, services: [] } as typeof values))
  for (const raw of [
    roundtrip.replace('"version": 1', '"version": 2,"version": 1'),
    '{',
    ' '.repeat(40000),
    roundtrip.replace('Public label', 'user@example.invalid'),
  ])
    await assert.rejects(importTheme(input(raw)))
})

test('theming belongs to one profile and cannot enter reports or a different screen', () => {
  const { m } = replay(35)
  const theme = { ...standardTheme, title: 'One profile only', accent: '#aceace' }
  m.config.profiles[0].theme = theme
  assert.equal(modelSchema.safeParse(m).success, true)
  assert.deepEqual(screen(m, 'fixture').config.profiles[0].theme, theme)
  assert.doesNotMatch(JSON.stringify(screen(m, 'fixture', 'B')), /One profile only|aceace/)
  assert.doesNotMatch(JSON.stringify(project(m.reports[0], 'supplier', 'en')), /One profile only|aceace/)
  for (const malicious of [
    { accent: 'url(https://example.invalid)' },
    { logo: 'https://example.invalid/test.png' },
    { title: 'me@example.invalid' },
    { logo: 'data:image/svg+xml;base64,abc' },
    { logo: 'data:image/png;base64,AAAA' },
  ])
    assert.equal(themeSchema.safeParse({ ...theme, ...malicious }).success, false)
})
test('auto contrast keeps labels readable across light, dark and intermediate backgrounds', () => {
  for (const bg of [
    '#ffcc11',
    '#083850',
    '#779966',
    '#ee66ff',
    ...Array.from({ length: 256 }, (_, i) => '#' + i.toString(16).padStart(2, '0').repeat(3)),
  ]) {
    const palette = themeStyle({ ...standardTheme, background: bg, accent: bg })!
    for (const key of [
      '--patrol',
      '--incident',
      '--recovered',
      '--text',
      '--light',
      '--warning',
      '--positive',
    ] as const) {
      assert.ok(contrast(bg, palette[key]) >= 4.5, bg + ' ' + key)
    }
    assert.ok(contrast(palette['--severity-text'], palette['--incident']) >= 4.5)
  }
})
