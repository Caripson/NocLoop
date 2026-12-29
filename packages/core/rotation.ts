import type { Episode, Model, Profile, Service } from '../contracts/model.ts'
import { active, wall } from './engine.ts'
export type Position = {
  index: number
  since: number
  paused: number | null
  hold: boolean
  signature: string
  size: number
}
// Upgrade the original single factory overview in memory. Keep explicitly
// timed lists and grouped playlists intact until the operator changes them.
export function patrolSettings(p: Profile) {
  const single = p.views.length === 1 && p.views[0].site === '*'
  const legacy = single && p.tour === undefined && p.views[0].seconds === 20
  return {
    tour: p.tour ?? legacy,
    views: legacy ? [{ site: '*', seconds: 8 }] : p.views,
    chartSeconds: p.chartSeconds ?? 10,
    incidentSeconds: p.incidentSeconds ?? 10,
  }
}
export type View = Profile['views'][number] & {
  slot: number
  page: number
  pages: number
  items: Service[]
  detail?: Service
}
export function playlist(m: Model, size: number, p = active(m)): View[] {
  const scope = new Set(p.scope)
  const all = m.config.services.filter((s) => scope.has(s.id))
  const plan = patrolSettings(p)
  const chart = (s: Service, slot: number): View => ({
    site: s.site,
    slot,
    seconds: plan.chartSeconds,
    page: 1,
    pages: 1,
    items: [s],
    detail: s,
  })
  const fixed = all.find((s) => s.id === p.fixed)
  if (fixed) return [chart(fixed, 0)]
  const seen = new Set<string>()
  return plan.views.flatMap((view, slot) => {
    const items = all.filter((s) => view.site === '*' || s.site === view.site)
    const pages = Math.max(1, Math.ceil(items.length / size))
    const list: View[] = Array.from({ length: pages }, (_, i) => ({
      ...view,
      slot,
      page: i + 1,
      pages,
      items: items.slice(i * size, (i + 1) * size),
    }))
    if (plan.tour)
      for (const s of items) {
        if (seen.has(s.id)) continue
        seen.add(s.id)
        list.push(chart(s, slot))
      }
    return list
  })
}
export type Navigation = 'pause' | 'prev' | 'next' | { index: number; pause: boolean }
export function rotation(
  m: Model,
  now: number,
  old?: Position,
  move?: Navigation,
  size = 8,
  clock = now,
): Position {
  const p = active(m),
    views = playlist(m, size, p),
    hold = wall(m, now, p).mode !== 'patrol'
  const scope = new Set(p.scope)
  const signature = JSON.stringify([
    p.id,
    p.views,
    p.scope,
    p.fixed,
    p.tour,
    p.chartSeconds,
    m.config.services.filter((s) => scope.has(s.id)).map((s) => [s.id, s.site]),
  ])
  if (!old || old.signature !== signature || clock < old.since)
    return { signature, size, index: 0, since: clock, paused: null, hold }
  let { index, since, paused } = old
  if (old.size !== size) {
    // Keep the first service on screen, even for repeated visits to the same site.
    const anchor = playlist(m, old.size, p)[index]
    if (anchor?.detail) {
      index = views.findIndex((v) => v.detail?.id === anchor.detail?.id)
    } else if (anchor) {
      const page = 1 + Math.floor(((anchor.page - 1) * old.size) / size)
      index = views.findIndex((v) => !v.detail && v.slot === anchor.slot && v.page === page)
    }
  }
  if (!views[index]) index = 0
  if (hold && !old.hold && paused === null) index = (index + 1) % views.length
  // Hold has no running dwell timer. Rebase once on entry and once on exit.
  if (hold || old.hold)
    return {
      signature,
      size,
      index,
      since: hold && old.hold ? since : clock,
      paused: paused === null ? null : hold && old.hold ? paused : clock,
      hold,
    }
  if (typeof move === 'object' && views[move.index]) {
    index = move.index
    since = clock
    paused = move.pause ? clock : null
  } else if (move === 'pause') {
    if (paused === null) paused = clock
    else {
      since += clock - paused
      paused = null
    }
  } else if (move) {
    index = (index + (move === 'prev' ? -1 : 1) + views.length) % views.length
    since = clock
    if (paused !== null) paused = clock
  } else if (paused === null && views.length > 1) {
    const cycle = views.reduce((t, v) => t + 1000 * v.seconds, 0)
    since += Math.floor((clock - since) / cycle) * cycle
    while (clock - since >= views[index].seconds * 1000) {
      since += views[index].seconds * 1000
      index = (index + 1) % views.length
    }
  }
  return { signature, size, index, paused, since, hold }
}

