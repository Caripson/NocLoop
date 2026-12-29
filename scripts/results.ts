import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { join } from 'node:path'
type RecordLine = {
  time: string
  kind?: string
  engine?: 'chromium' | 'firefox' | 'webkit'
  browser?: string
  blankMiB?: number
  branded?: boolean
  lowRefresh?: boolean
  cycleAppearance?: boolean
  appearance?: 'dark' | 'light'
  switches?: number
  target?: number | null
  recoveries?: number
  verified?: { episodes: number; reports: number; mismatches: number } | null
  sha?: string
  minute?: number
  ageMs?: number
  failed?: boolean
  firstObservationToFrameMs?: number
  tree?: { cpu: number; rssMiB: number }
  crashes?: number
  issues?: number
  unexpected?: number
  sourceToFrameMs?: number
  monitorToSourceMs?: number
  sourceToConfirmationMs?: number
  confirmationToDOMMs?: number
  domToFrameMs?: number
  confirmationToFrameMs?: number
  sourceToObservationMs?: number
  storage?: number
  vaultBytes?: number
  driftMs?: number
  dom?: number
  connected?: number
  listeners?: number
  peak?: number
  completed?: number
  drawn?: number
  finished?: boolean
  elapsedMs?: number
  heap?: number
  thermal?: string | null
  temperature?: number | null
  piFlags?: number | null
  warning?: boolean
  restart?: number
  mode?: string
  calls?: number
}
function quantile(raw: number[], q: number) {
  const values = raw.filter(Number.isFinite)
  if (!values.length) return null
  const v = values.slice().sort((a, b) => a - b)[Math.max(0, Math.ceil(q * values.length) - 1)]
  return Math.round(v * 100) / 100
}
export function analyze(path: string) {
  const raw = existsSync(path)
    ? readFileSync(path)
    : gunzipSync(readFileSync(path + '.gz'), { maxOutputLength: 16 * 1024 * 1024 })
  const rows: RecordLine[] = raw
    .toString('utf8')
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s))
  const samples = rows.filter((v) => v.minute !== undefined)
  const valid = samples.filter((v) => v.tree != null)
  const steady = valid.filter((s) => s.minute! >= 60)
  const first = steady.filter((v) => v.minute! < 120)
  const last = steady.slice(-60)
  const frames = rows.flatMap((v) => (v.sourceToFrameMs === undefined ? [] : [v.sourceToFrameMs]))
  const timings = (
    field:
      | 'monitorToSourceMs'
      | 'sourceToConfirmationMs'
      | 'confirmationToDOMMs'
      | 'domToFrameMs'
      | 'confirmationToFrameMs',
  ) => rows.flatMap((row) => (Number.isFinite(row[field]) ? [row[field]!] : []))
  const confirmed = timings('confirmationToFrameMs')
  const fromMonitor = rows.flatMap((v) =>
    v.firstObservationToFrameMs === undefined ? [] : [v.firstObservationToFrameMs],
  )
  const observed = rows.flatMap((v) =>
    v.sourceToObservationMs === undefined ? [] : [v.sourceToObservationMs],
  )
  const rss = (a: RecordLine[]) => a.map((v) => v.tree!.rssMiB)
  const begin = quantile(rss(first), 0.5),
    end = quantile(rss(last), 0.5)
  const recent = rows.at(-1)!
  const status = recent.finished ? recent : samples.at(-1)!
  if (!status || !samples.length) throw Error('Run has no complete measurements')
  const failed = rows.some(
    (v) => v.failed || v.crashes || v.issues || v.unexpected || v.verified?.mismatches || (v.peak ?? 0) > 8,
  )
  const restarts = new Set(rows.flatMap((r) => (r.restart === undefined ? [] : [r.restart])))
  const missing = samples.at(-1)!.minute! + 1 - new Set(samples.map((s) => s.minute)).size
  const trend = (field: 'heap' | 'dom' | 'connected' | 'listeners' | 'storage') =>
    [first, last].map((hour) =>
      quantile(
        hour.map((v) => v[field]!),
        0.5,
      ),
    )
  const peak = (f: (s: RecordLine) => number) => quantile(samples.map(f), 1)
  const thermal = samples.filter((s) => s.thermal === 'warning' || s.thermal === 'no-warning')
  const degrees = samples.flatMap((s) => (Number.isFinite(s.temperature) ? [s.temperature!] : []))
  const flags = samples.flatMap((s) => (Number.isInteger(s.piFlags) ? [s.piFlags!] : []))
  const flagged = (bit: number) => flags.filter((mask) => mask & (1 << bit)).length
  return {
    kind: rows[0].kind,
    engine: rows[0].engine ?? 'chromium',
    browser: rows[0].browser,
    blankMiB: rows[0].blankMiB ?? null,
    branded: rows[0].branded ?? false,
    lowRefresh: rows[0].lowRefresh ?? false,
    appearance: rows[0].cycleAppearance
      ? {
          lightSamples: samples.filter((r) => r.appearance === 'light').length,
          darkSamples: samples.filter((r) => r.appearance === 'dark').length,
          switches: status.switches ?? null,
        }
      : null,
    target: rows[0].target ?? null,
    sha: rows[0].sha?.slice(0, 8),
    from: rows[0].time,
    to: recent.time,
    finished: !!recent.finished,
    failed,
    elapsedHours: recent.elapsedMs ? recent.elapsedMs / 3600000 : null,
    minutes: samples.length,
    metrics: valid.length,
    missingMinutes: missing,
    negativeAgeSamples: samples.filter((s) => s.ageMs !== undefined && s.ageMs < 0).length,
    incidents: status.completed,
    recoveries: status.recoveries ?? null,
    verified: status.verified ?? null,
    frames: frames.length,
    measuredConfirmations: confirmed.length,
    p95MonitorToSourceMs: quantile(timings('monitorToSourceMs'), 0.95),
    p95SourceToConfirmationMs: quantile(timings('sourceToConfirmationMs'), 0.95),
    p95ConfirmationToDOMMs: quantile(timings('confirmationToDOMMs'), 0.95),
    p95DOMToFrameMs: quantile(timings('domToFrameMs'), 0.95),
    p95ConfirmationToFrameMs: quantile(confirmed, 0.95),
    maxConfirmationToFrameMs: quantile(confirmed, 1),
    p95FrameMs: quantile(frames, 0.95),
    maxFrameMs: quantile(frames, 1),
    p95MonitorToFrameMs: quantile(fromMonitor, 0.95),
    maxMonitorToFrameMs: quantile(fromMonitor, 1),
    p95ObservedMs: quantile(observed, 0.95),
    maxObservedMs: quantile(observed, 1),
    cpuMedianAfterWarmup: quantile(
      steady.map((v) => v.tree!.cpu),
      0.5,
    ),
    rss95AfterWarmup: quantile(rss(steady), 0.95),
    firstHourMiB: begin,
    lastHourMiB: end,
    rssMedianChangePercent:
      begin && end && steady.length >= 120 ? Math.round((end / begin - 1) * 10000) / 100 : null,
    peakHeapMiB: peak((s) => s.heap! / 1048576),
    peakStorageMiB: peak((s) => s.storage! / 1048576),
    vaultBytesAtReadback: status.vaultBytes ?? null,
    peakDOM: peak((s) => s.dom!),
    peakConnectedNodes: peak((s) => s.connected!),
    peakListeners: peak((s) => s.listeners!),
    maxDriftMs: peak((s) => s.driftMs!),
    maxDriftOutsideRestartsMs: quantile(
      samples.filter((v) => !restarts.has(v.minute!) && !restarts.has(v.minute! - 1)).map((v) => v.driftMs!),
      1,
    ),
    hourlyMedians:
      steady.length < 120
        ? null
        : {
            heapBytes: trend('heap'),
            dom: trend('dom'),
            connected: trend('connected'),
            listeners: trend('listeners'),
            storageBytes: trend('storage'),
          },
    warningMinutes: samples.filter((v) => v.warning).length,
    thermalSamples: thermal.length,
    thermalWarnings: thermal.length ? thermal.filter((v) => v.thermal === 'warning').length : null,
    temperatureSamples: degrees.length,
    maxTemperatureC: quantile(degrees, 1),
    pi: flags.length
      ? {
          samples: flags.length,
          undervoltage: flagged(0),
          frequencyCapped: flagged(1),
          throttled: flagged(2),
          softLimit: flagged(3),
          historyAtFirstSample: (flags[0] >>> 16) & 15,
          historyAtLastSample: (flags.at(-1)! >>> 16) & 15,
        }
      : null,
    restarts: restarts.size,
    calls: status.calls,
    peakCalls: status.peak,
    crashes: status.crashes,
    unexpected: status.unexpected,
    issues: status.issues,
  }
}
if (import.meta.main) {
  const args = process.argv.slice(2)
  let kinds = ['web', 'local']
  if (args[0] === '--mode') {
    const mode = args[1]
    if (mode !== 'web' && mode !== 'local' && mode !== 'both') throw Error('Use --mode web, local or both')
    if (mode !== 'both') kinds = [mode]
    args.splice(0, 2)
  }
  if (!args.length) throw Error('Provide at least one results folder')
  const lines = args.flatMap((folder) => kinds.map((kind) => analyze(join(folder, kind + '.jsonl'))))
  console.log(lines.map((line) => JSON.stringify(line)).join('\n'))
  if (lines.some((line) => line.failed)) process.exitCode = 1
}
