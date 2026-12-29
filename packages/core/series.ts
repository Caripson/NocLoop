import { chartPointLimit, type Stats } from '../contracts/model.ts'

type Point = Stats['points'][number]
export type Reading = [number, number]

function cadence(points: Point[]) {
  const steps = points
    .slice(1)
    .map(([time], i) => time - points[i][0])
    .filter((ms) => ms > 0)
    .sort((a, b) => a - b)
  return steps[Math.floor(steps.length / 2)] ?? 0
}

// Keep all five-minute readings for a day. At higher densities keep actual
// extrema in each time bin, plus the two endpoints. Never interpolate a probe.
export function boundedSeries(input: Point[], from: number, to: number) {
  const sorted = input.slice().sort((a, b) => a[0] - b[0])
  if (sorted.length <= chartPointLimit) return sorted
  // Detect pauses before reducing the resolution. A null is a break in the
  // line only. It never counts as a provider sample or incident.
  const spacing = cadence(sorted)
  const breaks: Point[] = []
  for (let i = 1; i < sorted.length; i++) {
    const [before, left] = sorted[i - 1]
    const [after, right] = sorted[i]
    if (left !== null && right !== null && spacing && after - before > spacing * 1.8)
      breaks.push([Math.floor((before + after) / 2), null])
  }
  // Extremely fragmented series use the same fixed per-bin break budget
  // as explicit nulls. Never let a fragmented response grow stored data.
  if (breaks.length > chartPointLimit / 4) {
    sorted.push(...breaks)
    sorted.sort((a, b) => a[0] - b[0])
    breaks.length = 0
  }
  const bins = Math.floor((chartPointLimit - 2 - breaks.length) / 2)
  const width = (to - from) / bins
  const out: Point[] = [sorted[0]]
  let first = 1
  while (first < sorted.length - 1) {
    const edge = from + (Math.floor((sorted[first][0] - from) / width) + 1) * width
    let low = sorted[first],
      high = low,
      end = first
    for (; end < sorted.length - 1 && (end === first || sorted[end][0] < edge); end++) {
      const point = sorted[end]
      if (point[1] === null) {
        low = point
        high = point
        // Null breaks the trace even when the bin also includes valid values.
        while (end + 1 < sorted.length - 1 && sorted[end + 1][0] < edge) end++
        end++
        break
      }
      if (point[1] < low[1]!) low = point
      if (point[1] > high[1]!) high = point
    }
    out.push(...(low === high ? [low] : low[0] < high[0] ? [low, high] : [high, low]))
    first = end
  }
  out.push(sorted.at(-1)!)
  return breaks.length ? out.concat(breaks).sort((a, b) => a[0] - b[0]) : out
}

// Segment by actual measurement time. Even an old (truncated) saved series
// occupies its real place in the reported window instead of filling the day.
export function trace(stats: Stats, interval: number | null, from = stats.from) {
  const readings: Reading[] = []
  const segments: Reading[][] = []
  const points = stats.points
  const typical = cadence(points)
  const bin =
    (stats.count ?? 0) > chartPointLimit ? (stats.to - stats.from) / Math.floor((chartPointLimit - 2) / 2) : 0
  const gap = bin ? Math.max(bin * 2.05, typical * 2) : (interval ? interval * 1000 : typical) * 1.8
  let segment: Reading[] = []
  let hasGap = false
  for (const [at, value] of points) {
    if (at < from || at > stats.to) continue
    if (value === null) {
      hasGap = true
      segment = []
      continue
    }
    const last = segment.at(-1)
    if (!last || at - last[0] > gap) {
      segment = []
      segments.push(segment)
    }
    const point: Reading = [at, value]
    segment.push(point)
    readings.push(point)
  }
  if (readings.length && gap > 0 && (readings[0][0] - from > gap || stats.to - readings.at(-1)![0] > gap))
    hasGap = true
  return { segments, readings, hasGap: hasGap || segments.length > 1 }
}
