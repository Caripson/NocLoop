import type { Model, MonitoringProviderV1, Observation, Outage, Page, Stats } from '../contracts/model.ts'
import { active, defaults, reduce, type Sync } from './engine.ts'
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
  private responseBlocked = false
  private uptimeBlocked = false
  private historyBlocked = false
  private firstHistory = true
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
    let operation: 'history' | 'response' | 'uptime' = 'history'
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
      // Share one cache and one sliding budget across every display. Finish
      // outstanding uptime reads using the exact window of the response trace.
      // On a fresh four-service wall, load all four traces before summaries.
      const profile = active(m)
      const cache = new Map(next.stats.map((s) => [s.id, s]))
      const rank = (id: string) => (id === profile.fixed ? 0 : profile.scope.includes(id) ? 1 : 2)
      const ordered = m.config.services
        .map((s) => s.id)
        .sort((a, b) => (cache.get(a)?.to ?? 0) - (cache.get(b)?.to ?? 0) || rank(a) - rank(b))
      const spare = (cost = 1) =>
        !signal.aborted && this.remaining() > cost && ctx.deadline - this.clock() > 8000
      const save = (stats: Stats) => {
        cache.set(stats.id, stats)
        next = {
          ...next,
          revision: next.revision + 1,
          stats: [...cache.values()],
          optional: this.historyBlocked || this.responseBlocked || this.uptimeBlocked ? 'auth' : null,
        }
      }
      const split = this.api.readResponse && this.api.readUptime
      const finish = async () => {
        if (!this.api.readUptime || this.uptimeBlocked) return
        operation = 'uptime'
        for (const row of cache.values()) {
          if (!row.pendingUptime || row.to > now || now - row.to >= 900000) continue
          if (!spare()) break
          const uptime = await this.api.readUptime({ id: row.id, from: row.from, to: row.to }, ctx)
          save({ ...row, ...uptime, pendingUptime: false })
        }
      }
      await finish()
      let loaded = 0
      for (const id of ordered) {
        const row = cache.get(id)
        if (row && row.to <= now && now - row.to < 300000) continue
        if (!spare() || loaded >= 4) break
        const q = { id, from: now - 86400000, to: now }
        operation = 'response'
        if (split && this.api.readResponse && !this.responseBlocked) {
          // During a refresh keep a complete window visible until its
          // replacement is ready. Low budgets can still warm up in two cycles.
          const paired =
            !!row && row.uptime != null && !this.uptimeBlocked && this.api.readUptime && m.config.budget >= 5
          if (paired && !spare(2)) break
          const response = await this.api.readResponse(q, ctx)
          if (paired && this.api.readUptime) {
            if (!spare()) break
            operation = 'uptime'
            save({ ...response, ...(await this.api.readUptime(q, ctx)), pendingUptime: false })
          } else save({ ...response, pendingUptime: !this.uptimeBlocked })
        } else if (this.responseBlocked && !this.uptimeBlocked && this.api.readUptime) {
          operation = 'uptime'
          save({ ...q, average: null, points: [], ...(await this.api.readUptime(q, ctx)) })
        } else if (!split && !this.responseBlocked && this.api.readStats && spare(2)) {
          save(await this.api.readStats(q, ctx))
        } else break
        loaded++
      }
      if (loaded) await finish()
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
        if (operation === 'response') this.responseBlocked = true
        else if (operation === 'uptime') this.uptimeBlocked = true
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
