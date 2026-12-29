import type { Model } from '../contracts/model.ts'
import { active, wall } from './engine.ts'
export type Position = {
  index: number
  since: number
  paused: number | null
  hold: boolean
  signature: string
  size: number
}
export function playlist(m: Model, size: number, p = active(m)) {
  const all = m.config.services.filter((s) => p.scope.includes(s.id))
  return p.views.flatMap((view, slot) => {
    const items = all.filter((s) => view.site === '*' || s.site === view.site)
    const pages = Math.max(1, Math.ceil(items.length / size))
    return Array.from({ length: pages }, (_, i) => ({
      ...view,
      slot,
      page: i + 1,
      pages,
      items: items.slice(i * size, (i + 1) * size),
    }))
  })
}
export function rotation(
  m: Model,
  now: number,
  old?: Position,
  move?: 'pause' | 'prev' | 'next',
  size = 8,
  clock = now,
): Position {
  const p = active(m),
    views = playlist(m, size, p),
    hold = wall(m, now, p).mode !== 'patrol'
  const signature = JSON.stringify([p.id, p.views, p.scope])
  if (!old || old.signature !== signature || clock < old.since)
    return { signature, size, index: 0, since: clock, paused: null, hold }
  let { index, since, paused } = old
  if (old.size !== size) {
    // Keep the first service on screen, even for repeated visits to the same site.
    const anchor = playlist(m, old.size, p)[index]
    if (anchor) {
      const page = 1 + Math.floor(((anchor.page - 1) * old.size) / size)
      index = views.findIndex((v) => v.slot === anchor.slot && v.page === page)
    }
  }
  if (!views[index]) index = 0
  if (hold && !old.hold) index = (index + 1) % views.length
  // Hold has no running dwell timer. Rebase once on entry and once on exit.
  if (hold || old.hold)
    return { signature, size, index, since: hold && old.hold ? since : clock, paused: null, hold }
  if (move === 'pause') {
    if (paused === null) paused = clock
    else {
      since += clock - paused
      paused = null
    }
  } else if (move) {
    index = (index + (move === 'prev' ? -1 : 1) + views.length) % views.length
    since = clock
    if (paused !== null) paused = clock
  } else if (paused === null) {
    const cycle = views.reduce((t, v) => t + 1000 * v.seconds, 0)
    since += Math.floor((clock - since) / cycle) * cycle
    while (clock - since >= views[index].seconds * 1000) {
      since += views[index].seconds * 1000
      index = (index + 1) % views.length
    }
  }
  return { signature, size, index, paused, since, hold }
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