export type IncidentPosition = { id: string; lead: string; since: number; multiple: boolean }
// Use the priority-ordered, scoped queue, including correlated children.
// A manual jump starts a new dwell, never an indefinite mute of other incidents.
export function incidentPosition(
  all: Episode[],
  previous: IncidentPosition | undefined,
  clock: number,
  seconds: number,
  jump?: string,
): IncidentPosition | undefined {
  const first = all[0]
  if (!first) return
  const multiple = all.length > 1
  const at = (id: string, since = clock) => ({ id, lead: first.id, since, multiple })
  if (jump && all.some((i) => i.id === jump)) return at(jump)
  if (!previous || clock < previous.since) return at(first.id)
  const index = all.findIndex((i) => i.id === previous.id)
  if (index < 0 || (first.id !== previous.lead && first.priority < all[index].priority)) return at(first.id)
  if (multiple !== previous.multiple) return at(previous.id)
  const dwell = seconds * 1000
  const steps = multiple ? Math.floor((clock - previous.since) / dwell) : 0
  if (!steps && first.id === previous.lead) return previous
  return at(all[(index + steps) % all.length].id, previous.since + steps * dwell)
}

export function evidenceVotes(
  samples: { id: string; at: number; ok: boolean }[],
  now: number,
  windowMs = 120000,
  count = 2,
) {
  const votes = new Map<string, (typeof samples)[number]>()
  for (const s of samples) {
    if (!s.id || !Number.isSafeInteger(s.at) || s.at > now || s.at < now - windowMs) continue
    const old = votes.get(s.id)
    if (old && (old.at !== s.at || old.ok !== s.ok)) return 'unknown'
    votes.set(s.id, s)
  }
  const ordered = [...votes.values()].sort((a, b) => b.at - a.at).slice(0, count)
  if (
    count < 1 ||
    ordered.length !== count ||
    ordered.some((s, i) => s.ok !== ordered[0].ok || (i && s.at === ordered[i - 1].at))
  )
    return 'unknown'
  return ordered[0].ok ? 'up' : 'down'
}
export function availability(
  periods: { ms: number; state: 'up' | 'down' | 'gap' | 'maintenance' }[],
  exclude = false,
) {
  let eligible = 0,
    known = 0,
    up = 0
  for (const { ms, state } of periods) {
    if (ms < 0 || !Number.isFinite(ms)) throw Error('duration')
    if (exclude && state === 'maintenance') continue
    eligible += ms
    if (state === 'up' || state === 'down') known += ms
    if (state === 'up') up += ms
  }
  return { coverage: eligible ? known / eligible : null, uptime: known ? up / known : null }
}
export function aggregate(states: ('up' | 'down' | 'unknown')[], policy: 'all' | 'redundant' | 'primary') {
  if (!states.length) return 'unknown'
  if (policy === 'primary') return states[0]
  if (policy === 'all')
    return states.includes('down') ? 'down' : states.includes('unknown') ? 'unknown' : 'up'
  return states.every((s) => s === 'down')
    ? 'down'
    : states.every((s) => s === 'up')
      ? 'up'
      : states.includes('up')
        ? 'degraded'
        : 'unknown'
}
