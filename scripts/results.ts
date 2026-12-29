import { readFileSync } from 'node:fs'
import { join } from 'node:path'
type RecordLine = {
  time: string
  kind?: string
  sha?: string
  minute?: number
  tree?: { cpu: number; rssMiB: number }
  crashes?: number
  issues?: number
  unexpected?: number
  sourceToFrameMs?: number
  sourceToObservationMs?: number
  storage?: number
  driftMs?: number
  dom?: number
  listeners?: number
  peak?: number
  completed?: number
  drawn?: number
  finished?: boolean
  elapsedMs?: number
  heap?: number
  thermal?: string
  warning?: boolean
  restart?: number
  mode?: string
  calls?: number
}
function quantile(values: number[], q: number) {
  if (!values.length) return null
  const v = values.slice().sort((a, b) => a - b)[Math.max(0, Math.ceil(q * values.length) - 1)]
  return Math.round(v * 100) / 100
}
function analyze(path: string) {
  const rows: RecordLine[] = readFileSync(path, 'utf8')
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s))
  const samples = rows.filter((v) => v.minute !== undefined)
  const valid = samples.filter((v) => v.tree != null)
  const steady = valid.filter((s) => s.minute! >= 60)
  const first = steady.filter((v) => v.minute! < 120)
  const last = steady.slice(-60)
  const frames = rows.flatMap((v) => (v.sourceToFrameMs === undefined ? [] : [v.sourceToFrameMs]))
  const observed = rows.flatMap((v) =>
    v.sourceToObservationMs === undefined ? [] : [v.sourceToObservationMs],
  )
  const rss = (a: RecordLine[]) => a.map((v) => v.tree!.rssMiB)
  const begin = quantile(rss(first), 0.5),
    end = quantile(rss(last), 0.5)
  const recent = rows.at(-1)!
  const status = recent.finished ? recent : samples.at(-1)!
  const peak = (f: (s: RecordLine) => number) => quantile(samples.map(f), 1)
  return {
    kind: rows[0].kind,
    sha: rows[0].sha?.slice(0, 8),
    from: rows[0].time,
    to: recent.time,
    finished: !!recent.finished,
    elapsedHours: recent.elapsedMs ? recent.elapsedMs / 3600000 : null,
    minutes: samples.length,
    metrics: valid.length,
    incidents: status.completed,
    frames: frames.length,
    p95FrameMs: quantile(frames, 0.95),
    maxFrameMs: quantile(frames, 1),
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
    peakDOM: peak((s) => s.dom!),
    peakListeners: peak((s) => s.listeners!),
    maxDriftMs: peak((s) => s.driftMs!),
    warningMinutes: samples.filter((v) => v.warning).length,
    thermalWarnings: samples.filter((v) => v.thermal === 'warning').length,
    restarts: rows.filter((v) => v.restart !== undefined).length,
    calls: status.calls,
    peakCalls: status.peak,
    crashes: status.crashes,
    unexpected: status.unexpected,
    issues: status.issues,
  }
}
for (const folder of process.argv.slice(2))
  for (const kind of ['web', 'local']) console.log(JSON.stringify(analyze(join(folder, kind + '.jsonl'))))
