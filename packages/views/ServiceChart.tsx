import { useId, useMemo, useState } from 'preact/hooks'
import { Activity, ArrowLeft, Clock3, Info, Layers } from 'lucide-preact'
import type { ComponentChildren } from 'preact'
import type { Model, Service, Stats } from '../contracts/model.ts'
import { active, type Health } from '../core/engine.ts'
import { trace, type Reading } from '../core/series.ts'
import { stamp, tx } from './format.ts'
import './chart.css'

type T = ReturnType<typeof tx>
export function span(seconds: number | undefined, t: T) {
  if (seconds === undefined) return '—'
  const value = Math.floor(seconds)
  const days = Math.floor(value / 86400),
    hours = Math.floor(value / 3600) % 24,
    mins = Math.floor(value / 60) % 60
  if (days) return days + ' ' + t('wall.dayAbbr') + (hours ? ' ' + hours + ' h' : '')
  if (hours) return hours + ' h' + (mins ? ' ' + mins + ' min' : '')
  if (mins) return mins + ' min' + (value % 60 ? ' ' + (value % 60) + ' s' : '')
  return value + ' s'
}
export function percentage(n?: number | null) {
  if (n == null) return '—'
  if (n > 99.99 && n < 100) return '>99.99%'
  if (n > 0 && n < 0.01) return '<0.01%'
  return n.toFixed(2) + '%'
}
const ms = (n?: number | null) => (n == null ? '—' : Math.round(n) + ' ms')
function shape(stats: Stats, interval: number | null, hours: number) {
  const from = Math.max(stats.from, stats.to - hours * 3600000)
  const { segments, readings, hasGap } = trace(stats, interval, from)
  const max = Math.max(1, ...readings.map(([, v]) => v))
  const step = Math.pow(10, Math.floor(Math.log10(max)) - 1)
  const top = Math.max(2, Math.ceil(max / (step * 2)) * step * 2)
  const x = (t: number) => (1000 * (t - from)) / Math.max(1, stats.to - from)
  const y = (value: number) => 140 - 134 * (value / top)
  const xy = ([at, value]: Reading) => x(at).toFixed(2) + ' ' + y(value).toFixed(2)
  const lines = segments.filter((s) => s.length > 1).map((s) => 'M' + s.map(xy).join('L'))
  const fill = segments
    .filter((s) => s.length > 1)
    .map((s, i) => lines[i] + 'V140H' + x(s[0][0]).toFixed(2) + 'Z')
    .join('')
  const dots = segments.filter((s) => s.length === 1).map((s) => 'M' + xy(s[0]) + 'l0.1 0')
  return { line: [...lines, ...dots].join(''), fill, readings, top, x, y, from, hasGap }
}

export function MiniChart({ stats, interval }: { stats: Stats; interval: number | null }) {
  const graph = useMemo(() => shape(stats, interval, 24), [stats, interval])
  return graph.line ? (
    <svg class="latency-mini" viewBox="0 0 1000 140" preserveAspectRatio="none" aria-hidden="true">
      <path d={graph.fill} fill="currentColor" opacity=".12" />
      <path
        d={graph.line}
        vector-effect="non-scaling-stroke"
        fill="none"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  ) : (
    <span>—</span>
  )
}

function Plot({
  stats,
  interval,
  zone,
  t,
  hold,
}: {
  stats: Stats
  interval: number | null
  zone: string
  t: T
  hold: () => void
}) {
  const id = useId()
  const [hours, show] = useState(24)
  const [selection, pick] = useState<number>()
  const graph = useMemo(() => shape(stats, interval, hours), [stats, interval, hours])
  const { readings, top, from } = graph
  const index = Math.min(selection ?? readings.length - 1, readings.length - 1)
  const selected = readings[index]
  const readout = selected ? stamp(selected[0], zone) + ' · ' + ms(selected[1]) : ''
  function inspect(clientX: number, rect: DOMRect) {
    const time = from + ((stats.to - from) * (clientX - rect.left)) / rect.width
    let nearest = 0
    for (let i = 1; i < readings.length; i++)
      if (Math.abs(readings[i][0] - time) < Math.abs(readings[nearest][0] - time)) nearest = i
    pick(nearest)
  }
  return (
    <section class="plot" aria-label={t('wall.responseTime')}>
      <div class="plot-heading">
        <strong>
          <Activity />
          {t('wall.responseTime')}
        </strong>
        {selected && <span class="readout">{readout}</span>}
        <div role="group" aria-label={t('wall.graphPeriod')}>
          {[1, 6, 24].map((h) => (
            <button
              type="button"
              aria-pressed={hours === h}
              onClick={() => {
                hold()
                show(h)
                pick(undefined)
              }}
            >
              {h} h
            </button>
          ))}
        </div>
      </div>
      {!selected ? (
        <div class="no-samples">{t('wall.noReadings')}</div>
      ) : (
        <>
          <div class="plot-area">
            <div class="y-axis" aria-hidden="true">
              <span>{Math.round(top)} ms</span>
              <span>{Math.round(top / 2)}</span>
              <span>0</span>
            </div>
            <div
              class="plot-drawing"
              role="slider"
              tabIndex={0}
              aria-label={t('wall.chartReadout')}
              aria-describedby={graph.hasGap ? id + '-gap' : undefined}
              aria-valuemin={0}
              aria-valuemax={readings.length - 1}
              aria-valuenow={index}
              aria-valuetext={readout}
              onPointerMove={(e) => inspect(e.clientX, e.currentTarget.getBoundingClientRect())}
              onPointerDown={(e) => {
                hold()
                inspect(e.clientX, e.currentTarget.getBoundingClientRect())
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') pick(undefined)
              }}
              onKeyDown={(e) => {
                const next = (
                  {
                    ArrowRight: index + 1,
                    ArrowUp: index + 1,
                    ArrowLeft: index - 1,
                    ArrowDown: index - 1,
                    Home: 0,
                    End: readings.length - 1,
                  } as Record<string, number>
                )[e.key]
                if (typeof next !== 'number') return
                e.preventDefault()
                e.stopPropagation()
                hold()
                pick(Math.max(0, Math.min(next, readings.length - 1)))
              }}
            >
              <svg viewBox="0 0 1000 140" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stop-color="currentColor" stop-opacity=".26" />
                    <stop offset="100%" stop-color="currentColor" stop-opacity=".025" />
                  </linearGradient>
                </defs>
                <path
                  d="M0 0H1000 M0 70H1000 M0 140H1000"
                  class="grid-line"
                  vector-effect="non-scaling-stroke"
                />
                <path d={graph.fill} fill={'url(#' + id + ')'} />
                <path
                  class="data-line"
                  d={graph.line}
                  vector-effect="non-scaling-stroke"
                  fill="none"
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
              <span class="probe-marker" aria-hidden="true" style={{ left: graph.x(selected[0]) / 10 + '%' }}>
                <i style={{ top: graph.y(selected[1]) / 1.4 + '%' }} />
              </span>
              <div class="x-axis" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((n) => (
                  <span>{stamp(from + (n * (stats.to - from)) / 4, zone).slice(0, 5)}</span>
                ))}
              </div>
            </div>
          </div>
          {graph.hasGap && (
            <div class="sampling-note" id={id + '-gap'}>
              <Info aria-hidden="true" />
              {t('wall.samplingGap')}
            </div>
          )}
        </>
      )}
    </section>
  )
}

