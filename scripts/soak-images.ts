import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { digest } from '../apps/companion/storage.ts'
import type { Data } from '../apps/web/vault.ts'
import type { Model } from '../packages/contracts/model.ts'

// WebKit routes blob-backed SVG previews through the Playwright interceptor.
// Only an image owned by this page may pass, never an HTTP request.
export function isLocalImage(raw: string, type: string, method: string, origin: string) {
  if (type !== 'image' || method !== 'GET' || !raw.startsWith('blob:')) return false
  const url = new URL(raw)
  return url.origin === origin && !url.search && !url.hash
}

const keyFor = (id: string, phase: string, created: number) => digest(JSON.stringify([id, phase, created]))
const keyOf = (p: Model['reports'][number]) => keyFor(p.key, p.phase, p.created)

function isPanel(bytes: Buffer) {
  return (
    bytes.length > 32 &&
    bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) &&
    bytes.toString('ascii', 12, 16) === 'IHDR' &&
    bytes.readUInt32BE(16) === 1600 &&
    bytes.readUInt32BE(20) === 900 &&
    bytes.toString('ascii', bytes.length - 8, bytes.length - 4) === 'IEND'
  )
}

// Synthetic runs last at most 72 hours, inside the seven-day image retention
// period. Never log file names, event identifiers, headers or pixel contents.
export function checkWebImages(data: Data) {
  const expected = new Set(data.model.reports.slice(-64).map(keyOf))
  let invalidImages = 0
  for (const image of data.images) {
    if (
      !expected.delete(keyFor(image.key, image.phase, image.at)) ||
      !image.png ||
      !isPanel(Buffer.from(image.png, 'base64'))
    )
      invalidImages++
  }
  return { images: data.images.length, invalidImages: invalidImages + expected.size }
}

export function checkLocalImages(directory: string, model: Model) {
  const folder = join(directory, 'images')
  const index = join(folder, 'index.json')
  const rows: Record<string, { name: string; at: number }> = existsSync(index)
    ? JSON.parse(readFileSync(index, 'utf8'))
    : {}
  const expected = new Map(model.reports.map((p) => [keyOf(p), p.created]))
  const recent = new Set(model.reports.slice(-64).map(keyOf))
  const files = new Set(readdirSync(folder).filter((name) => name.endsWith('.png')))
  let invalidImages = 0,
    bytes = 0,
    largest = 0
  for (const [key, row] of Object.entries(rows)) {
    if (!/^[a-f0-9-]{36}\.png$/.test(row.name) || !files.delete(row.name) || expected.get(key) !== row.at) {
      invalidImages++
      continue
    }
    const data = readFileSync(join(folder, row.name))
    if (!isPanel(data)) invalidImages++
    bytes += data.length
    largest = Math.max(largest, data.length)
    expected.delete(key)
    recent.delete(key)
  }
  const cap = 160 * 1024 * 1024
  if (bytes > cap) invalidImages++
  // The installed service may have aged out older images at the byte cap.
  // The newest 64 must be present even then.
  invalidImages += files.size + (bytes + largest < cap ? expected.size : recent.size)
  return { images: Object.keys(rows).length, invalidImages }
}
