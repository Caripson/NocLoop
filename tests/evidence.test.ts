import { test } from 'node:test'
import assert from 'node:assert/strict'
import { project, svgReport, textReport, htmlReport } from '../packages/views/evidence.ts'
import { replay } from '../fixtures/scenario.ts'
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
