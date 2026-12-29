import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Pictures, png } from '../apps/companion/images.ts'
import { blank } from '../apps/web/vault.ts'
import { replay } from '../fixtures/scenario.ts'
import { checkLocalImages, checkWebImages } from '../scripts/soak-images.ts'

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
