import { createHmac } from 'node:crypto'
import { active, empty } from '../../packages/core/engine.ts'
import type { Model } from '../../packages/contracts/model.ts'
export function screen(m: Model, secret: string, profile = active(m).id): Model {
  const p = m.config.profiles.find((v) => v.id === profile)
  if (!p) return empty()
  const scoped = (value: string) =>
    createHmac('sha256', secret)
      .update(p.id + '|' + value)
      .digest('hex')
      .slice(0, 24)
  const allowed = (key: string) => p.scope.includes(key)
  const safe = empty(p.lang, p.zone)
  const services = m.config.services.filter((s) => allowed(s.id))
  const same = (monitor: string, customer: string) =>
    services.some((v) => v.id === monitor && v.customer === customer)
  const shown = { ...p, name: 'TV', scope: p.scope.map(scoped), id: 'main' }
  if (p.fixed) shown.fixed = scoped(p.fixed)
  safe.config = {
    ...safe.config,
    profiles: [shown],
    services: services.map((s) => ({
      id: scoped(s.id),
      alias: s.alias,
      site: s.site,
      group: '',
      owner: s.owner,
      next: s.next,
      supplier: s.supplier,
      priority: s.priority,
      customer: scoped(s.customer),
      language: p.lang,
      dependencies: s.dependencies.filter(allowed).map(scoped),
      maintenance: s.maintenance ? { ...s.maintenance, reason: '—' } : null,
      contract: '',
      supplierId: '',
      contact: '',
      route: '',
      escalation: '',
      sla: '',
      slo: '',
      window: '',
      approved: false,
    })),
  }
  safe.revision = m.revision
  safe.error = m.error
  safe.retry = m.retry
  safe.optional = m.optional
  safe.last = m.last
  safe.observations = m.observations
    .filter((o) => allowed(o.id))
    .map((o) => ({ ...o, id: scoped(o.id), name: '—' }))
  safe.outages = m.outages
    .filter((i) => allowed(i.monitor))
    .map((i) => ({ ...i, monitor: scoped(i.monitor), id: scoped(i.id) }))
  safe.incidents = m.incidents
    .filter((i) => same(i.monitor, i.customer))
    .map((i) => ({
      ...i,
      id: scoped(i.id),
      monitor: scoped(i.monitor),
      customer: scoped(i.customer),
      previous: null,
    }))
  safe.stats = m.stats.filter((s) => allowed(s.id)).map((s) => ({ ...s, id: scoped(s.id) }))
  safe.samples = m.samples.filter((s) => allowed(s.id)).map((s) => ({ ...s, id: scoped(s.id) }))
  return safe
}
