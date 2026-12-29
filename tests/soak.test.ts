import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { analyze } from '../scripts/results.ts'
import { soakHours } from '../scripts/soak-duration.ts'
import { macThermalStatus, readPiSample } from '../scripts/thermal.ts'
import { Pictures, png } from '../apps/companion/images.ts'
import { blank } from '../apps/web/vault.ts'
import { replay } from '../fixtures/scenario.ts'
import { checkLocalImages, checkWebImages, isLocalImage } from '../scripts/soak-images.ts'

test('ordinary rehearsals default to six minutes and every mode caps the duration at twelve hours', () => {
  assert.equal(soakHours([]), 0.1)
  assert.equal(soakHours(['--transitions']), 3.65)
  assert.equal(soakHours(['--hours', '0.01']), 0.01)
  assert.equal(soakHours(['--hours=12']), 12)
  for (const mode of ['web', 'local', 'both']) {
    assert.equal(soakHours(['--mode', mode, '--hours', '12']), 12)
    for (const value of ['0', '-1', '12.001', '24', '72', 'NaN', 'Infinity', '']) {
      assert.throws(() => soakHours(['--mode', mode, '--hours', value]))
      assert.throws(() => soakHours(['--transitions', '--hours=' + value]))
    }
  }
  assert.throws(() => soakHours(['--hours']))
  assert.throws(() => soakHours(['--hours', '1', '--hours=13']))
})

test('device evidence keeps instantaneous temperature, active flags and past Pi events distinct', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nocloop-thermal-'))
  const path = join(dir, 'local.jsonl')
  try {
    const rows = [
      { kind: 'local', time: '2026-01-01T10:00:00Z' },
      { minute: 0, ...readPiSample("temp=53.2'C\n", 'throttled=0x50000') },
      { minute: 1, ...readPiSample("temp=74.0'C", 'throttled=0xf000e') },
      { minute: 2, ...readPiSample('', 'throttled=0xF0001') },
      { minute: 3, ...readPiSample('unexpected text', 'error') },
      { finished: true, time: '2026-01-01T10:04:00Z' },
    ]
    writeFileSync(path, rows.map((item) => JSON.stringify(item)).join('\n'))
    const report = analyze(path)
    assert.equal(report.maxTemperatureC, 74)
    assert.equal(report.temperatureSamples, 2)
    assert.equal(report.thermalWarnings, 1)
    assert.equal(report.thermalSamples, 3)
    assert.deepEqual(report.pi, {
      samples: 3,
      undervoltage: 1,
      frequencyCapped: 1,
      throttled: 1,
      softLimit: 1,
      historyAtFirstSample: 5,
      historyAtLastSample: 15,
    })
    assert.deepEqual(readPiSample("temp=22.3'C\nextra", 'throttled=0x000000000'), {
      temperature: null,
      thermal: null,
      piFlags: null,
    })
    assert.equal(macThermalStatus('Note: No thermal warning level has been recorded'), 'no-warning')
    assert.equal(macThermalStatus('Thermal Warning Level: 1'), 'warning')
    assert.equal(macThermalStatus(''), null)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a same-origin local preview is distinct from a network request', () => {
  const origin = 'http://127.0.0.1:4187'
  const url = 'blob:' + origin + '/synthetic'
  assert.equal(isLocalImage(url, 'image', 'GET', origin), true)
  assert.equal(isLocalImage(url, 'fetch', 'GET', origin), false)
  assert.equal(isLocalImage(url, 'image', 'POST', origin), false)
  for (const raw of [
    url + '?x',
    url + '#x',
    origin + '/synthetic',
    'blob:' + origin + '0/synthetic',
    'blob:https://example.invalid/synthetic',
    'blob:null/id',
    'data:image/png;base64,',
  ]) {
    assert.equal(isLocalImage(raw, 'image', 'GET', origin), false)
  }
})

