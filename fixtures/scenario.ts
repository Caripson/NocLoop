import type { Lang, Model, Observation, Outage, Profile } from '../packages/contracts/model.ts'
import { defaults, empty, mapping, reduce, select, type Event } from '../packages/core/engine.ts'
import { rotation, type Position } from '../packages/core/rotation.ts'
export const start = Date.UTC(2026, 0, 14, 9)
export const moments = [0, 10, 12, 18, 25, 35, 45, 60, 65, 125, 130, 150, 160, 180, 200]
export const branches = ['normal', 'interrupt', 'gap', 'conflict', 'unknown', 'metadata', 'skew'] as const
export type Branch = (typeof branches)[number]
const sites = ['A · Stockholm', 'B · Göteborg', 'C · Malmö']
const site = (i: number) => sites[i < 16 ? 0 : i < 34 ? 1 : 2]
function names(l: Lang) {
  return l === 'sv'
    ? [
        'Kassasystem',
        'Betalväxel',
        'Kortterminal',
        'Orderflöde',
        'Kundportal',
        'API-gateway',
        'Butiksnät',
        'Lagersaldo',
        'Bokning',
        'Webbutik',
        'Sökindex',
        'Inloggning',
        'Bildarkiv',
        'Åtkomst',
        'Skrivarkö',
        'Kontorsnät',
        'Kundtjänst',
        'Leverans',
      ]
    : [
        'Point of sale',
        'Payment gateway',
        'Card terminal',
        'Order flow',
        'Customer portal',
        'API gateway',
        'Store network',
        'Inventory',
        'Bookings',
        'Web shop',
        'Search index',
        'Sign-in',
        'Image archive',
        'Access',
        'Print queue',
        'Office network',
        'Customer desk',
        'Dispatch',
      ]
}
function initial(lang: Lang) {
  const m = empty(lang)
  const services = Array.from({ length: 50 }, (_, i) => {
    const ix = i < 16 ? (i * 5) % 18 : i < 34 ? (i - 16 + 1) % 18 : (i - 34 + 4) % 18
    const n = ix === 4 && i !== 34 ? (lang === 'sv' ? 'Butiksportal' : 'Store portal') : names(lang)[ix]
    const s = mapping({ name: n, id: String(i + 1) } as Observation, lang)
    return {
      ...s,
      site: site(i),
      customer: i < 34 ? 'Fjord' : 'Lumen',
      priority: i === 34 ? 1 : i === 17 ? 3 : 2,
      dependencies: i === 17 ? ['17'] : [],
      supplier: i === 34 ? 'Atlas Cloud' : 'Nordlink',
      owner:
        i === 34
          ? lang === 'sv'
            ? 'Plattformsteam'
            : 'Platform team'
          : lang === 'sv'
            ? 'Nätjour'
            : 'Network on-call',
      next:
        i === 34
          ? lang === 'sv'
            ? 'Kontrollera API-loggen'
            : 'Review the API log'
          : lang === 'sv'
            ? 'Kontrollera reservlänken'
            : 'Check the backup link',
      approved: true,
    }
  })
  m.config = select(m, services)
  const p = m.config.profiles[0]
  p.views = sites.map((site, i) => ({ site, seconds: 10 * (i + 1) }))
  m.config.profiles.push({
    ...p,
    id: 'B',
    name: 'B',
    scope: services.slice(16, 34).map((s) => s.id),
    views: [p.views[1]],
  })
  m.samples = services.map((s, i) => ({
    id: s.id,
    values: Array.from({ length: 20 }, (_, j) =>
      Math.round(26 + (i % 7) + 7 * Math.sin(i + j * 2) + (j % 3) * 3),
    ),
  }))
  return m
}
export function scenarioEvent(m: Model, second: number, branch: Branch): Event {
  const at = start + second * 1000
  if (second === 65) return { type: 'failure', error: 'rate', retry: at + 60000 }
  if (second === 45) return { type: 'ack', by: 'Sam', note: 'P1', target: 'p1' }
  const events: Outage[] = []
  function add(id: string, monitor: string, onset: number, seen: number, end: number) {
    if (second >= seen)
      events.push({
        id,
        monitor,
        start: start + onset * 1000,
        end: second >= end ? start + end * 1000 : null,
        kind: 'downtime',
      })
  }
  add('pay', '17', 10, 18, 130)
  add('pos', '18', 24, 25, 150)
  add('p1', '35', 33, 35, 130)
  if (branch === 'interrupt') add('repeat', '35', 159, 160, 300)
  if (branch === 'conflict' && second >= 130) events[0].end = null
  const monitors = m.config.services.map((s, i): Observation => {
    const down = events.find((o) => o.monitor === s.id && o.end === null)
    const suspect = second === 12 && s.id === '17'
    const missing = ((branch === 'unknown' && second >= 150) || branch === 'metadata') && s.id === '18'
    return {
      id: s.id,
      name: s.alias,
      interval: missing ? null : 30,
      latency: down || suspect ? null : 20 + ((i * 3 + second) % 26),
      state: suspect
        ? 'LOOKS_DOWN'
        : down && !(branch === 'conflict' && second >= 130 && s.id === '17')
          ? 'DOWN'
          : 'UP',
      observed: missing ? null : at,
      success: missing
        ? null
        : branch === 'skew' && second >= 130
          ? at + 60000
          : down
            ? down.start - 5000
            : suspect
              ? start + 5000
              : at,
    }
  })
  const historical: Outage[] =
    branch === 'gap' && second >= 130
      ? [{ id: 'gap', monitor: '2', kind: 'downtime', start: start + 76000, end: start + 92000 }]
      : []
  return { type: 'sync', at, monitors, events, historical }
}
export function replay(
  second: number,
  lang: Lang = 'sv',
  branch: Branch = 'normal',
  scope: Profile['id'] = 'main',
) {
  let m = initial(lang),
    pos: Position | undefined
  m.config.active = scope
  const decisions: string[] = []
  for (const t of moments) {
    if (t > second) break
    const now = start + 1000 * t
    if (![60, 125, 180, 200].includes(t)) {
      const event = scenarioEvent(m, t, branch)
      for (let n = 0; n < ([12, 25].includes(t) ? 2 : 1); n++) {
        const r = reduce(m, event, defaults, now)
        m = r.next
        decisions.push(...r.decisions.map((d) => d.key + '-' + d.phase))
      }
    }
    pos = rotation(m, now, pos, undefined, 18)
  }
  return {
    m,
    pos: rotation(m, start + second * 1000, pos, undefined, 18),
    decisions,
    now: start + second * 1000,
  }
}
