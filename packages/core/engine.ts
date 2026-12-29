import {
  command,
  configSchema,
  observation,
  outage,
  publicLabel,
  type Config,
  type Model,
  type Episode,
  type Observation,
  type Outage,
  type Fault,
  type Packet,
  type Lang,
  type Service,
  type Command,
} from '../contracts/model.ts'

import { tx } from '../contracts/language.ts'
export const defaults = {
  poll: 60000,
  grace: 15000,
  probeGrace: 30000,
  correlation: 120000,
  retention: 30 * 86400000,
}
export type Policy = typeof defaults
export function empty(lang: Lang = 'en', zone = 'UTC'): Model {
  return {
    version: 1,
    revision: 0,
    config: {
      services: [],
      profiles: [
        {
          id: 'main',
          lang,
          name: 'TV',
          scope: [],
          views: [{ site: '*', seconds: 8 }],
          tour: true,
          recovery: 30,
          zone,
          portrait: false,
          sound: false,
          slow: false,
        },
      ],
      active: 'main',
      idleMinutes: 15,
      attended: false,
      budget: 8,
    },
    last: null,
    attempt: null,
    error: 'cold',
    observations: [],
    outages: [],
    incidents: [],
    audit: [],
    reports: [],
    stats: [],
    samples: [],
    retry: null,
    remaining: 8,
    optional: null,
    historyAt: null,
  }
}
export const active = (m: Model) => m.config.profiles.find((p) => p.id === m.config.active)!
export function mapping(o: Observation, lang: Lang): Service {
  const t = tx(lang)
  return {
    id: o.id,
    alias: publicLabel.safeParse(o.name).success ? o.name : '#' + o.id.slice(0, 20),
    site: t('defaults.main'),
    group: '',
    customer: '1',
    priority: 2,
    owner: t('defaults.operations'),
    next: t('defaults.next'),
    supplier: '—',
    dependencies: [],
    sla: '',
    slo: '',
    window: '',
    contract: '',
    supplierId: '',
    contact: '',
    route: '',
    escalation: '',
    approved: false,
    language: lang,
    maintenance: null,
  }
}
export function maintained(s: Service, at: number) {
  return !!s.maintenance && s.maintenance.from <= at && at < s.maintenance.to
}
export function stale(m: Model, now: number, p = defaults) {
  return m.last === null || now < m.last || now - m.last >= 2 * p.poll + p.grace
}
export const reliable = (m: Model, now: number, p = defaults) => !m.error && !stale(m, now, p)
export function health(
  m: Model,
  s: Service,
  now: number,
  p = defaults,
): 'down' | 'maintenance' | 'unknown' | 'paused' | 'starting' | 'config' | 'suspect' | 'neutral' | 'up' {
  if (m.incidents.some((i) => i.monitor === s.id && i.end === null && i.confirmed !== null)) return 'down'
  if (maintained(s, now)) return 'maintenance'
  const o = m.observations.find((v) => v.id === s.id)
  if (!o || !reliable(m, now, p)) return 'unknown'
  if (o.state === 'PAUSED') return 'paused'
  if (o.state === 'STARTED') return 'starting'
  const open = m.outages.filter((i) => i.monitor === s.id && i.end === null)
  if (open.some((i) => i.kind === 'config')) return 'config'
  if (o.state === 'DOWN' || o.state === 'LOOKS_DOWN' || open.some((i) => i.kind !== 'other')) return 'suspect'
  if (o.state !== 'UP') return 'unknown'
  if (
    o.success === null ||
    o.interval === null ||
    o.success > m.last! ||
    now - o.success > 2 * o.interval * 1000 + p.probeGrace ||
    (o.observed !== null && o.observed !== o.success)
  )
    return 'neutral'
  return 'up'
}
export type Health = ReturnType<typeof health>
export type Sync = {
  type: 'sync'
  at: number
  monitors: Observation[]
  events: Outage[]
  historical?: Outage[]
}
export type Event = Sync | Command | { type: 'failure'; error: Fault; retry?: number }
type Decision = { phase: Packet['phase']; key: string; monitor: string }
const byTime = (a: Outage, b: Outage) => a.start - b.start || compare(a.id, b.id)
const compare = (a: string, b: string) => (a === b ? 0 : a < b ? -1 : 1)
export const byPriority = (a: Episode, b: Episode) =>
  a.priority - b.priority || (a.confirmed ?? Infinity) - (b.confirmed ?? Infinity) || compare(a.id, b.id)

