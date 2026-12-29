import { createRequire } from 'node:module'
const loadRenderer = createRequire(import.meta.url)
import { join, resolve } from 'node:path'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { project, svgReport } from '../../packages/views/evidence.ts'
import type { Audience, Lang, Model, Packet } from '../../packages/contracts/model.ts'
import { atomic, digest } from './storage.ts'
type Image = { name: string; at: number }
export function png(p: Packet) {
  return renderEvidence(p, 'operator', p.language)
}
export function renderEvidence(p: Packet, scope: Audience, lang: Lang) {
  const { Resvg } = loadRenderer('@resvg/resvg-js') as typeof import('@resvg/resvg-js')
  const svg = svgReport(project(p, scope, lang))
  return new Resvg(svg, {
    font: {
      loadSystemFonts: false,
      fontFiles: [resolve('packages/views/fonts/Lato-Regular.ttf')],
      defaultFontFamily: 'Lato',
    },
  })
    .render()
    .asPng()
}
export class Pictures {
  private folder: string
  private index = new Map<string, Image>()
  constructor(
    directory: string,
    private render: typeof png = png,
  ) {
    this.folder = join(directory, 'images')
    mkdirSync(this.folder, { recursive: true, mode: 0o700 })
    const file = join(this.folder, 'index.json')
    if (existsSync(file)) {
      const list = JSON.parse(readFileSync(file, 'utf8'))
      for (const [key, v] of Object.entries(list) as [string, Image][]) {
        if (!/^[a-f0-9-]{36}\.png$/.test(v.name) || !Number.isSafeInteger(v.at)) throw Error('Image index')
        this.index.set(key, v)
      }
    }
  }
  sync(m: Model, now: number) {
    const active = new Set<string>()
    let unavailable = false
    let size = 0
    const prior = JSON.stringify(Object.fromEntries(this.index))
    for (const p of m.reports.slice().reverse()) {
      if (now - p.created > 7 * 86400000) continue
      const key = digest(JSON.stringify([p.key, p.phase, p.created]))
      const saved = this.index.get(key)
      if (saved && saved.at === p.created && existsSync(join(this.folder, saved.name))) {
        const bytes = statSync(join(this.folder, saved.name)).size
        if (size + bytes <= 160 * 1024 * 1024) {
          active.add(key)
          size += bytes
        }
      } else {
        let data: Buffer
        try {
          data = this.render(p)
        } catch {
          // A failed renderer must not prevent deletion of expired or removed pictures.
          unavailable = true
          continue
        }
        if (size + data.length > 160 * 1024 * 1024) {
          unavailable = true
          break
        }
        const name = randomUUID() + '.png'
        atomic(this.folder, name, data)
        this.index.set(key, { name, at: p.created })
        size += data.length
        active.add(key)
      }
    }
    for (const key of this.index.keys()) if (!active.has(key)) this.index.delete(key)
    const after = JSON.stringify(Object.fromEntries(this.index))
    if (prior !== after) atomic(this.folder, 'index.json', after)
    const names = new Set([...this.index.values()].map((v) => v.name))
    for (const name of readdirSync(this.folder))
      if (name.endsWith('.png') && !names.has(name)) unlinkSync(join(this.folder, name))
    return { unavailable }
  }
}