test('unsupported engine metrics stay unknown and a finished run can still fail', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nocloop-results-'))
  const path = join(dir, 'local.jsonl')
  const rows = [
    { kind: 'local', time: '2026-01-01T10:00:00Z', engine: 'webkit', browser: '27.2', blankMiB: 112.5 },
    { minute: 0, connected: 210, tree: { cpu: 5, rssMiB: 230 }, driftMs: 1, peak: 5 },
    { minute: 1, connected: 251, tree: { cpu: 2, rssMiB: 244 }, driftMs: 0, peak: 7 },
    { time: '2026-01-01T10:02:00Z', finished: true, peak: 7, issues: 0 },
  ]
  try {
    const save = (final: Record<string, unknown>) =>
      writeFileSync(
        path + '.gz',
        gzipSync(
          [...rows.slice(0, -1), { ...rows.at(-1), ...final }].map((r) => JSON.stringify(r)).join('\n') +
            '\n',
        ),
      )
    save({})
    const report = analyze(path)
    assert.equal(report.finished, true)
    assert.equal(report.failed, false)
    assert.equal(report.engine, 'webkit')
    assert.equal(report.peakConnectedNodes, 251)
    assert.equal(report.blankMiB, 112.5)
    assert.equal(report.peakStorageMiB, null)
    assert.equal(report.vaultBytesAtReadback, null)
    save({ kind: 'web', vaultBytes: 12345 })
    assert.equal(analyze(path).vaultBytesAtReadback, 12345)
    assert.equal(report.peakHeapMiB, null)
    assert.equal(report.peakListeners, null)
    assert.equal(report.peakDOM, null)
    assert.equal(report.rss95AfterWarmup, null)
    assert.equal(report.thermalWarnings, null)
    assert.equal(report.maxTemperatureC, null)
    assert.equal(report.pi, null)
    for (const failure of [
      { issues: 1 },
      { unexpected: 1 },
      { crashes: 1 },
      { peak: 9 },
      { verified: { mismatches: 1 } },
      { failed: true },
    ]) {
      save(failure)
      assert.equal(analyze(path).failed, true)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('soak readback checks the newest 64 browser images against report identity, phase and time', () => {
  const data = blank('en')
  const packet = replay(150, 'en').m.reports[0]
  const panel = png(packet)
  const encoded = panel.toString('base64')
  data.model.reports = Array.from({ length: 66 }, (_, index) => ({
    ...packet,
    key: 'trial-' + index,
    created: packet.created + index,
  }))
  const images = data.model.reports.map((p) => ({ key: p.key, at: p.created, phase: p.phase, png: encoded }))
  data.images = images.slice(-64)
  assert.deepEqual(checkWebImages(data), { images: 64, invalidImages: 0 })
  assert.equal(checkWebImages({ ...data, images: images.slice(-63) }).invalidImages, 1)
  for (const change of [
    images[1],
    { ...images[2], phase: 'resolved' as const },
    { ...images[2], at: packet.created },
    { ...images[2], png: null },
    { ...images[2], png: panel.subarray(0, -20).toString('base64') },
    { ...images[2], png: Buffer.from(panel).fill(0, 16, 20).toString('base64') },
  ]) {
    assert.ok(checkWebImages({ ...data, images: [change, ...data.images.slice(1)] }).invalidImages > 0)
  }
})

test('soak readback detects missing or unindexed local PNGs and a broken header', () => {
  const dir = mkdtempSync(join(tmpdir(), 'nocloop-readback-'))
  try {
    const { m, now } = replay(150, 'en')
    const panel = png(m.reports[0])
    const pictures = new Pictures(dir, () => panel)
    assert.equal(pictures.sync(m, now).unavailable, false)
    const folder = join(dir, 'images')
    const [first, second] = readdirSync(folder).filter((name) => name.endsWith('.png'))
    assert.deepEqual(checkLocalImages(dir, m), { images: m.reports.length, invalidImages: 0 })
    writeFileSync(join(folder, first), Buffer.alloc(panel.length))
    assert.equal(checkLocalImages(dir, m).invalidImages, 1)
    writeFileSync(join(folder, first), panel)
    writeFileSync(join(folder, 'orphan.png'), panel)
    assert.equal(checkLocalImages(dir, m).invalidImages, 1)
    rmSync(join(folder, 'orphan.png'))
    rmSync(join(folder, second))
    assert.ok(checkLocalImages(dir, m).invalidImages > 0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