type DetailProps = {
  m: Model
  now: number
  service: Service
  zone: string
  health: Health
  status: ComponentChildren
  hold: () => void
  back?: () => void
  after: ComponentChildren
}
export function ServiceChart({ m, now, service: s, zone, health, status, hold, back, after }: DetailProps) {
  const t = tx(active(m).lang)
  const o = m.observations.find((row) => row.id === s.id)
  const stats = m.stats.find((row) => row.id === s.id && row.from < row.to && row.to <= now)
  const latest = stats?.points.findLast((p) => p[1] !== null)
  const up = health === 'up' || health === 'neutral'
  const stale = stats && now - stats.to > 900000
  const low = m.config.budget < 4
  const pending = (!stats || stats.pendingUptime) && !m.optional && !m.error && !low
  const reason = low ? t('wall.statsBudget') : pending ? t('wall.statsPending') : t('wall.statsUnavailable')
  const lastSuccess = o?.success == null ? t('wall.unknown') : stamp(o.success, zone)
  return (
    <div class="service-detail">
      <div class="detail-title">
        <div>
          <div class="location">
            {back && (
              <button type="button" onClick={back} aria-label={t('wall.return')} title={t('wall.return')}>
                <ArrowLeft />
              </button>
            )}
            <Layers />
            {s.site}
            {s.group && ' / ' + s.group}
          </div>
          <h1>{s.alias}</h1>
        </div>
        <div class={'detail-status ' + health}>
          <strong class="state">{status}</strong>
          {up && o?.stateSeconds != null && (
            <span>
              {t('wall.upFor')} {span(o.stateSeconds, t)}
            </span>
          )}
          {o?.interval != null && (
            <span>
              <Clock3 />
              {t('wall.interval')} {span(o.interval, t)}
            </span>
          )}
        </div>
      </div>
      <dl class="detail-stats">
        <div>
          <dt>{t('wall.latestSample')}</dt>
          <dd>
            <b>{ms(latest?.[1])}</b>
            {latest && (
              <small>
                {stamp(latest[0], zone, now - latest[0] >= 86400000)} {zone}
              </small>
            )}
          </dd>
        </div>
        <div>
          <dt>{t('wall.avg24H')}</dt>
          <dd>
            <b>{ms(stats?.average)}</b>
            {stats?.min != null && stats.max != null && (
              <small>
                {Math.round(stats.min)} – {ms(stats.max)}
              </small>
            )}
          </dd>
        </div>
        <div>
          <dt>{t('wall.uptime24')}</dt>
          <dd>
            <b>{stats?.uptime == null && pending ? '…' : percentage(stats?.uptime)}</b>
            {pending ? (
              <small>{t('wall.waiting')}</small>
            ) : (
              stats && (
                <small class={stale ? 'old-series' : ''}>
                  {stale ? t('wall.cached') : t('wall.timeThrough')} {stamp(stats.to, zone, !!stale)}
                </small>
              )
            )}
          </dd>
        </div>
        <div>
          <dt>{t('wall.downtime24')}</dt>
          <dd>
            <b>{stats?.downtime == null && pending ? '…' : span(stats?.downtime ?? undefined, t)}</b>
            {stats?.incidents != null && (
              <small>
                {t('wall.incidentCount')} · {stats.incidents}
              </small>
            )}
          </dd>
        </div>
      </dl>
      {stats?.points.length ? (
        <Plot stats={stats} interval={o?.interval ?? null} zone={zone} t={t} hold={hold} />
      ) : (
        <div class="no-samples">
          <Info />
          {stats ? t('wall.noReadings') : reason}
        </div>
      )}
      <div class="past detail-context">
        <span title={o?.success == null ? t('wall.missingProbe') : new Date(o.success).toISOString()}>
          <Info />
          {t('wall.lastOK')} · {lastSuccess}
        </span>
        {stats?.count != null && (
          <span>
            {t('wall.responseTime')} · {stats.count} {t('wall.samples')}
          </span>
        )}
        {after}
      </div>
    </div>
  )
}
