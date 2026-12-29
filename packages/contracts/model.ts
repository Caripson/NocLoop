import { z } from 'zod'
import { validLogo, logoLimit } from './logo.ts'
import { languages } from './language.ts'

// Skip Zod's dynamic code probe before the first object schema is created.
// Hosted, companion and offline views all forbid eval in their script policy.
z.config({ jitless: true })

export const id = z.string().regex(/^[A-Za-z0-9_-]{1,96}$/)
export const time = z.int().min(0).max(8640000000000000)
export const label = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u)
export const publicLabel = label.refine(
  (x) => !/(?:@|:\/\/|\?|www\.|\b(?:\d{1,3}\.){3}\d{1,3}\b|[a-z\d]{28,})/i.test(x),
  'Use a public alias',
)
const optionalLabel = z.union([label, z.literal('')])
export const locale = z.enum(languages)
export type Lang = z.infer<typeof locale>
export const zone = z
  .string()
  .max(64)
  .refine((v) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: v })
      return true
    } catch {
      return false
    }
  })
export const severity = z.int().min(1).max(4)
const unique = (values: string[]) => new Set(values).size === values.length
export const serviceLimit = 200
const ids = z.array(id).max(serviceLimit).refine(unique)
export const serviceSchema = z.strictObject({
  id,
  alias: publicLabel,
  site: publicLabel,
  customer: label,
  group: z.union([publicLabel, z.literal('')]),
  priority: severity,
  owner: publicLabel,
  next: publicLabel,
  supplier: publicLabel,
  dependencies: ids,
  sla: optionalLabel,
  slo: optionalLabel,
  window: optionalLabel,
  contract: optionalLabel,
  supplierId: optionalLabel,
  contact: optionalLabel,
  route: optionalLabel,
  escalation: optionalLabel,
  language: locale,
  approved: z.boolean(),
  maintenance: z
    .strictObject({ from: time, to: time, zone, reason: label })
    .refine((m) => m.from < m.to)
    .nullable(),
})
export type Service = z.infer<typeof serviceSchema>
const color = z.string().regex(/^#[0-9a-f]{6}$/i)
export const themeSchema = z.strictObject({
  background: color,
  accent: color,
  title: z.union([publicLabel.max(36), z.literal('')]),
  logo: z.string().max(logoLimit).refine(validLogo).nullable(),
  plate: z.boolean(),
})
export type Theme = z.infer<typeof themeSchema>
export const themeFile = z.strictObject({ version: z.literal(1), theme: themeSchema })
const dwell = z.int().min(5).max(300)
export const profileSchema = z.strictObject({
  id,
  name: label,
  lang: locale,
  zone,
  scope: ids,
  views: z
    .array(z.strictObject({ site: publicLabel, seconds: dwell }))
    .min(1)
    .max(200),
  tour: z.boolean().optional(),
  fixed: id.optional(),
  chartSeconds: dwell.optional(),
  incidentSeconds: dwell.optional(),
  recovery: dwell,
  slow: z.boolean(),
  sound: z.boolean(),
  portrait: z.boolean(),
  theme: themeSchema.optional(),
})
export type Profile = z.infer<typeof profileSchema>
export const configSchema = z
  .strictObject({
    services: z.array(serviceSchema).max(serviceLimit),
    profiles: z.array(profileSchema).min(1).max(24),
    active: id,
    idleMinutes: z.int().min(1).max(720),
    attended: z.boolean(),
    budget: z.int().min(2).max(8),
  })
  .refine(({ services, profiles, active }) => {
    const index = new Map(services.map((s) => [s.id, s]))
    const found = new Set<string>(),
      path = new Set<string>()
    function check(s: Service): boolean {
      if (path.has(s.id)) return false
      if (found.has(s.id)) return true
      path.add(s.id)
      for (const key of s.dependencies) {
        const d = index.get(key)
        if (!d || d.customer !== s.customer || !check(d)) return false
      }
      path.delete(s.id)
      found.add(s.id)
      return true
    }
    return (
      !services.some((s) => s.site === '*') &&
      services.length === index.size &&
      services.every(check) &&
      unique(profiles.map((p) => p.id)) &&
      profiles.some((p) => p.id === active) &&
      profiles.every(
        (p) =>
          p.scope.every((key) => index.has(key)) &&
          (p.fixed === undefined || p.scope.includes(p.fixed)) &&
          p.views.every((v) => v.site === '*' || p.scope.some((key) => index.get(key)?.site === v.site)),
      )
    )
  }, 'Invalid graph or scope')
export type Config = z.infer<typeof configSchema>
export const status = z.enum(['PAUSED', 'STARTED', 'UP', 'LOOKS_DOWN', 'DOWN', 'UNKNOWN'])
export const observation = z.strictObject({
  id,
  name: label,
  state: status,
  stateSeconds: z.int().nonnegative().max(3155760000).optional(),
  observed: time.nullable(),
  success: time.nullable(),
  interval: z.int().positive().max(86400).nullable(),
  latency: z.number().nonnegative().nullable(),
})
export type Observation = z.infer<typeof observation>
export const outage = z.strictObject({
  id,
  monitor: id,
  start: time,
  end: time.nullable(),
  kind: z.enum(['downtime', 'config', 'other', 'unknown']),
})
export type Outage = z.infer<typeof outage>
export const fault = z.enum([
  'cold',
  'network',
  'timeout',
  'partial',
  'rate',
  'auth',
  'format',
  'clock',
  'disk',
  'offline',
  'server',
  'conflict',
  'gap',
])
export type Fault = z.infer<typeof fault>
const entry = z.strictObject({
  at: time,
  by: label,
  note: label,
  action: z.enum(['ack', 'snooze', 'maintenance', 'mapping', 'delete']),
  target: id,
  until: time.nullable(),
})
export type Entry = z.infer<typeof entry>
export const episode = z.strictObject({
  id,
  monitor: id,
  start: time,
  seen: time,
  confirmed: time.nullable(),
  end: time.nullable(),
  closed: time.nullable(),
  success: time.nullable(),
  priority: severity,
  ack: time.nullable(),
  snooze: time.nullable(),
  historical: z.boolean(),
  previous: id.nullable(),
  customer: label,
})
export type Episode = z.infer<typeof episode>
export const audience = z.enum(['operator', 'staff', 'customer', 'supplier'])
export type Audience = z.infer<typeof audience>
const packetTiming = z.strictObject({
  fetched: time,
  seen: time,
  acknowledged: time.nullable(),
  snoozedUntil: time.nullable(),
  window: z.strictObject({ from: time, to: time }).nullable(),
})
export const packet = z.strictObject({
  key: id,
  monitor: id,
  customer: label,
  phase: z.enum(['open', 'resolved']),
  alias: publicLabel,
  owner: publicLabel,
  next: publicLabel,
  supplier: publicLabel,
  priority: severity,
  created: time,
  start: time,
  end: time.nullable(),
  success: time.nullable(),
  confirmed: time.nullable(),
  timing: packetTiming.optional(),
  latency: z.array(z.number().nonnegative().nullable()).max(24),
  approved: z.boolean(),
  language: locale,
  zone,
})
export type Packet = z.infer<typeof packet>
export const chartPointLimit = 320
export const statsSchema = z.strictObject({
  id,
  from: time,
  to: time,
  uptime: z.number().min(0).max(100).nullable(),
  average: z.number().nonnegative().nullable(),
  points: z.array(z.tuple([time, z.number().nonnegative().nullable()])).max(chartPointLimit),
  min: z.number().nonnegative().nullable().optional(),
  max: z.number().nonnegative().nullable().optional(),
  count: z.int().nonnegative().optional(),
  downtime: z.number().nonnegative().nullable().optional(),
  incidents: z.int().nonnegative().nullable().optional(),
  pendingUptime: z.boolean().optional(),
})
export type Stats = z.infer<typeof statsSchema>
export const modelSchema = z.strictObject({
  version: z.literal(1),
  revision: time,
  config: configSchema,
  last: time.nullable(),
  attempt: time.nullable(),
  error: fault.nullable(),
  observations: z.array(observation).max(5000),
  outages: z.array(outage).max(5000),
  incidents: z.array(episode).max(10000),
  audit: z.array(entry).max(2000),
  reports: z.array(packet).max(20000),
  stats: z.array(statsSchema).max(serviceLimit),
  samples: z
    .array(z.strictObject({ id, values: z.array(z.number().nonnegative().nullable()).max(24) }))
    .max(serviceLimit),
  retry: time.nullable(),
  remaining: z.int().min(0).max(8),
  optional: fault.nullable(),
  historyAt: time.nullable(),
})
export type Model = z.infer<typeof modelSchema>
export const command = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('theme'),
    target: id,
    theme: themeSchema.nullable(),
    by: label,
    note: label,
  }),
  z.strictObject({ type: z.literal('configure'), config: configSchema, by: label, note: label }),
  z.strictObject({ type: z.enum(['ack', 'snooze', 'delete']), target: id, by: label, note: label }),
])
export type Command = z.infer<typeof command>
export interface Context {
  signal: AbortSignal
  deadline: number
}
export interface Page<T> {
  data: T[]
  cursor: string | null
  complete: boolean
  received: number
}
export type Query = { status: 'open' } | { after: number }
export interface MonitoringProviderV1 {
  capabilities: { version: 1; incidents: boolean; stats: boolean }
  listMonitors(cursor: string | null, ctx: Context): Promise<Page<Observation>>
  listIncidents(query: Query, cursor: string | null, ctx: Context): Promise<Page<Outage>>
  getIncident?(known: Outage, ctx: Context): Promise<Outage>
  readStats?(query: { id: string; from: number; to: number }, ctx: Context): Promise<Stats>
  readResponse?(query: { id: string; from: number; to: number }, ctx: Context): Promise<Stats>
  readUptime?(
    query: { id: string; from: number; to: number },
    ctx: Context,
  ): Promise<Pick<Stats, 'uptime' | 'downtime' | 'incidents'>>
}
export type Receipt = { state: 'disabled' | 'accepted' | 'rejected' | 'uncertain'; at: number }
export interface NotificationChannelV1 {
  capabilities: { version: 1; enabled: boolean }
  validate(): boolean
  preview(message: string): string
  test(): Promise<Receipt>
  send(message: string): Promise<Receipt>
}
