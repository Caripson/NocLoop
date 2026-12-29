import { render } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { LockKeyhole, Settings } from 'lucide-preact'
import '../../packages/views/common.css'
import { active, empty } from '../../packages/core/engine.ts'
import { modelSchema, type Model, type Command } from '../../packages/contracts/model.ts'
import { Wall, Language, Mark } from '../../packages/views/Wall.tsx'
import { tx } from '../../packages/views/format.ts'
import { brand } from '../../brand.ts'
import { Operator } from './Operator.tsx'
import { revoke } from './export.ts'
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
  const [lang, language] = useState<'sv' | 'en'>('sv')
  const [error, warn] = useState(false)
  const [session, assign] = useState<Session | null>(null)
  const current = useRef(session),
    stamp = useRef(0),
    generation = useRef(0)
  const t = tx(lang)
  function set(s: Session | null) {
    current.current = s
    assign(s)
  }
  function lock() {
    generation.current++
    const s = current.current
    set(null)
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
  useEffect(() => {
    let stream: EventSource | undefined,
      attempted = 0
    function connect() {
      stream?.close()
      attempted = performance.now()
      stamp.current = 0
      const source = new EventSource('/api/v1/events')
      stream = source
      let revision: number | undefined
      source.addEventListener('snapshot', (e) => {
        if (source !== stream) return
        try {
          const next = modelSchema.parse(JSON.parse(e.data))
          revision = next.revision
          stamp.current = performance.now()
          show(next)
          language(active(next).lang)
          disconnect(false)
          tick(Date.now())
          if (current.current && current.current.model.revision !== next.revision) void operator()
        } catch {
          revision = undefined
          stamp.current = 0
          disconnect(true)
        }
      })
      source.addEventListener('heartbeat', (e) => {
        if (source !== stream) return
        if (revision === undefined || e.data !== String(revision)) {
          stamp.current = 0
          disconnect(true)
          return
        }
        stamp.current = performance.now()
      })
      source.onerror = () => {
        if (source !== stream) return
        revision = undefined
        stamp.current = 0
        disconnect(true)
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
      const now = Date.now()
      tick(now)
      if (current.current && now >= current.current.until) lock()
      if (!stamp.current || performance.now() - stamp.current >= 14250) {
        disconnect(true)
        if (performance.now() - attempted >= 8500) connect()
      }
    }, 500)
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
  }, [lang])
  if (session)
    return (
      <Operator
        api={{
          model: session.model,
          leave: lock,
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
          <span class="badge">{t('Lokal tjänst', 'Companion')}</span>
          <div class="end">
            <Language lang={lang} set={language} />
          </div>
        </header>
        <main class="gate-main">
          <div class="gate-intro">
            <h1>{t('Öppna operatörsläget', 'Open operator mode')}</h1>
            <p>
              {t(
                'Använd en separat webbläsarprofil. Kör följande på enheten. Koden gäller i två minuter.',
                'Use a separate browser profile. Run this on the device. The code expires after two minutes.',
              )}
            </p>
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
                {t('Engångskod', 'Pairing code')}
                <input
                  type="password"
                  autoComplete="off"
                  name="code"
                  inputMode="numeric"
                  pattern="[0-9]{8}"
                  required
                />
              </label>
              {error && (
                <div role="alert">
                  {t('Kontrollera koden eller försök senare.', 'Check the code or try again later.')}
                </div>
              )}
              <button class="primary">
                <LockKeyhole />
                {t('Parkoppla', 'Pair')}
              </button>
            </form>
            <button onClick={lock}>{t('Tillbaka', 'Back')}</button>
          </section>
        </main>
      </div>
    )
  return (
    <main class="presentation">
      <header class="tv-bar">
        <span>{t('Lokal tjänst · läsvy', 'Local · viewer')}</span>
        <button class="end" onClick={() => prompt(true)}>
          <Settings />
          {t('Parkoppla', 'Pair')}
        </button>
      </header>
      <Wall m={model} mode="local" lost={lost} now={now} />
    </main>
  )
}
render(<Local />, document.getElementById('root')!)
