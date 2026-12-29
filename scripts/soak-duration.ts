export const maxSoakHours = 12

/** Unattended tests are opt-in. A plain invocation covers one short outage and recovery. */
export function soakHours(args: readonly string[]) {
  const flags = args.filter((arg) => arg === '--hours' || arg.startsWith('--hours='))
  if (!flags.length) return args.includes('--transitions') ? 3.65 : 0.1
  if (flags.length !== 1) throw Error('Specify --hours only once')
  const raw = flags[0] === '--hours' ? args[args.indexOf('--hours') + 1] : flags[0].slice(8)
  const hours = Number(raw)
  if (!Number.isFinite(hours) || hours <= 0 || hours > maxSoakHours)
    throw Error('Use a positive --hours value up to ' + maxSoakHours + ' hours')
  return hours
}
