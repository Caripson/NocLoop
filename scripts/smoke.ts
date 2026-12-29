import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { UptimeRobot, quota, category } from '../packages/core/provider.ts'
import type { Outage, Observation } from '../packages/contracts/model.ts'

const key = () => {
  const env = parseEnv(readFileSync('.env', 'utf8'))
  const token = env.UPTIMEROBOT_READ_ONLY_KEY?.trim()
  if (!token || token === env['main-key']?.trim()) throw Error('Missing distinct read-only key')
  return token
}
const safeEnum = (s: unknown, values: string[]) =>
  typeof s === 'string' && values.includes(s.toUpperCase()) ? s.toUpperCase() : s === null ? 'null' : typeof s
const type = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v)
async function main() {
  if (!process.argv.includes('--approved')) throw Error()
  const token = key()
  const http: typeof fetch = async (input, init) => {
    const before = performance.now()
    const u = new URL(String(input))
    const res = await fetch(input, init)
    const info: Record<string, unknown> = {
      route: u.pathname.replace(/(monitors|incidents)\/[^/]+/, '$1/{id}'),
      status: res.status,
      ms: Math.round(performance.now() - before),
    }
    for (const k of ['x-ratelimit-limit', 'x-ratelimit-remaining', 'x-ratelimit-reset', 'retry-after']) {
      const value = res.headers.get(k)
      if (value && /^\d+$/.test(value)) info[k] = Number(value)
    }
    if (res.ok && Number(res.headers.get('content-length')) < 4000000) {
      const obj = await res.clone().json()
      const rows = Array.isArray(obj?.data) ? obj.data : [obj]
      info.nextLink = type(obj.nextLink)
      info.hasRows = rows.length > 0
      if (rows.length) {
        const fields = [
          'id',
          'friendlyName',
          'interval',
          'status',
          'type',
          'cause',
          'monitor',
          'startedAt',
          'resolvedAt',
          'duration',
          'lastSuccessAt',
          'lastCheckAt',
          'lastSuccessfulCheck',
          'lastResponseTime',
          'data_points',
          'uptime',
          'summary',
          'time_series',
        ]
        info.types = Object.fromEntries(
          fields
            .filter((k) => rows.some((r: Record<string, unknown>) => k in r))
            .map((k) => [k, [...new Set(rows.map((r: Record<string, unknown>) => type(r[k])))]]),
        )
        info.states = [
          ...new Set(
            rows.map((r: Record<string, unknown>) =>
              safeEnum(r.status, [
                'UP',
                'DOWN',
                'PAUSED',
                'STARTED',
                'LOOKS_DOWN',
                'OPEN',
                'ONGOING',
                'CLOSED',
                'RESOLVED',
              ]),
            ),
          ),
        ]
        if (u.pathname.includes('incidents')) {
          info.kinds = [
            ...new Set(
              rows.map((r: Record<string, unknown>) =>
                safeEnum(r.type, ['DOWNTIME', 'SLOWRESPONSE', 'VISUALCHANGE']),
              ),
            ),
          ]
          info.iso = rows.every(
            (r: Record<string, unknown>) =>
              typeof r.startedAt === 'string' && Number.isFinite(Date.parse(r.startedAt)),
          )
          info.httpCause = rows.some(
            (r: Record<string, unknown>) => typeof r.cause === 'number' && r.cause >= 400 && r.cause <= 599,
          )
        }
      }
    }
    console.log(JSON.stringify(info))
    return res
  }
  const api = new UptimeRobot(token, quota(), http)
  const now = Date.now(),
    ctx = { deadline: now + 45000, signal: AbortSignal.timeout(45000) }
  let first: Observation | undefined, known: Outage | undefined
  const attempt = async (fn: () => Promise<void>) => {
    if (api.remaining() <= 1) return
    try {
      await fn()
    } catch (err) {
      console.log('unverified', category(err))
      process.exitCode = 1
    }
  }
  await attempt(async () => {
    first = (await api.listMonitors(null, ctx)).data[0]
  })
  await attempt(async () => {
    known = (await api.listIncidents({ status: 'open' }, null, ctx)).data[0]
  })
  await attempt(async () => {
    const page = await api.listIncidents({ after: now - 85 * 86400000 }, null, ctx)
    known ??= page.data[0]
  })
  if (known)
    await attempt(async () => {
      await api.getIncident(known!, ctx)
    })
  if (first && api.remaining() >= 3)
    await attempt(async () => {
      await api.readStats({ id: first!.id, from: now - 86400000, to: now }, ctx)
    })
}
main().catch(() => {
  console.error('Read-only test unavailable. Check approval, file and credential.')
  process.exitCode = 1
})
