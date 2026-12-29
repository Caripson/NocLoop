import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Info,
  CornerDownRight,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  ShieldAlert,
  Signal,
  TriangleAlert,
  Unplug,
  UserRound,
  VolumeX,
} from 'lucide-preact'
import type { Lang, Model, Service, Episode } from '../contracts/model.ts'
import { active, health, maintained, recent, reliable, stale, wall, type Health } from '../core/engine.ts'
import {
  rotation,
  playlist,
  incidentPosition,
  patrolSettings,
  type IncidentPosition,
  type Navigation,
  type Position,
} from '../core/rotation.ts'
import { MiniChart, ServiceChart, percentage, span } from './ServiceChart.tsx'
import { stamp, tx, line, duration, reason } from './format.ts'
import { Identity } from './Identity.tsx'
import { useSound } from './useSound.ts'
import { fitDisplay } from './fit.ts'
import { themeStyle } from './theme.ts'
import './wall.css'

function pageSize() {
  if (innerWidth < 680 || innerHeight < 710) return 4
  if (innerHeight > 1.5 * innerWidth) return 8
  return innerHeight < 820 ? 5 : 6
}

export { Mark } from './Mark.tsx'
export function labels(lang: Lang) {
  return statusLabels(tx(lang))
}
function statusLabels(t: ReturnType<typeof tx>) {
  return {
    unknown: t('wall.unknown'),
    neutral: t('wall.upProbeAgeUnknownOrStale'),
    up: t('wall.healthy'),
    down: t('wall.down'),
    paused: t('wall.paused'),
    starting: t('wall.starting'),
    suspect: t('wall.suspectedOutage'),
    maintenance: t('wall.maintenance'),
    config: t('wall.configurationError'),
  }
}
export function Spark({ points }: { points: (number | null)[] }) {
  const d = line(points, 180, 35)
  return d ? (
    <svg viewBox="-2 -4 184 43" class="spark" aria-hidden="true">
      <path
        d={d}
        fill="none"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-linejoin="round"
        stroke-linecap="round"
      />
    </svg>
  ) : (
    <span>—</span>
  )
}
const icon = (h: Health) =>
  h === 'up' ? (
    <CircleCheck />
  ) : h === 'neutral' ? (
    <Info />
  ) : h === 'suspect' || h === 'down' ? (
    <TriangleAlert />
  ) : (
    <CircleAlert />
  )
