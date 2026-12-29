import type { Lang, Observation, Outage, Stats } from '../packages/contracts/model.ts'
import { tx } from '../packages/contracts/language.ts'
import { defaults, empty, mapping, reduce, select } from '../packages/core/engine.ts'
import { rotation, type Position } from '../packages/core/rotation.ts'
import { start } from './scenario.ts'

// Fictional daily traces are generated once and never reach the live app.
export function exampleStats(index: number, to = start): Stats {
  const from = to - 86400000
  const points: Stats['points'] = []
  let seed = 127 * (index + 3)
  for (let n = 0; n < 288; n++) {
    seed = (seed * 16807) % 2147483647
    if (index % 3 === 0 && n > 88 && n < 101) continue
    const base = 70 + (index % 7) * 38
    const wave = 16 * Math.sin(n / 14 + index) + 12 * Math.cos(n / 6)
    const peak = 120 * Math.exp(-(((n - 125 - (index % 9) * 13) / 9) ** 2))
    points.push([from + (n + 1) * 300000, Math.round(base + wave + peak + (seed / 2147483647) * 40)])
  }
  const numbers = points.map((p) => p[1]!)
  const downtime = index % 3 === 1 ? 184 : 0
  return {
    id: String(index + 1),
    from,
    to,
    uptime: (86400 - downtime) / 864,
    incidents: downtime ? 1 : 0,
    downtime,
    min: Math.min(...numbers),
    max: Math.max(...numbers),
    average: numbers.reduce((a, b) => a + b) / numbers.length,
    count: points.length,
    points,
  }
}
export const examples = Array.from({ length: 50 }, (_, i) => exampleStats(i))

export const tourSteps = [
  0, 8, 18, 28, 38, 48, 53, 63, 68, 78, 88, 98, 108, 118, 128, 130, 150, 180, 190, 200,
]
export function tour(second: number, lang: Lang) {
  const t = tx(lang)
  let m = empty(lang)
  const sites = ['Stockholm', t('sample.gothenburg'), 'Malmö', 'Helsinki']
  const names = [
    t('sample.webShop'),
    t('sample.paymentGateway'),
    t('sample.customerPortal'),
    t('sample.apiGateway'),
  ]
  const monitors: Observation[] = names.map((name, i) => ({
    id: String(i + 1),
    name,
    interval: 300,
    state: 'UP',
    observed: null,
    success: null,
    latency: null,
    stateSeconds: [270120, 8044, 669150, 49911][i],
  }))
  m.config = select(
    m,
    monitors.map((o, i) => ({
      ...mapping(o, lang),
      site: sites[i],
      priority: [3, 2, 1, 2][i],
      supplier: 'Nordlink',
      owner: t('demo.onCall'),
      next: t('demo.apiLog'),
    })),
  )
  m.config.profiles[0].tour = true
  m.stats = examples.slice(0, 4)
  const incidents: Outage[] = [
    { id: 'pay', monitor: '2', kind: 'downtime', start: start + 53000, end: start + 130000 },
    { id: 'shop', monitor: '1', kind: 'downtime', start: start + 53000, end: start + 150000 },
    { id: 'portal', monitor: '3', kind: 'downtime', start: start + 68000, end: start + 130000 },
  ]
  let pos: Position | undefined
  for (const n of tourSteps) {
    if (n > second) break
    const at = start + n * 1000
    const events = incidents
      .filter((i) => i.start <= at)
      .map((i) => ({ ...i, end: i.end! <= at ? i.end : null }))
    m = reduce(
      m,
      {
        type: 'sync',
        at,
        events,
        monitors: monitors.map((o) => {
          const incident = events.find((i) => i.monitor === o.id)
          return {
            ...o,
            state: incident && !incident.end ? 'DOWN' : 'UP',
            stateSeconds: incident ? (at - (incident.end ?? incident.start)) / 1000 : o.stateSeconds! + n,
          }
        }),
      },
      defaults,
      at,
    ).next
    pos = rotation(m, at, pos, undefined, 18)
  }
  const now = start + second * 1000
  return { m, pos: rotation(m, now, pos, undefined, 18), now }
}
