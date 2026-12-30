import type { Model } from '../contracts/model.ts'
import { tools, type ToolName, type Reading } from '../contracts/mcp.ts'
import { active, health, queue, reliable } from './engine.ts'

// Consent applies to a particular ordered set. Adding, removing or reordering
// a service must not change the meaning of a number in an existing AI session.
export function displayScope(m: Model) {
  const p = active(m)
  const customers = new Map(m.config.services.map((s) => [s.id, s.customer]))
  return JSON.stringify([p.id, p.scope.map((id) => [id, customers.get(id)])])
}

export function readDisplay(m: Model, name: ToolName, now: number): Reading | null {
  const profile = active(m)
  if (!profile.scope.length || !reliable(m, now) || m.last === null) return null
  const rows = profile.scope.map((id, i) => ({
    service: i + 1,
    source: m.config.services.find((s) => s.id === id),
    observation: m.observations.find((o) => o.id === id),
    stats: m.stats.find((v) => v.id === id),
  }))
  if (rows.some((row) => !row.source)) return null
  const incidents = queue(m, profile).all
  if (incidents.some((i) => rows[profile.scope.indexOf(i.monitor)].source?.customer !== i.customer))
    return null
  const header = { generatedAtMs: now, lastSyncMs: m.last, sharedServices: rows.length }
  if (name === 'nocloop_status')
    return tools[name].output.parse({
      ...header,
      services: rows.map(({ service, source, observation }) => ({
        service,
        state: health(m, source!, now),
        lastSuccessMs: observation?.success ?? null,
      })),
    })
  if (name === 'nocloop_incidents')
    return tools[name].output.parse({
      ...header,
      incidents: incidents.map((i) => ({
        service: profile.scope.indexOf(i.monitor) + 1,
        startedAtMs: i.start,
        priority: i.priority,
        acknowledged: i.ack !== null,
      })),
    })
  return tools[name].output.parse({
    ...header,
    timings: rows.map(({ service, observation, stats }) => ({
      service,
      latencyMs: observation?.latency ?? null,
      windowStartMs: stats?.from ?? null,
      windowEndMs: stats?.to ?? null,
      averageMs: stats?.average ?? null,
      uptimePercent: stats?.pendingUptime ? null : (stats?.uptime ?? null),
    })),
  })
}