type Props = {
  m: Model
  now: number
  lost?: boolean
  position?: Position
  setPosition?: (p: Position) => void
} & (
  | { mode: 'web' | 'demo' | 'local'; capture?: boolean; locked?: boolean; previewText?: never }
  | { mode: 'demo'; capture: true; locked: true; previewText: ReturnType<typeof tx> }
)
export function Wall({
  m,
  now,
  mode,
  lost = false,
  position,
  setPosition,
  capture = false,
  locked = false,
  previewText,
}: Props) {
  const p = active(m),
    lang = p.lang,
    t = mode === 'demo' && locked && capture && previewText ? previewText : tx(lang)
  const statuses = statusLabels(t)
  const [size, resize] = useState(pageSize)
  const panel = useRef<HTMLElement>(null)
  const palette = useMemo(() => themeStyle(p.theme), [p.theme])
  const limit = mode === 'demo' ? 18 : size
  const [previous, save] = useState<Position>()
  const [focus, choose] = useState<IncidentPosition>()
  const [inspect, inspectService] = useState<{ id: string; signature: string }>()
  const [full, toggle] = useState(!!document.fullscreenElement)
  const [fullscreenBlocked, warn] = useState(false)
  const [utc, setUtc] = useState(false)
  const [wake, awake] = useState(false)
  const keyboard = useRef<((e: KeyboardEvent) => void) | null>(null)
  const clock = mode === 'demo' ? now : performance.now()
  const model = lost ? { ...m, error: 'offline' as const } : m
  const w = wall(model, now),
    root = w.lead,
    zone = utc ? 'UTC' : p.zone
  const sound = useSound(!capture && p.sound, w.all, now)
  const warning = fullscreenBlocked ? 'wall.fullscreenBlocked' : sound.blocked ? 'wall.audioBlocked' : ''
  const incidentSeconds = patrolSettings(p).incidentSeconds
  const cursor = incidentPosition(w.all, focus, clock, incidentSeconds)
  const current = w.all.find((i) => i.id === cursor?.id) ?? root
  const currentIndex = w.all.indexOf(current)
  const switchIncident = (id: string) =>
    choose(incidentPosition(w.all, cursor, mode === 'demo' ? now : performance.now(), incidentSeconds, id))
  useLayoutEffect(() => {
    if (focus !== cursor) choose(cursor)
  }, [cursor, focus])
  const pos = position ?? rotation(model, now, previous, undefined, limit, clock)
  const views = useMemo(() => playlist(m, limit), [m.config, limit])
  const view = views[pos.index] ?? views[0]
  useEffect(() => resize(pageSize()), [p.id, lang, full])
  const services = m.config.services.filter((s) => p.scope.includes(s.id))
  const inspecting =
    inspect?.signature === pos.signature ? services.find((s) => s.id === inspect.id) : undefined
  const detail = inspecting ?? view.detail
  const rotating = views.length > 1 && !inspecting
  const multiple = w.mode === 'incident' && w.all.length > 1
  const changing = w.mode === 'patrol' ? rotating && pos.paused === null : multiple
  const seconds = multiple ? incidentSeconds : view.seconds
  const elapsed = clock - (multiple ? cursor!.since : pos.since)
  const countdown = Math.max(0, seconds - Math.floor(elapsed / 1000))
  const hmap = new Map(services.map((s) => [s.id, health(model, s, now)]))
  const reported = services.filter((s) => hmap.get(s.id) === 'neutral')
  const unknown = services.filter((s) => !['up', 'down', 'neutral'].includes(hmap.get(s.id)!)).length
  const bad = lost || !reliable(model, now)
  const issue = model.error ?? (stale(model, now) ? 'gap' : null)
  useLayoutEffect(() => {
    if (!panel.current || mode === 'demo') return
    // Keep page sizes stable until a viewport or profile change.
    return fitDisplay(panel.current, (count) => resize((current) => Math.min(current, count)))
  }, [size, mode, w.mode, pos.index, full, m.revision, issue, warning, lang, current?.id, detail?.id])
  const get = (i: Episode) => services.find((s) => s.id === i.monitor)!
  function move(action: Navigation) {
    const n = rotation(model, now, pos, action, limit, mode === 'demo' ? now : performance.now())
    if (setPosition) setPosition(n)
    else save(n)
  }
  function hold() {
    if (rotating && pos.paused === null) move('pause')
  }
  function open(s: Service) {
    const index = views.findIndex((v) => v.detail?.id === s.id)
    if (index >= 0) move({ index, pause: true })
    else {
      hold()
      inspectService({ id: s.id, signature: pos.signature })
    }
  }
  function back() {
    if (!detail || p.fixed) return
    inspectService(undefined)
    const index = views.findIndex(
      (v) => !v.detail && v.slot === view.slot && v.items.some((s) => s.id === detail.id),
    )
    move({ index: index >= 0 ? index : 0, pause: false })
  }
  useEffect(() => {
    const change = () => toggle(!!document.fullscreenElement)
    const measure = () => resize(pageSize())
    document.addEventListener('fullscreenchange', change)
    window.addEventListener('resize', measure)
    return () => {
      document.removeEventListener('fullscreenchange', change)
      window.removeEventListener('resize', measure)
    }
  }, [])
  useEffect(() => {
    let lock: WakeLockSentinel | undefined,
      done = false
    const request = async () => {
      if (!full || document.hidden) return
      try {
        lock = await navigator.wakeLock.request('screen')
        if (done) await lock.release()
        else {
          awake(true)
          lock.onrelease = () => awake(false)
        }
      } catch {
        awake(false)
      }
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => {
      done = true
      void lock?.release()
      document.removeEventListener('visibilitychange', request)
    }
  }, [full])
  useLayoutEffect(() => {
    if (!position && JSON.stringify(pos) !== JSON.stringify(previous)) save(pos)
    keyboard.current = (e: KeyboardEvent) => {
      if (!locked && e.key === 'Escape' && w.mode === 'patrol' && detail && !p.fixed) {
        back()
        return
      }
      if (
        locked ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target instanceof HTMLElement &&
          e.target.closest('button,input,select,textarea,a,[contenteditable],[role=slider]'))
      )
        return
      if (multiple && ['ArrowRight', 'ArrowLeft'].includes(e.key)) {
        e.preventDefault()
        switchIncident(
          w.all[(currentIndex + (e.key === 'ArrowRight' ? 1 : -1) + w.all.length) % w.all.length].id,
        )
      } else if (w.mode === 'patrol' && rotating && ['ArrowRight', 'ArrowLeft', ' '].includes(e.key)) {
        e.preventDefault()
        move(e.key === ' ' ? 'pause' : e.key === 'ArrowRight' ? 'next' : 'prev')
      }
    }
  })
  useLayoutEffect(() => {
    const key = (e: KeyboardEvent) => keyboard.current?.(e)
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const time = (at: number | null) => (
    <time title={at === null ? '' : new Date(at).toISOString()}>{stamp(at, zone)}</time>
  )
  const name = (site: string) => (site === '*' ? t('wall.overview') : site)
  const upcoming = views[(pos.index + 1) % views.length]
  const next = rotating ? (
    <span class="next-item">
      {t('wall.next')} <ArrowRight />
      {upcoming.detail?.alias ?? name(upcoming.site)}
      {upcoming.pages > 1 && ' ' + upcoming.page + '/' + upcoming.pages}
    </span>
  ) : null
  const demo = mode === 'demo' && !p.tour
  function row(s: Service) {
    const h = hmap.get(s.id)!,
      o = m.observations.find((v) => v.id === s.id),
      stats = m.stats.find((v) => v.id === s.id && v.to <= now && v.from < v.to)
    const trace = m.samples.find((v) => v.id === s.id)?.values ?? []
    const ms = demo ? o?.latency : stats?.average
    const pending = (!stats || stats.pendingUptime) && !m.optional && !m.error && m.config.budget >= 4
    const interactive = !capture && !locked
    return (
      <div
        key={s.id}
        class={'metric ' + h + (interactive ? ' selectable' : '')}
        onClick={interactive ? () => open(s) : undefined}
      >
        <strong>
          {interactive ? (
            <button type="button" aria-label={t('wall.openChart') + ' · ' + s.alias}>
              <span>{s.alias}</span>
              {!demo && <ChevronRight />}
            </button>
          ) : (
            s.alias
          )}
        </strong>
        <span class="state">
          {icon(h)}
          {statuses[h]}
        </span>
        <span data-label={t('wall.upFor')}>
          {demo ? time(o?.success ?? null) : h === 'neutral' || h === 'up' ? span(o?.stateSeconds, t) : '—'}
        </span>
        {!demo && (
          <span class="availability" data-label={t('wall.uptime24')}>
            {stats?.uptime == null && pending ? '…' : percentage(stats?.uptime)}
          </span>
        )}
        <span class="trace">
          {stats && !demo ? (
            <MiniChart stats={stats} interval={o?.interval ?? null} />
          ) : demo ? (
            <Spark points={trace} />
          ) : pending ? (
            '…'
          ) : (
            '—'
          )}
        </span>
        <span class="response-avg" data-label={t('wall.avg24H')}>
          {ms == null ? '—' : Math.round(ms) + ' ms'}
        </span>
      </div>
    )
  }
  function patrol() {
    const suspects = services.filter((s) => ['suspect', 'config'].includes(hmap.get(s.id)!))
    const last = recent(m, p)[0]
    const dense = view.items.length > 8
    return (
      <div class="patrol-body">
        <div class="board-title">
          <h1>
            {name(view.site)}{' '}
            {view.pages > 1 && (
              <small>
                {view.page}/{view.pages}
              </small>
            )}
          </h1>
          <span>
            {services.length} {t('wall.services')}
            {!!reported.length && (
              <>
                {' '}
                · {reported.length} {t('wall.reported')}
              </>
            )}
            {(!reported.length || unknown > 0) && (
              <>
                {' '}
                · {unknown} {t('wall.uncertainCount')}
              </>
            )}
          </span>
        </div>
        {!!suspects.length && (
          <div class="caution">
            <TriangleAlert />
            {statuses[hmap.get(suspects[0].id)!]} · {suspects[0].alias}
            {suspects.length > 1 ? ' +' + (suspects.length - 1) : ''}
          </div>
        )}
        {!services.length ? (
          <p>{t('wall.chooseServicesInSettings')}</p>
        ) : (
          <div
            class={'tables' + (dense ? ' dense' : '') + (!demo ? ' measured' : '')}
            tabIndex={dense && size === 4 ? 0 : undefined}
            role="region"
            aria-label={t('wall.serviceStatus')}
          >
            {(dense ? [view.items.slice(0, 9), view.items.slice(9)] : [view.items]).map((items, i) => (
              <div key={i}>
                <div class="metric heading">
                  <span>{t('wall.service')}</span>
                  <span>{t('wall.status')}</span>
                  <span>{demo ? t('wall.lastOK') : t('wall.upFor')}</span>
                  {!demo && <span>{t('wall.uptime24')}</span>}
                  <span>{demo ? 'ms' : t('wall.response24')}</span>
                  <span>{demo ? 'ms' : t('wall.avg24H')}</span>
                </div>
                {items.map(row)}
              </div>
            ))}
          </div>
        )}
        {!demo && !!reported.length && (
          <div class="probe-note">
            <Info />
            {reported.some((s) => m.observations.find((o) => o.id === s.id)?.success == null)
              ? t('wall.missingProbe')
              : t('wall.oldProbe')}
          </div>
        )}
        <div class="past">
          {last && (
            <span>
              {t('wall.lastOutage')} · {get(last)?.alias} · {duration(last.end! - last.start)}
            </span>
          )}
          {next}
        </div>
      </div>
    )
  }
  function incident(i: Episode, resolved = false) {
    const s = get(i),
      stats = m.stats.find((v) => v.id === s.id)
    const elapsed = (i.end ?? now) - i.start
    const parent = w.all.find((v) => v.id === w.parents.get(i.id))
    const children = w.all.filter((v) => w.parents.get(v.id) === i.id)
    const other = w.roots.filter((v) => v !== i && v !== parent)
    return (
      <div class="incident-body">
        <div class="incident-top">
          <div>
            <div class="location">
              <Layers />
              {s.site}
              {s.group && ' / ' + s.group}
            </div>
            <h1>{s.alias}</h1>
          </div>
          <div class="elapsed">
            <small>{resolved ? t('wall.duration') : t('wall.elapsedImpact')}</small>
            <b>{duration(elapsed)}</b>
          </div>
        </div>
        <div class="people">
          <div>
            <small>
              <UserRound />
              {t('wall.owner')}
            </small>
            <strong>{s.owner}</strong>
          </div>
          <div>
            <small>
              <ArrowUpRight />
              {t('wall.nextAction')}
            </small>
            <strong>{resolved ? t('wall.reviewTheIncident') : s.next}</strong>
          </div>
        </div>
        <div class="facts">
          <div>
            <small>{t('wall.supplier')}</small>
            {s.supplier}
          </div>
          <div>
            <small>{t('wall.lastVerified')}</small>
            {i.success === null ? t('wall.unknown') : time(i.success)}
          </div>
          <div>
            <small>{t('wall.providerOnset')}</small>
            {time(i.start)}
          </div>
          <div>
            <small>{resolved ? t('wall.restored') : t('wall.confirmed')}</small>
            {time(i.end ?? i.confirmed)}
          </div>
          {stats?.average != null && (
            <div>
              <small>{t('wall.avg24H')}</small>
              {Math.round(stats.average)} ms
            </div>
          )}
        </div>
        <div class="queue">
          {resolved && (
            <span>
              <Check />
              {t('wall.reportCreatedNoDelivery')}
            </span>
          )}
          {i.ack !== null && (
            <span>
              <Check />
              {t('wall.acknowledged')} {time(i.ack)}
            </span>
          )}
          {i.snooze !== null && i.snooze > now && (
            <span>
              {t('wall.mutedUntil')} {time(i.snooze)}
            </span>
          )}
          {maintained(s, now) && <span>{t('wall.maintenance')}</span>}
          {parent && (
            <button onClick={() => switchIncident(parent.id)}>
              <CornerDownRight />
              {t('wall.suspectedDependency')} · P{parent.priority} · {get(parent).alias}
            </button>
          )}
          {children.slice(0, 1).map((v) => (
            <button key={v.id} onClick={() => switchIncident(v.id)}>
              <CornerDownRight />
              {t('wall.suspectedDependency')} · P{v.priority} · {get(v).alias}
              {children.length > 1 && ' +' + (children.length - 1)}
            </button>
          ))}
          {other.slice(0, parent || children.length ? 1 : 3).map((v) => (
            <button key={v.id} onClick={() => switchIncident(v.id)}>
              P{v.priority} · {get(v).alias}
              <ArrowRight />
            </button>
          ))}
          {w.all.length > 1 && (
            <button onClick={() => switchIncident(w.all[(w.all.indexOf(i) + 1) % w.all.length].id)}>
              {t('wall.cycleOutages')} <ChevronRight />
            </button>
          )}
        </div>
      </div>
    )
  }
  const title =
    w.mode === 'patrol'
      ? p.fixed || inspecting
        ? t('wall.details')
        : t('wall.patrol')
      : w.mode === 'incident'
        ? t('wall.confirmedOutage')
        : t('wall.recovered')
  return (
    <section
      ref={panel}
      aria-label={t('wall.wallboard')}
      style={palette}
      data-mode={w.mode}
      data-view={w.mode === 'patrol' ? (detail ? 'chart' : 'list') : undefined}
      data-branded={p.theme ? 'true' : undefined}
      class={'wall ' + w.mode + (bad ? ' uncertain' : '') + (p.portrait ? ' vertical' : '')}
    >
      <header class="wall-head">
        <Identity theme={p.theme} />
        <strong role="status">
          {w.mode === 'incident' ? (
            <>
              <ShieldAlert />
              <b>P{current.priority}</b>
            </>
          ) : w.mode === 'recovery' ? (
            <CircleCheck />
          ) : (
            <Activity />
          )}
          {title}
        </strong>
        {w.mode === 'patrol' && rotating && (
          <span>
            {pos.index + 1} / {views.length} ·{' '}
            {pos.paused !== null ? t('wall.rotationPaused') : countdown + ' s'}
          </span>
        )}
        {multiple && (
          <span class="incident-count">
            {currentIndex + 1} / {w.all.length} {t('wall.open')} · {countdown} s
          </span>
        )}
        <button class="wall-clock" onClick={() => setUtc(!utc)}>
          {zone} <b>{time(now)}</b>
        </button>
      </header>
      {changing && !capture && (
        <div class="dwell-indicator" aria-hidden="true">
          <i style={{ width: (100 * countdown) / seconds + '%' }} />
        </div>
      )}
      {issue && (
        <div class="caution" role="alert">
          <Unplug />
          {reason(issue, lang)} {model.retry !== null && model.retry > now && <>· {time(model.retry)}</>}
        </div>
      )}
      {w.mode === 'patrol' ? (
        detail ? (
          <ServiceChart
            key={detail.id}
            m={model}
            service={detail}
            now={now}
            zone={zone}
            status={
              <>
                {icon(hmap.get(detail.id)!)}
                {statuses[hmap.get(detail.id)!]}
              </>
            }
            health={hmap.get(detail.id)!}
            hold={hold}
            back={p.fixed || capture ? undefined : back}
            after={
              pos.paused !== null && rotating ? (
                <button type="button" class="resume-tour" onClick={() => move('pause')}>
                  <Play />
                  {t('wall.resume')}
                </button>
              ) : (
                next
              )
            }
          />
        ) : (
          patrol()
        )
      ) : (
        incident(w.mode === 'incident' ? current : w.closed!, w.mode === 'recovery')
      )}
      <footer class="source">
        <span>
          <Signal />
          {mode === 'demo' ? t('wall.simulation') : 'UptimeRobot'} ·{' '}
          {bad ? t('wall.uncertain') : t('wall.connected')}
        </span>
        <span>
          {t('wall.fetched')} {time(m.last)}
        </span>
        {w.mode !== 'patrol' && (
          <span>
            {t('wall.evidence')} {m.last === null ? '—' : duration(now - m.last)}
          </span>
        )}
        {!capture && (
          <div class="wall-tools">
            {w.mode === 'patrol' && rotating && (
              <>
                <button aria-label={t('wall.previous')} onClick={() => move('prev')}>
                  <ChevronLeft />
                </button>
                <button aria-label={t('wall.pauseOrResume')} onClick={() => move('pause')}>
                  {pos.paused === null ? <Pause /> : <Play />}
                </button>
                <button aria-label={t('wall.nextView')} onClick={() => move('next')}>
                  <ChevronRight />
                </button>
              </>
            )}
            {multiple && (
              <>
                <button
                  aria-label={t('wall.previous')}
                  onClick={() => switchIncident(w.all[(currentIndex - 1 + w.all.length) % w.all.length].id)}
                >
                  <ChevronLeft />
                </button>
                <button
                  aria-label={t('wall.nextView')}
                  onClick={() => switchIncident(w.all[(currentIndex + 1) % w.all.length].id)}
                >
                  <ChevronRight />
                </button>
              </>
            )}
            {p.sound && (
              <button
                aria-label={t('wall.testSound')}
                aria-pressed={sound.active}
                aria-busy={sound.testing}
                disabled={sound.testing}
                onClick={sound.toggle}
              >
                {sound.active ? <AudioLines /> : <VolumeX />}
              </button>
            )}
            <button
              aria-label={t('wall.fullscreen')}
              onClick={async () => {
                try {
                  if (full) await document.exitFullscreen()
                  else await document.querySelector('.wall')!.requestFullscreen()
                  warn(false)
                } catch {
                  warn(true)
                }
              }}
            >
              {full ? <Minimize2 /> : <Maximize2 />}
            </button>
          </div>
        )}
      </footer>
      {(warning || (full && !wake)) && <div class="message">{t(warning || 'wall.displayMaySleep')}</div>}
    </section>
  )
}
