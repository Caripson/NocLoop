import { render } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { LockKeyhole, Settings } from 'lucide-preact'
import '../../packages/views/common.css'
import { active, empty } from '../../packages/core/engine.ts'
import { modelSchema, type Model, type Command, type Lang } from '../../packages/contracts/model.ts'
import { viewerTiming } from '../../packages/contracts/stream.ts'
import { Wall, Mark } from '../../packages/views/Wall.tsx'
import { Language } from '../../packages/views/Language.tsx'
import { tx } from '../../packages/views/format.ts'
import { brand } from '../../brand.ts'
import { Operator } from './Operator.tsx'
import { useSharing } from './mcp.ts'
import { Appearance } from '../../packages/views/Appearance.tsx'
import { revoke } from './files.ts'
import { ticker } from './runtime.ts'
import './operator.css'
type Session = { csrf: string; until: number; model: Model }
async function request(
  path: 'pair' | 'operator' | 'actions' | 'logout' | 'snapshot',
  data?: unknown,
  csrf = '',
) {
  const r = await fetch('/api/v1/' + path, {
    method: data ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
    body: data ? JSON.stringify(data) : undefined,
    credentials: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  })
  if (!r.ok)
    throw Error(r.status === 409 ? 'conflict' : r.status === 401 || r.status === 403 ? 'auth' : 'offline')
  return r.json()
}
function Local() {
  const [model, show] = useState<Model>(() => empty())
  const [now, tick] = useState(Date.now())
  const [lost, disconnect] = useState(true)
  const [pair, prompt] = useState(false)
  const [pairLanguage, language] = useState<Lang | null>(null)
  const [error, warn] = useState(false)
  const [session, assign] = useState<Session | null>(null)
  const current = useRef(session),
    generation = useRef(0)
  const display = active(model)
  const lang = session ? active(session.model).lang : pair && pairLanguage ? pairLanguage : display.lang
  const t = tx(lang)
  // Use only the companion's scoped TV stream. Operator credentials and
  // private fields stay out of both MCP transports, including after logout.
  const sharing = useSharing(model, lang, () => {
    if (lost || (current.current && Date.now() >= current.current.until)) return
    return model
  })
  function set(s: Session | null) {
    current.current = s
    assign(s)
  }
  function lock() {
    sharing.stop()
    leave()
  }
  function leave() {
    generation.current++
    const s = current.current
    set(null)
    language(null)
    prompt(false)
    warn(false)
    revoke()
    if (s) void request('logout', {}, s.csrf).catch(() => {})
  }
  async function operator() {
    const s = current.current
    if (!s) return
    try {
      const next = (await request('operator')) as Session
      if (current.current === s) set({ ...next, model: modelSchema.parse(next.model) })
    } catch {
      if (current.current === s) lock()
    }
  }
  useEffect(() => ticker(tick, display.slow), [display.slow])
  useEffect(() => {
    let stream: EventSource | undefined,
      lastSignal: number | undefined,
      attempted = 0
    function connect() {
      stream?.close()
      attempted = performance.now()
      lastSignal = undefined
      const source = new EventSource('/api/v1/events')
      stream = source
      let revision: number | undefined
      function invalidate() {
        // After a gap only a complete scoped snapshot can restore trust.
        // A delayed heartbeat for the old revision must not reset the timer.
        revision = undefined
        lastSignal = undefined
        disconnect(true)
      }
      source.addEventListener('snapshot', (e) => {
        if (source !== stream) return
        try {
          const next = modelSchema.parse(JSON.parse(e.data))
          revision = next.revision
          lastSignal = performance.now()
          show(next)
          disconnect(false)
          tick(Date.now())
          if (current.current && current.current.model.revision !== next.revision) void operator()
        } catch {
          invalidate()
        }
      })
      source.addEventListener('heartbeat', (e) => {
        if (source !== stream) return
        if (revision === undefined || e.data !== String(revision)) return invalidate()
        lastSignal = performance.now()
      })
      source.onerror = () => {
        if (source === stream) invalidate()
      }
    }
    function resume() {
      if (!document.hidden) {
        disconnect(true)
        connect()
      }
    }
    connect()
    const timer = setInterval(() => {
      if (current.current && Date.now() >= current.current.until) lock()
      const elapsed = performance.now()
      if (lastSignal === undefined || elapsed - lastSignal >= viewerTiming.silenceMs) {
        disconnect(true)
        if (elapsed - attempted >= viewerTiming.snapshotTimeoutMs) connect()
      }
    }, viewerTiming.checkMs)
    window.addEventListener('pagehide', lock)
    window.addEventListener('online', resume)
    document.addEventListener('visibilitychange', resume)
    return () => {
      stream?.close()
      stream = undefined
      clearInterval(timer)
      window.removeEventListener('pagehide', lock)
      window.removeEventListener('online', resume)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang
    document.title = brand.name + ' · ' + tx(lang)('pairing.companion')
  }, [lang])
  if (session)
    return (
      <Operator
        api={{
          model: session.model,
          sharing,
          leave,
          lock,
          dispatch: async (command: Command) => {
            try {
              const r = await request(
                'actions',
                { id: crypto.randomUUID(), revision: session.model.revision, command },
                session.csrf,
              )
              if (current.current?.csrf === session.csrf)
                set({ ...session, model: modelSchema.parse(r.model) })
            } catch (err) {
              if (err instanceof Error && err.message === 'auth') lock()
              else await operator()
              throw err
            }
          },
        }}
      />
    )
  if (pair)
    return (
      <div class="gate">
        <header class="top">
          <span class="brand">
            <Mark />
            {brand.name}
          </span>
          <span class="badge">{t('pairing.companion')}</span>
          <div class="end flex">
            <Appearance l={lang} />
            <Language lang={lang} set={language} />
          </div>
        </header>
        <main class="gate-main">
          <div class="gate-intro">
            <h1>{t('pairing.openOperatorMode')}</h1>
            <p>{t('pairing.useASeparateBrowserProfileRunThis')}</p>
            <pre>npm run pair</pre>
          </div>
          <section class="box">
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const f = e.currentTarget,
                  code = new FormData(f).get('code'),
                  version = generation.current
                f.reset()
                try {
                  const r = await request('pair', { code })
                  if (version === generation.current) {
                    set({ ...r, model: modelSchema.parse(r.model) })
                    prompt(false)
                    warn(false)
                  }
                } catch {
                  warn(true)
                }
              }}
            >
              <label>
                {t('pairing.pairingCode')}
                <input
                  type="password"
                  autoComplete="off"
                  name="code"
                  inputMode="numeric"
                  pattern="[0-9]{8}"
                  required
                />
              </label>
              {error && <div role="alert">{t('pairing.checkTheCodeOrTryAgainLater')}</div>}
              <button class="primary">
                <LockKeyhole />
                {t('pairing.pair')}
              </button>
            </form>
            <button onClick={lock}>{t('pairing.back')}</button>
          </section>
        </main>
      </div>
    )
  return (
    <main class="presentation">
      <header class="tv-bar">
        <span>{t('pairing.localViewer')}</span>
        <div class="end flex">
          <Appearance l={lang} custom={!!display.theme} />
          {sharing.enabled && (
            <button class="stop-mcp" onClick={sharing.stop}>
              {t('mcp.stop')}
            </button>
          )}
          <button onClick={() => prompt(true)}>
            <Settings />
            {t('pairing.pair')}
          </button>
        </div>
      </header>
      <Wall m={model} mode="local" lost={lost} now={Math.max(now, Date.now())} />
    </main>
  )
}
render(<Local />, document.getElementById('root')!)
