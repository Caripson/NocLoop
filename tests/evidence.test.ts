import { test } from 'node:test'
import assert from 'node:assert/strict'
import { project, svgReport, textReport, htmlReport, evidenceSchema } from '../packages/views/evidence.ts'
import { replay, scenarioEvent } from '../fixtures/scenario.ts'
import { defaults, reduce } from '../packages/core/engine.ts'
import { Resvg } from '@resvg/resvg-js'
import { Pictures } from '../apps/companion/images.ts'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
test('recipient fields are positively selected and escaped', () => {
  const m = replay(35).m
  m.audit.push({ at: 1, by: 'CANARY', target: 'p1', until: null, note: 'CANARY', action: 'ack' })
  const p = {
    ...m.reports[0],
    alias: 'A <script> & B',
    customer: 'CANARY',
    owner: 'PRIVATE',
    supplier: 'VENDOR',
  }
  for (const a of ['operator', 'customer', 'staff', 'supplier'] as const) {
    const e = project(p, a, 'sv')
    for (const v of [svgReport(e), textReport(e), htmlReport(e), JSON.stringify(e)]) {
      assert.doesNotMatch(v, /CANARY|Kundportal|Lumen|Atlas Cloud/)
      if (a === 'customer' || a === 'supplier') assert.doesNotMatch(v, /PRIVATE/)
      if (a === 'customer' || a === 'staff') assert.doesNotMatch(v, /VENDOR/)
    }
    assert.doesNotMatch(svgReport(e) + htmlReport(e), /<script>/)
  }
  assert.throws(() => project({ ...p, approved: false }, 'supplier', 'en'))
  assert.throws(() => project({ ...p, alias: 'x@example.invalid' }, 'customer', 'en'))
})

test('immutable source evidence and operator-only action times cannot leak into other views', () => {
  const { m } = replay(150)
  const original = m.reports.find((p) => p.key === 'p1' && p.phase === 'open')!
  const closed = m.reports.find((p) => p.key === 'p1' && p.phase === 'resolved')!
  assert.equal(original.timing?.acknowledged, null)
  assert.ok(closed.timing?.acknowledged)
  const packet = { ...closed, timing: { ...closed.timing!, snoozedUntil: closed.created + 1000 } }
  const operator = project(packet, 'operator', 'en')
  assert.match(textReport(operator), /Acknowledged/)
  assert.match(textReport(operator), /Muted until/)
  assert.match(textReport(operator), /UP · matched resolution/)
  assert.match(textReport(project(original, 'operator', 'en')), /DOWN · open downtime/)
  for (const audience of ['supplier', 'staff', 'customer'] as const) {
    const e = project(packet, audience, 'en')
    assert.doesNotMatch(JSON.stringify(e), /Acknowledged|Muted until|First seen locally|Sam|09:00:45/)
    const serialize = (p: typeof closed) =>
      new Resvg(svgReport(project(p, audience, 'en')), {
        font: {
          loadSystemFonts: false,
          fontFiles: ['packages/views/fonts/Lato-Regular.ttf'],
          defaultFontFamily: 'Lato',
        },
      })
        .render()
        .asPng()
    // A private-field change must leave every rendered pixel identical.
    const mask = {
      ...packet,
      customer: 'OTHER',
      timing: { ...packet.timing, acknowledged: null, snoozedUntil: null },
    }
    if (audience !== 'staff') mask.owner = 'PRIVATE'
    if (audience !== 'supplier') mask.supplier = 'VENDOR'
    if (audience === 'customer') {
      mask.latency = [0, 5, 1000]
      mask.next = 'INTERNAL'
      assert.deepEqual(e.latency, [])
      assert.equal(e.caption, null)
      assert.equal(evidenceSchema.safeParse({ ...e, latency: [10] }).success, false)
    }
    assert.ok(serialize(packet).equals(serialize(mask)))
    assert.equal(evidenceSchema.safeParse({ ...e, secret: 'value' }).success, false)
  }
  assert.throws(() => project({ ...closed, end: null }, 'operator', 'sv'))
  assert.throws(() =>
    project({ ...packet, timing: { ...packet.timing, fetched: closed.created + 1 } }, 'staff', 'sv'),
  )
  const legacy = { ...closed, timing: undefined, success: null }
  const content = textReport(project(legacy, 'operator', 'en'))
  assert.match(content, /Last verified before outage · Unknown/)
  assert.doesNotMatch(content, /Acknowledged|Source evidence|response age/)
})
test('latency history stays scoped, sorted, bounded and separate from the last successful check', () => {
  const { m, now } = replay(12)
  const points = Array.from({ length: 30 }, (_, i): [number, number] => [now - i * 1000, i])
  const stats = { from: now - 86400000, to: now, points, uptime: null, average: 14.5 }
  m.stats = [
    { ...stats, id: '20', points: [[now, 1234567]] },
    { ...stats, id: '17' },
  ]
  const sync = scenarioEvent(m, 18, 'normal')
  const { next } = reduce(m, sync, defaults, now + 7000)
  assert.equal(next.reports.length, 1)
  const p = next.reports[0]
  assert.equal(p.latency.length, 24)
  assert.equal(p.latency[0], 23)
  assert.equal(p.latency.at(-1), 0)
  assert.equal(points[0][1], 0)
  const e = project(p, 'operator', 'en')
  assert.match(e.caption!, /0–23 ms · 24\/24 samples/)
  assert.doesNotMatch(JSON.stringify(e), /1234567/)
  assert.match(textReport(e), /API response age at generation · 00:00:01/)
  const label = 'Information från arbetsledningen '.repeat(2).trim()
  const full = project({ ...p, next: label }, 'operator', 'sv')
  assert.ok(textReport(full).includes(label) && htmlReport(full).includes(label))
  assert.ok(svgReport(full).includes('…'))
})
test('failure to rasterize preserves the report while deletion still removes obsolete images', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nocloop-pictures-'))
  try {
    const { m, now } = replay(35)
    const files = () => readdirSync(join(dir, 'images')).filter((n) => n.endsWith('.png'))
    const initial = new Pictures(dir)
    assert.equal(initial.sync({ ...m, reports: [m.reports[0]] }, now).unavailable, false)
    assert.equal(files().length, 1)
    const failing = new Pictures(dir, () => {
      throw Error('test renderer failure')
    })
    const remaining = { ...m, reports: m.reports.slice(1) }
    assert.equal(failing.sync(remaining, now).unavailable, true)
    assert.equal(files().length, 0)
    assert.match(textReport(project(remaining.reports[0], 'operator', 'en')), /Source evidence/)
    assert.equal(new Pictures(dir).sync(remaining, now).unavailable, false)
    assert.equal(files().length, remaining.reports.length)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
