import { z } from 'zod'

// The desktop process imports just this contract. No config, credentials,
// provider client, vault, free-form text or access to the operator API.
const time = z.int().nonnegative().max(8640000000000000)
const service = z.int().min(1).max(200)
const ms = z.number().nonnegative()
const header = {
  generatedAtMs: time,
  lastSyncMs: time,
  sharedServices: service,
}
export const tools = {
  nocloop_status: {
    title: 'Current service status',
    description:
      'Read health by service number on the shared display. Neutral means the last successful probe is missing or stale. Suspect is unconfirmed. Times are Unix milliseconds.',
    output: z.strictObject({
      ...header,
      services: z
        .array(
          z.strictObject({
            service,
            state: z.enum([
              'up',
              'down',
              'suspect',
              'maintenance',
              'unknown',
              'neutral',
              'paused',
              'starting',
              'config',
            ]),
            lastSuccessMs: time.nullable(),
          }),
        )
        .max(200),
    }),
  },
  nocloop_incidents: {
    title: 'Open incidents',
    description:
      'List confirmed open incidents on the shared display by service number. Priority 1 is highest. Times are Unix milliseconds.',
    output: z.strictObject({
      ...header,
      incidents: z
        .array(
          z.strictObject({
            service,
            startedAtMs: time,
            priority: z.int().min(1).max(4),
            acknowledged: z.boolean(),
          }),
        )
        .max(200),
    }),
  },
  nocloop_response_times: {
    title: 'Response times',
    description:
      'Read response times by service number in milliseconds. Use window timestamps in Unix milliseconds to check the age of historical statistics. Null means no measurement.',
    output: z.strictObject({
      ...header,
      timings: z
        .array(
          z.strictObject({
            service,
            latencyMs: ms.nullable(),
            windowStartMs: time.nullable(),
            windowEndMs: time.nullable(),
            averageMs: ms.nullable(),
            uptimePercent: z.number().min(0).max(100).nullable(),
          }),
        )
        .max(200),
    }),
  },
} as const
export type ToolName = keyof typeof tools
export const toolNames = Object.keys(tools) as ToolName[]
export type Reading = z.infer<(typeof tools)[ToolName]['output']>
export const toolRequest = z.strictObject({ id: z.int().positive(), name: z.enum(toolNames) })
export const annotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
}
export const unavailable =
  'No current reading. Check the NocLoop connection and unlock the sharing tab. Never send credentials to an AI client.'