export function reduce(previous: Model, event: Event, policy: Policy, now: number) {
  const decisions: Decision[] = []
  const next: Model = { ...previous, revision: previous.revision + 1 }
  const fail = (error: Fault, retry: number | null = null) => ({
    next: { ...previous, revision: next.revision, error, retry, attempt: now },
    decisions: [] as Decision[],
  })
  if (event.type === 'failure') return fail(event.error, event.retry)
  if (previous.last !== null && now < previous.last) return fail('clock')
  if (event.type !== 'sync') {
    const e = command.parse(event)
    let until: number | null = null
    if (e.type === 'configure') {
      for (const old of previous.config.services) {
        const changed = e.config.services.find((v) => v.id === old.id)
        if (
          (!changed || changed.customer !== old.customer) &&
          previous.incidents.some((i) => i.monitor === old.id && i.end === null)
        )
          throw Error('active')
        if (
          changed &&
          changed.customer !== old.customer &&
          previous.incidents.some((i) => i.monitor === old.id)
        )
          throw Error('scope')
        if (
          changed &&
          changed.customer !== old.customer &&
          e.config.profiles.some((profile) => profile.scope.includes(old.id))
        )
          throw Error('scope')
        if (
          !changed ||
          changed.customer !== old.customer ||
          changed.route !== old.route ||
          changed.contact !== old.contact ||
          changed.supplier !== old.supplier ||
          !changed.approved
        )
          next.reports = next.reports.map((r) => (r.monitor === old.id ? { ...r, approved: false } : r))
      }
      next.config = configSchema.parse(e.config)
      const retained = (r: { id: string }) => {
        const old = previous.config.services.find((s) => s.id === r.id)
        return old && next.config.services.some((s) => s.id === r.id && s.customer === old.customer)
      }
      next.stats = next.stats.filter(retained)
      next.samples = next.samples.filter(retained)
      if (
        JSON.stringify(previous.config.services.map((s) => s.id)) !==
        JSON.stringify(next.config.services.map((s) => s.id))
      )
        next.error = 'cold'
      for (const s of next.config.services)
        if (
          s.maintenance &&
          JSON.stringify(previous.config.services.find((v) => v.id === s.id)?.maintenance) !==
            JSON.stringify(s.maintenance)
        ) {
          next.audit = [
            ...next.audit,
            {
              at: now,
              action: 'maintenance',
              target: s.id,
              until: s.maintenance.to,
              note: s.maintenance.reason,
              by: e.by,
            },
          ]
        }
    } else if (e.type === 'theme') {
      const profiles = previous.config.profiles.slice()
      const index = profiles.findIndex((p) => p.id === e.target)
      if (index < 0) throw Error('missing')
      const profile = { ...profiles[index] }
      if (e.theme) profile.theme = e.theme
      else delete profile.theme
      profiles[index] = profile
      next.config = { ...previous.config, profiles }
    } else if (e.type === 'delete') {
      if (!next.reports.some((r) => r.key === e.target)) throw Error('missing')
      next.reports = next.reports.filter((r) => r.key !== e.target)
    } else {
      const i = next.incidents.find((v) => v.id === e.target && v.end === null && v.confirmed !== null)
      if (!i) throw Error('missing')
      if (e.type === 'snooze') until = now + 900000
      next.incidents = next.incidents.map((v) =>
        v === i ? { ...v, ...(e.type === 'ack' ? { ack: now } : { snooze: until }) } : v,
      )
    }
    next.audit = [
      ...next.audit,
      {
        at: now,
        action: e.type === 'configure' || e.type === 'theme' ? ('mapping' as const) : e.type,
        target: e.type === 'configure' ? e.config.active : e.target,
        until,
        by: e.by,
        note: e.note,
      },
    ].slice(-2000)
    if (
      e.type === 'configure' &&
      next.error === 'cold' &&
      previous.last !== null &&
      reliable(previous, now, policy) &&
      next.config.services.every((s) => previous.observations.some((o) => o.id === s.id))
    ) {
      return reduce(
        next,
        { type: 'sync', at: previous.last, monitors: previous.observations, events: previous.outages },
        policy,
        now,
      )
    }
    return { next, decisions }
  }
  if (!Number.isSafeInteger(event.at) || event.at > now || now - event.at >= policy.poll * 2 + policy.grace)
    return fail('clock')
  if (previous.last !== null && previous.last > event.at) return { next: previous, decisions }
  const monitors = new Map<string, Observation>()
  for (const raw of event.monitors) {
    const parsed = observation.safeParse(raw)
    if (!parsed.success) return fail('format')
    const o = parsed.data
    if ([o.observed, o.success].some((t) => t !== null && t > event.at)) return fail('clock')
    if (monitors.has(o.id) && JSON.stringify(o) !== JSON.stringify(monitors.get(o.id)))
      return fail('conflict')
    monitors.set(o.id, o)
  }
  const events = new Map<string, Outage>()
  for (const raw of [...event.events, ...(event.historical ?? [])]) {
    const parsed = outage.safeParse(raw)
    if (!parsed.success) return fail('format')
    const d = parsed.data
    if (d.start > event.at || (d.end !== null && (d.start >= d.end || d.end > event.at))) return fail('clock')
    if (events.has(d.id) && JSON.stringify(events.get(d.id)) !== JSON.stringify(d)) return fail('conflict')
    const old = previous.incidents.find((i) => i.id === d.id)
    if (
      old &&
      (old.monitor !== d.monitor ||
        old.start !== d.start ||
        (old.end !== null && old.end !== d.end) ||
        d.kind !== 'downtime')
    )
      return fail('conflict')
    events.set(d.id, d)
  }
  if (previous.config.services.some((s) => !monitors.has(s.id))) return fail('partial')
  const rows = [...events.values()].sort(byTime)
  const services = new Map(previous.config.services.map((s) => [s.id, s]))
  for (const row of rows) {
    const existing = previous.incidents.find((i) => i.id === row.id)
    if (existing && services.has(row.monitor) && existing.customer !== services.get(row.monitor)?.customer)
      return fail('conflict')
  }
  const history = new Set(event.historical?.map((d) => d.id))
  next.observations = [...monitors.values()]
  next.outages = rows.filter((d) => d.end === null)
  next.last = event.at
  next.attempt = event.at
  next.error = null
  next.retry = null
  next.incidents = previous.incidents.filter((i) => i.closed === null || i.closed >= now - policy.retention)
  next.audit = previous.audit.filter((a) => now - a.at <= policy.retention)
  next.reports = previous.reports.filter(
    (r) =>
      r.created >= now - policy.retention || next.incidents.some((i) => i.id === r.key && i.end === null),
  )
  next.samples = previous.config.services.map((s) => {
    const before = previous.observations.find((o) => o.id === s.id)
    const o = monitors.get(s.id)!
    const values = previous.samples.find((row) => row.id === s.id)?.values ?? []
    const sample = o.observed !== null && o.observed !== before?.observed ? o.latency : null
    return { id: s.id, values: previous.last === event.at ? values : [...values, sample].slice(-24) }
  })
  const packet = (i: Episode, s: Service, phase: Packet['phase']) => {
    // Sample only this service. A metric history is context, never a success timestamp.
    const stats = next.stats.find((v) => v.id === s.id && v.to <= event.at && v.from < v.to)
    const points = stats?.points
      .filter(([at]) => at >= stats.from && at <= stats.to)
      .sort((a, b) => a[0] - b[0])
      .slice(-24)
    const history = points?.some(([, ms]) => ms !== null) ? points : undefined
    decisions.push({ key: i.id, phase, monitor: s.id })
    next.reports.push({
      key: i.id,
      monitor: s.id,
      customer: s.customer,
      alias: s.alias,
      supplier: s.supplier,
      priority: i.priority,
      owner: s.owner,
      next: s.next,
      created: now,
      success: i.success,
      confirmed: i.confirmed,
      start: i.start,
      end: i.end,
      phase,
      language: s.language,
      zone: active(previous).zone,
      timing: {
        fetched: event.at,
        seen: i.seen,
        acknowledged: i.ack,
        snoozedUntil: i.snooze,
        window: history ? { from: history[0][0], to: history.at(-1)![0] } : null,
      },
      latency: history?.map(([, ms]) => ms) ?? next.samples.find((v) => v.id === s.id)?.values ?? [],
      approved: s.approved,
    })
  }
  for (const d of rows) {
    const s = services.get(d.monitor)
    if (!s || d.kind !== 'downtime') continue
    const o = monitors.get(s.id)!
    const old = next.incidents.find((v) => v.id === d.id)
    if (old?.end != null) continue
    const prior = next.incidents
      .filter((i) => i.monitor === s.id && i.end !== null && i.end <= d.start && i.customer === s.customer)
      .sort((a, b) => b.start - a.start)[0]
    const lastGood =
      [o.success, previous.observations.find((v) => v.id === s.id)?.success]
        .filter((v): v is number => v != null && v <= d.start)
        .sort((a, b) => b - a)[0] ?? null
    const i: Episode = old
      ? { ...old }
      : {
          id: d.id,
          customer: s.customer,
          monitor: s.id,
          start: d.start,
          seen: now,
          confirmed: null,
          end: null,
          closed: null,
          priority: s.priority,
          ack: null,
          snooze: null,
          success: lastGood,
          historical: false,
          previous: prior?.id ?? null,
        }
    if (d.end === null) {
      if (
        o.state !== 'DOWN' ||
        history.has(d.id) ||
        (o.success !== null && o.success > d.start) ||
        rows.some((other) => other.monitor === s.id && other.end === null && other.kind === 'config')
      )
        continue
      if (
        i.confirmed === null &&
        (!maintained(s, event.at) || (s.maintenance && d.start < s.maintenance.from))
      ) {
        i.confirmed = now
        packet(i, s, 'open')
      }
    } else {
      if (
        old &&
        (o.state !== 'UP' ||
          (o.success !== null && o.success < d.end) ||
          next.outages.some((x) => x.monitor === s.id && x.kind !== 'other'))
      )
        continue
      i.historical = !old
      i.end = d.end
      i.closed = now
      if (old && old.confirmed !== null) packet(i, s, 'resolved')
    }
    if (old) next.incidents[next.incidents.indexOf(old)] = i
    else next.incidents.push(i)
  }
  return { next, decisions }
}

