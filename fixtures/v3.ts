import { empty } from '../packages/core/engine.ts'
import { replay, scenarioEvent, start } from './scenario.ts'

// Keep provider timestamps from the demo. Sample each scene in its own quota
// window, so the two live entry points exercise the real adapter and limiter.
export const checkpoints = [0, 12, 18, 25, 35, 65, 130, 150] as const
export const pollingTime = (second: number) => start + second * 10000
export function configuredModel() {
  const m = empty('en')
  m.config = replay(0, 'en').m.config
  for (const service of m.config.services) service.approved = false
  return m
}
const fixture = configuredModel()
export function sample(
  second: number,
  address: string,
  // The process restart drill replays these same events on a real clock.
  timeline?: { origin: number; recovered: number | null },
): { status: number; headers?: Record<string, string>; json?: unknown } {
  const url = new URL(address)
  if (url.origin !== 'https://api.uptimerobot.com') throw Error('Unexpected origin')
  const event = scenarioEvent(fixture, second, 'normal')
  if (event.type === 'failure') return { status: 429, headers: { 'Retry-After': '60' } }
  if (event.type !== 'sync') throw Error('Not a provider observation')
  const events = event.events.map((d) => ({
    id: d.id,
    monitor: { id: d.monitor },
    startedAt: new Date((timeline?.origin ?? start) + (d.start - start)).toISOString(),
    resolvedAt: d.end
      ? new Date((timeline?.recovered ?? start + 150000) + (d.end - start - 150000)).toISOString()
      : null,
    type: 'Downtime',
    status: d.end ? 'Resolved' : 'Open',
    cause: 503,
  }))
  const list = (data: unknown[]) => ({ status: 200, json: { data, nextLink: null } })
  if (url.pathname === '/v3/monitors')
    return list(
      event.monitors.map((o) => ({
        id: o.id,
        friendlyName: o.name,
        interval: o.interval,
        status: o.state,
        url: 'https://example.invalid/PRIVATE-CANARY',
      })),
    )
  if (url.pathname === '/v3/incidents')
    return list(url.searchParams.get('status') === 'open' ? events.filter((d) => !d.resolvedAt) : events)
  if (/^\/v3\/monitors\/\d+\/stats\/(response-time|uptime)$/.test(url.pathname)) return { status: 403 }
  const detail = events.find((d) => url.pathname === '/v3/incidents/' + d.id)
  if (!detail) throw Error('Unexpected path')
  return { status: 200, json: detail }
}
