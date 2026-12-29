import type { Model, MonitoringProviderV1, Observation, Outage, Page, Stats } from '../contracts/model.ts'
import { defaults, reduce, type Sync } from './engine.ts'
import { AccountDenied, SourceError, category } from './provider.ts'

class Pages<T extends { id: string }> {
  cursor: string | null = null
  done = false
  seen = new Set<string>()
  items = new Map<string, T>()
  add(page: Page<T>) {
    for (const item of page.data) {
      const prior = this.items.get(item.id)
      if (prior && JSON.stringify(item) !== JSON.stringify(prior)) throw new SourceError('conflict')
      this.items.set(item.id, item)
    }
    if (this.items.size > 5000 || this.seen.size >= 100) throw new SourceError('partial')
    if (page.cursor === null) {
      if (!page.complete) throw new SourceError('partial')
      this.done = true
    } else {
      if (this.seen.has(page.cursor)) throw new SourceError('format')
      this.cursor = page.cursor
      this.seen.add(this.cursor)
    }
  }
  values() {
    return [...this.items.values()]
  }
}
function batch(at: number) {
  return {
    at,
    monitors: new Pages<Observation>(),
    incidents: new Pages<Outage>(),
    turn: 0,
    details: new Map<string, Outage>(),
  }
}
export class Scheduler {
  private pending?: ReturnType<typeof batch>
  // A mass recovery can require more detail calls than fit in a fresh list window.
  // Keep only matched, explicit resolutions for this account, never old status lists.
  private resolutions = new Map<string, { event: Outage; at: number }>()
  private backfill?: { after: number; at: number; pages: Pages<Outage> }
  private busy = false
  private failures = 0
  private statsBlocked = false
  private historyBlocked = false
  private firstHistory = true
  private chart = 0
  due = 0
  constructor(
    private api: MonitoringProviderV1,
    private remaining: () => number,
    private clock = Date.now,
    private jitter = Math.random,
  ) {}
  async poll(m: Model, signal: AbortSignal, force = false): Promise<Model> {
    const at = this.clock()
    if (this.busy || (!force && at < this.due) || signal.aborted) return m
    this.busy = true
    const ctx = { signal, deadline: at + 45000 }
    try {
      if (!this.pending || at - this.pending.at >= 120000 || at < this.pending.at) this.pending = batch(at)
      const b = this.pending
      while (!b.monitors.done || !b.incidents.done) {
        if (!b.monitors.done && (b.incidents.done || b.turn++ % 2 === 0))
          b.monitors.add(await this.api.listMonitors(b.monitors.cursor, ctx))
        else b.incidents.add(await this.api.listIncidents({ status: 'open' }, b.incidents.cursor, ctx))
      }
      if (b.incidents.values().some((d) => d.end !== null)) throw new SourceError('conflict')
      for (const [id, saved] of this.resolutions) {
        if (b.incidents.items.has(id) || at < saved.at || at - saved.at >= 3600000)
          this.resolutions.delete(id)
      }
      for (const i of m.incidents) {
        if (i.end !== null || b.incidents.items.has(i.id) || b.details.has(i.id)) continue
        const saved = this.resolutions.get(i.id)
        if (saved && saved.event.monitor === i.monitor && saved.event.start === i.start) {
          b.details.set(i.id, saved.event)
          continue
        }
        if (!this.api.getIncident) throw new SourceError('partial')
        const d = await this.api.getIncident(
          { id: i.id, monitor: i.monitor, start: i.start, end: null, kind: 'downtime' },
          ctx,
        )
        if (
          !d.end ||
          d.id !== i.id ||
          d.monitor !== i.monitor ||
          d.start !== i.start ||
          d.kind !== 'downtime' ||
          d.end <= i.start ||
          d.end > this.clock()
        )
          throw new SourceError('conflict')
        this.resolutions.set(i.id, { event: d, at: this.clock() })
        b.details.set(i.id, d)
      }
      const events = [...b.incidents.values(), ...b.details.values()]
      const now = this.clock()
      if (now - b.at >= 135000 || now < b.at) throw new SourceError('clock')
      const e: Sync = { type: 'sync', at: now, events, monitors: b.monitors.values() }
      this.pending = undefined
      const current = reduce(m, e, defaults, now).next
      if (current.error) throw new SourceError(current.error)
      this.resolutions.clear()
      this.failures = 0
      this.due = Math.max(at + 60000, now + 1000)
      current.remaining = this.remaining()
      return current
    } catch (err) {
      const error = category(err)
      if (error !== 'rate') this.pending = undefined
      if (error === 'conflict' || error === 'clock' || error === 'auth') this.resolutions.clear()
      const now = this.clock()
      const backoff =
        Math.min(300000, 5000 * 2 ** Math.min(6, this.failures++)) + Math.floor(1000 * this.jitter())
      this.due =
        error === 'auth' ? Infinity : err instanceof SourceError && err.until ? err.until : now + backoff
      const state = reduce(
        m,
        { type: 'failure', error, retry: Number.isFinite(this.due) ? this.due : undefined },
        defaults,
        now,
      ).next
      state.remaining = this.remaining()
      return state
    } finally {
      this.busy = false
    }
  }
  // Optional reads run only after the critical transition is durable and visible.
  async enrich(m: Model, signal: AbortSignal) {
    const now = this.clock()
    if (
      this.busy ||
      signal.aborted ||
      m.error ||
      !m.config.services.length ||
      this.remaining() < 1 ||
      this.due - now < 18000
    )
      return m
    this.busy = true
    let next = m
    const ctx = { signal, deadline: Math.min(this.due - 2000, now + 24000) }
    let operation: 'history' | 'stats' = 'history'
    try {
      if (
        !this.historyBlocked &&
        (this.firstHistory || m.historyAt === null || now - m.historyAt >= 900000)
      ) {
        const h = (this.backfill ??= {
          after: Math.max(now - 86400000, (m.historyAt ?? now - 3600000) - 300000),
          at: now,
          pages: new Pages<Outage>(),
        })
        while (!h.pages.done && this.remaining() > 0)
          h.pages.add(await this.api.listIncidents({ after: h.after }, h.pages.cursor, ctx))
        if (!h.pages.done) throw new SourceError('partial')
        const known = new Set([...m.incidents, ...m.outages].map((i) => i.id))
        const historical = h.pages
          .values()
          .filter((d) => d.end !== null && d.end <= m.last! && !known.has(d.id))
        this.backfill = undefined
        next = reduce(
          m,
          { type: 'sync', at: m.last!, monitors: m.observations, events: m.outages, historical },
          defaults,
          now,
        ).next
        if (next.error) throw new SourceError(next.error)
        next.historyAt = h.at
        next.optional = null
        this.firstHistory = false
      }
      operation = 'stats'
      if (
        !this.statsBlocked &&
        this.api.readStats &&
        this.remaining() >= 2 &&
        ctx.deadline - this.clock() > 8000
      ) {
        const service = m.config.services[this.chart++ % m.config.services.length]
        const to = Math.floor(now / 900000) * 900000
        if (!m.stats.some((v) => v.id === service.id && v.to === to)) {
          const stats: Stats = await this.api.readStats({ id: service.id, from: to - 86400000, to }, ctx)
          next = {
            ...next,
            revision: next.revision + 1,
            stats: [
              ...m.stats.filter((v) => v.id !== stats.id && m.config.services.some((s) => s.id === v.id)),
              stats,
            ],
          }
        }
      }
    } catch (err) {
      const error = category(err)
      if (err instanceof AccountDenied) {
        this.due = Infinity
        this.backfill = undefined
        next = reduce(next, { type: 'failure', error }, defaults, this.clock()).next
        next.remaining = 0
        return next
      }
      if (error === 'auth') {
        if (operation === 'stats') this.statsBlocked = true
        else this.historyBlocked = true
      }
      if (err instanceof SourceError && err.until) this.due = Math.max(this.due, err.until)
      if (operation === 'history' && error !== 'partial' && error !== 'rate') this.backfill = undefined
      next = { ...next, revision: next.revision + 1, optional: error }
    } finally {
      this.busy = false
    }
    if (next !== m) next.remaining = this.remaining()
    return next
  }
}