export function queue(m: Model, profile = active(m), policy = defaults) {
  const all = m.incidents
    .filter((i) => i.end === null && i.confirmed !== null && profile.scope.includes(i.monitor))
    .sort(byPriority)
  const parents = new Map<string, string>()
  for (const child of all) {
    const s = m.config.services.find((s) => s.id === child.monitor)
    const parent = all.find(
      (p) =>
        p.customer === child.customer &&
        s?.dependencies.includes(p.monitor) &&
        Math.abs(p.start - child.start) <= policy.correlation,
    )
    if (parent) parents.set(child.id, parent.id)
  }
  // Correlation explains relationships. It cannot lower a child's takeover priority.
  return { all, parents, lead: all[0], roots: all.filter((i) => !parents.has(i.id)) }
}
export function recent(m: Model, p = active(m)) {
  return m.incidents
    .filter(
      (i) =>
        i.closed !== null &&
        p.scope.includes(i.monitor) &&
        m.config.services.some((s) => s.id === i.monitor && s.customer === i.customer),
    )
    .sort((a, b) => b.closed! - a.closed! || b.end! - a.end!)
}
export function wall(m: Model, now: number, p = active(m)) {
  const q = queue(m, p)
  const closed = recent(m, p).find((i) => !i.historical && i.confirmed !== null)
  const mode = q.all.length
    ? 'incident'
    : closed &&
        closed.closed! <= now &&
        now - closed.closed! < p.recovery * 1000 &&
        reliable(m, now) &&
        !p.scope.some((key) => {
          const s = m.config.services.find((v) => v.id === key)
          return s && ['suspect', 'config'].includes(health(m, s, now))
        })
      ? 'recovery'
      : 'patrol'
  return { ...q, closed, mode } as const
}
export function select(m: Model, services: Service[]): Config {
  const config = structuredClone(m.config)
  const first = !config.services.length && config.profiles.length === 1
  const prior = new Map(config.services.map((s) => [s.id, s.customer]))
  config.services = services
  for (const p of config.profiles) {
    // The initial selection populates the very first screen. All later display
    // expansions need an explicit profile edit, including on the active screen.
    p.scope = first
      ? services.map((s) => s.id)
      : p.scope.filter((v) => services.some((s) => s.id === v && prior.get(v) === s.customer))
    p.views = p.views.filter(
      (v) => v.site === '*' || services.some((s) => p.scope.includes(s.id) && s.site === v.site),
    )
    if (!p.views.length) p.views = [{ site: '*', seconds: 8 }]
    if (p.fixed && !p.scope.includes(p.fixed)) delete p.fixed
  }
  return configSchema.parse(config)
}
