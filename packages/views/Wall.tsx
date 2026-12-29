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
import { rotation, playlist, type Position } from '../core/rotation.ts'
import { stamp, tx, line, duration, reason } from './format.ts'
import { Identity } from './Identity.tsx'
import { fitDisplay } from './fit.ts'
import { themeStyle } from './theme.ts'
import { languages, languageName } from '../contracts/language.ts'
import './wall.css'

function pageSize() {
  if (innerWidth < 680 || innerHeight < 710) return 4
  if (innerHeight > 1.5 * innerWidth) return 8
  return innerHeight < 820 ? 5 : 6
}

export { Mark } from './Mark.tsx'
export const langFromURL = (): Lang => languages.find((l) => location.hash === '#' + l) ?? 'sv'
export function LanguageOptions() {
  return (
    <>
      {languages.map((code) => (
        <option key={code} value={code} lang={code}>
          {languageName(code)}
        </option>
      ))}
    </>
  )
}
export function Language({ lang, set }: { lang: Lang; set: (l: Lang) => void }) {
  if (languages.length > 2)
    return (
      <select
        class="lang"
        aria-label={tx(lang)('wall.language')}
        value={lang}
        onChange={(e) => set(e.currentTarget.value as Lang)}
      >
        <LanguageOptions />
      </select>
    )
  return (
    <button class="lang" onClick={() => set(lang === 'sv' ? 'en' : 'sv')} lang={lang === 'sv' ? 'en' : 'sv'}>
      {lang === 'sv' ? 'EN' : 'SV'}
    </button>
  )
}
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
  const [focus, choose] = useState<{ root: string; id: string }>()
  const [full, toggle] = useState(!!document.fullscreenElement)
  const [warning, warn] = useState('')
  const [utc, setUtc] = useState(false)
  const [audio, sound] = useState(false)
  const [wake, awake] = useState(false)
  const player = useRef<AudioContext | null>(null)
  const keyboard = useRef<((e: KeyboardEvent) => void) | null>(null)
  const sounded = useRef(new Set<string>())
  const clock = mode === 'demo' ? now : performance.now()
  const model = lost ? { ...m, error: 'offline' as const } : m
  const w = wall(model, now),
    root = w.lead,
    zone = utc ? 'UTC' : p.zone
  const current = w.all.find((i) => focus?.root === root?.id && focus?.id === i.id) ?? root
  useEffect(() => {
    if (focus && (focus.root !== root?.id || focus.id !== current?.id)) choose(undefined)
  }, [root?.id, current?.id, focus])
  const pos = position ?? rotation(model, now, previous, undefined, limit, clock)
  const views = useMemo(() => playlist(m, limit), [m.config, limit])
  const view = views[pos.index] ?? views[0]
  useEffect(() => resize(pageSize()), [p.id, lang, full])
  const services = m.config.services.filter((s) => p.scope.includes(s.id))
  const hmap = new Map(services.map((s) => [s.id, health(model, s, now)]))
  const unknown = services.filter((s) => !['up', 'down'].includes(hmap.get(s.id)!)).length
  const bad = lost || !reliable(model, now)
  const issue = model.error ?? (stale(model, now) ? 'gap' : null)
  useLayoutEffect(() => {
    if (!panel.current || mode === 'demo') return
    // Keep page sizes stable until a viewport or profile change.
    return fitDisplay(panel.current, (count) => resize((current) => Math.min(current, count)))
  }, [size, mode, w.mode, pos.index, full, m.revision, issue, warning, lang, current?.id])
  const get = (i: Episode) => services.find((s) => s.id === i.monitor)!
  function move(action: 'pause' | 'prev' | 'next') {
    const n = rotation(model, now, pos, action, limit, clock)
    if (setPosition) setPosition(n)
    else save(n)
  }
  function cue() {
    const c = player.current
    if (!c || c.state !== 'running') throw Error('audio')
    const tone = c.createOscillator(),
      gain = c.createGain()
    gain.gain.setValueAtTime(0.06, c.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.38)
    tone.frequency.value = 740
    tone.connect(gain)
    gain.connect(c.destination)
    tone.start()
    tone.stop(c.currentTime + 0.4)
  }
  async function enableSound() {
    if (audio) {
      sound(false)
      return
    }
    try {
      const c = (player.current ??= new AudioContext())
      await c.resume()
      cue()
      sound(true)
      warn('')
      if (root) sounded.current.add(root.id)
    } catch {
      warn(t('wall.audioBlocked'))
    }
  }
  useEffect(() => {
    if (audio && root && !root.ack && (!root.snooze || root.snooze <= now) && !sounded.current.has(root.id)) {
      sounded.current.add(root.id)
      try {
        cue()
      } catch {
        sound(false)
        warn(t('wall.audioBlocked'))
      }
    }
  }, [audio, root?.id, root?.ack, root?.snooze, now])
  useEffect(() => {
    const change = () => toggle(!!document.fullscreenElement)
    const measure = () => resize(pageSize())
    document.addEventListener('fullscreenchange', change)
    window.addEventListener('resize', measure)
    return () => {
      document.removeEventListener('fullscreenchange', change)
      window.removeEventListener('resize', measure)
      void player.current?.close()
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
      if (
        locked ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target instanceof HTMLElement &&
          e.target.closest('button,input,select,textarea,a,[contenteditable]'))
      )
        return
      if (w.mode === 'patrol' && ['ArrowRight', 'ArrowLeft', ' '].includes(e.key)) {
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
  function row(s: Service) {
    const h = hmap.get(s.id)!,
      o = m.observations.find((v) => v.id === s.id),
      stats = m.stats.find((v) => v.id === s.id)
    const trace = stats?.points.map((v) => v[1]) ?? m.samples.find((v) => v.id === s.id)?.values ?? []
    const ms = stats?.average ?? o?.latency
    return (
      <div key={s.id} class={'metric ' + h}>
        <strong>{s.alias}</strong>
        <span class="state">
          {icon(h)}
          {statuses[h]}
        </span>
        <span>{time(o?.success ?? null)}</span>
        <span class="trace">
          <Spark points={trace} />
        </span>
        <span>{ms == null ? '—' : Math.round(ms) + ' ms'}</span>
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
            {services.length} {t('wall.services')} · {unknown} {t('wall.uncertainCount')}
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
            class={dense ? 'tables dense' : 'tables'}
            tabIndex={dense && size === 4 ? 0 : undefined}
            role="region"
            aria-label={t('wall.serviceStatus')}
          >
            {(dense ? [view.items.slice(0, 9), view.items.slice(9)] : [view.items]).map((items, i) => (
              <div key={i}>
                <div class="metric heading">
                  <span>{t('wall.service')}</span>
                  <span>{t('wall.status')}</span>
                  <span>{t('wall.lastOK')}</span>
                  <span>{mode === 'demo' ? 'ms' : t('wall.24HAvg')}</span>
                  <span>ms</span>
                </div>
                {items.map(row)}
              </div>
            ))}
          </div>
        )}
        <div class="past">
          {last && (
            <span>
              {t('wall.lastOutage')} · {get(last)?.alias} · {duration(last.end! - last.start)}
            </span>
          )}
          <span>
            {t('wall.next')} <ArrowRight /> {name(views[(pos.index + 1) % views.length].site)}
          </span>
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
            <button onClick={() => choose({ root: root.id, id: parent.id })}>
              <CornerDownRight />
              {t('wall.suspectedDependency')} · P{parent.priority} · {get(parent).alias}
            </button>
          )}
          {children.slice(0, 1).map((v) => (
            <button key={v.id} onClick={() => choose({ root: root.id, id: v.id })}>
              <CornerDownRight />
              {t('wall.suspectedDependency')} · P{v.priority} · {get(v).alias}
              {children.length > 1 && ' +' + (children.length - 1)}
            </button>
          ))}
          {other.slice(0, parent || children.length ? 1 : 3).map((v) => (
            <button key={v.id} onClick={() => choose({ root: root.id, id: v.id })}>
              P{v.priority} · {get(v).alias}
              <ArrowRight />
            </button>
          ))}
          {w.all.length > 1 && (
            <button
              onClick={() => choose({ root: root.id, id: w.all[(w.all.indexOf(i) + 1) % w.all.length].id })}
            >
              {w.all.length} {t('wall.open')} <ChevronRight />
            </button>
          )}
        </div>
      </div>
    )
  }
  const title =
    w.mode === 'patrol'
      ? t('wall.patrol')
      : w.mode === 'incident'
        ? t('wall.confirmedOutage')
        : t('wall.recovered')
  return (
    <section
      ref={panel}
      aria-label={t('wall.wallboard')}
      style={palette}
      data-mode={w.mode}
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
        {w.mode === 'patrol' && (
          <span>
            {pos.index + 1} / {views.length} ·{' '}
            {pos.paused !== null
              ? t('wall.rotationPaused')
              : Math.max(0, view.seconds - Math.floor((clock - pos.since) / 1000)) + ' s'}
          </span>
        )}
        <button class="wall-clock" onClick={() => setUtc(!utc)}>
          {zone} <b>{time(now)}</b>
        </button>
      </header>
      {issue && (
        <div class="caution" role="alert">
          <Unplug />
          {reason(issue, lang)} {model.retry !== null && model.retry > now && <>· {time(model.retry)}</>}
        </div>
      )}
      {w.mode === 'patrol'
        ? patrol()
        : incident(w.mode === 'incident' ? current : w.closed!, w.mode === 'recovery')}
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
            {w.mode === 'patrol' && (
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
            {p.sound && (
              <button aria-label={t('wall.testSound')} aria-pressed={audio} onClick={enableSound}>
                {audio ? <AudioLines /> : <VolumeX />}
              </button>
            )}
            <button
              aria-label={t('wall.fullscreen')}
              onClick={async () => {
                try {
                  if (full) await document.exitFullscreen()
                  else await document.querySelector('.wall')!.requestFullscreen()
                  warn('')
                } catch {
                  warn(t('wall.fullscreenBlocked'))
                }
              }}
            >
              {full ? <Minimize2 /> : <Maximize2 />}
            </button>
          </div>
        )}
      </footer>
      {(warning || (full && !wake)) && <div class="message">{warning || t('wall.displayMaySleep')}</div>}
    </section>
  )
}
