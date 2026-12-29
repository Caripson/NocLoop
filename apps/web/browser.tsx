import { render } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import {
  ArrowRight,
  ArrowLeft,
  LockKeyhole,
  Settings,
  ShieldCheck,
  Monitor,
  Database,
  FileUp,
} from 'lucide-preact'
import '../../packages/views/common.css'
import { active } from '../../packages/core/engine.ts'
import { Wall, Language, Mark, langFromURL } from '../../packages/views/Wall.tsx'
import { tx } from '../../packages/views/format.ts'
import { brand } from '../../brand.ts'
import { Vault, blank, commit, fresh, load, open, restore } from './vault.ts'
import { Session } from './session.ts'
import { Operator } from './Operator.tsx'
import { ticker } from './runtime.ts'
import './operator.css'
function Browser() {
  const [l, set] = useState(langFromURL()),
    t = tx(l)
  const [state, mode] = useState<
    'wait' | 'new' | 'unlock' | 'unsupported' | 'restore' | 'screen' | 'admin' | 'verify'
  >('wait')
  const ref = useRef<Session | null>(null)
  const [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [now, tick] = useState(Date.now())
  const [, refresh] = useState(0)
  const s = ref.current
  const m = s?.model
  const p = m && active(m)
  useEffect(() => {
    if (s) s.attendedScreen = state === 'screen'
  }, [state, s])
  const home = l === 'sv' ? '../' : '../en/'
  const init = async () => {
    try {
      mode((await load()) === undefined ? 'new' : 'unlock')
    } catch {
      mode('unsupported')
    }
  }
  useEffect(() => {
    void init()
  }, [])
  useEffect(() => {
    document.documentElement.lang = l
    document.title = brand.name + ' · ' + t('Webbläsare', 'Browser')
  }, [l])
  useEffect(() => {
    if (s) return ticker(tick, p?.slow ? 5 : 1)
  }, [!!s, p?.slow])
  function locked() {
    ref.current = null
    fail('')
    wait(false)
    mode('wait')
    void init()
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
  }
  function auth(phrase: string, confirmation: string, file?: File) {
    wait(true)
    fail('')
    void (async () => {
      if (state === 'verify' && s) {
        await s.verify(phrase)
        if (s.alive) mode('admin')
        return
      }
      const raw = await load()
      let session
      if (state === 'unlock') {
        session = await open(raw, phrase)
      } else {
        if (raw !== undefined || phrase !== confirmation || phrase.length < 12) throw Error('phrase')
        const data = state === 'restore' && file ? await restore(file, phrase) : blank(l)
        const { e, key } = await fresh(phrase, data)
        await commit(undefined, e)
        session = { data, e, key }
        void navigator.storage?.persist?.().catch(() => {})
      }
      const { data, e, key } = session
      const instance = new Session(new Vault(e, key), data, () => refresh((n) => n + 1), locked)
      ref.current = instance
      set(active(data.model).lang)
      tick(Date.now())
      mode(!data.token || !data.model.config.services.length ? 'admin' : 'screen')
    })()
      .catch((err) =>
        fail(
          err instanceof Error && err.message === 'phrase'
            ? t(
                'Lösenfraserna måste vara lika och ha minst 12 tecken.',
                'Use matching passphrases of at least 12 characters.',
              )
            : state === 'new'
              ? t(
                  'Kunde inte spara. Kontrollera ledigt utrymme och webbläsarens lagringsskydd.',
                  'Could not save. Check free space and storage permissions.',
                )
              : t(
                  'Upplåsningen misslyckades. Kontrollera lösenfrasen, formatet och att uppgifterna är oskadade.',
                  'Could not unlock. Check passphrase, format and data integrity.',
                ),
        ),
      )
      .finally(() => wait(false))
  }
  if (state === 'wait')
    return <main class="pending">{t('Läser lokal lagring…', 'Reading local storage…')}</main>
  if (s && m && state === 'admin' && s.leader)
    return (
      <Operator
        api={{
          model: m,
          dispatch: (e) => s.dispatch(e, m.revision),
          leave: () => mode('screen'),
          lock: () => s.lock(),
          browser: {
            connected: s.connected,
            bytes: s.bytes,
            persistent: s.persistent,
            connect: (key) => s.connect(key),
            backup: (key) => s.backup(key),
            change: (key) => s.change(key),
            remove: () => s.remove(),
          },
        }}
      />
    )
  if (s && m && (state === 'screen' || state === 'admin'))
    return (
      <main class="presentation">
        <header class="tv-bar">
          <span>
            {t('Webbläsare', 'Browser')} · {p?.name}
          </span>
          {!s.leader && (
            <span>{t('Läsvy · inställningar i aktiv flik', 'Viewer · use primary tab for settings')}</span>
          )}
          <div class="end flex">
            {s.leader && (
              <button onClick={() => mode('verify')}>
                <Settings />
                {t('Inställningar', 'Settings')}
              </button>
            )}
            <button onClick={() => s.lock()}>
              <LockKeyhole />
              {t('Lås', 'Lock')}
            </button>
          </div>
        </header>
        <Wall m={m} now={Math.max(now, Date.now())} mode="web" />
      </main>
    )
  const create = state === 'new' || state === 'restore'
  const title =
    state === 'new'
      ? t('Skapa ditt valv', 'Create your vault')
      : state === 'restore'
        ? t('Återläs säkerhetskopia', 'Restore backup')
        : state === 'unsupported'
          ? t('Säker lagring saknas', 'Secure storage unavailable')
          : state === 'verify'
            ? t('Öppna inställningar', 'Open settings')
            : t('Lås upp ditt valv', 'Unlock your vault')
  return (
    <div class="gate">
      <header class="top">
        <a href={home} class="brand">
          <Mark />
          {brand.name}
        </a>
        <span class="badge">{t('Webbläsare', 'Browser')}</span>
        <div class="end flex">
          <Language lang={l} set={set} />
        </div>
      </header>
      <main class="gate-main">
        <div class="gate-intro">
          <span class="eyebrow">{t('Lokal lagring', 'Local storage')}</span>
          <h1>{t('Din driftvy i den här webbläsaren', 'Your wallboard in this browser')}</h1>
          <div>
            <Database />
            <p>
              {t(
                'Nyckel, mätvärden och incidenter sparas krypterat i denna profil. Ingen telemetri.',
                'Your key, readings and incidents are encrypted in this profile. No analytics.',
              )}
            </p>
          </div>
          <div>
            <ShieldCheck />
            <p>
              {t(
                'Din läsnyckel går direkt till UptimeRobot. Lösenfrasen lämnar aldrig enheten.',
                'Your read-only key goes directly to UptimeRobot. Your passphrase never leaves the device.',
              )}
            </p>
          </div>
          <div>
            <Monitor />
            <p>
              {t(
                'Håll fliken öppen och upplåst. Vid vila kan uppdateringar utebli.',
                'Keep the tab open and unlocked. Updates may stop during sleep.',
              )}
            </p>
          </div>
        </div>
        <section class="box login">
          <div class="symbol">
            <LockKeyhole />
          </div>
          <h2>{title}</h2>
          {state === 'unsupported' ? (
            <>
              <p>
                {t(
                  'Använd HTTPS och en webbläsare med IndexedDB, Web Crypto och Web Locks. Kontrollera privat läge och lagringsbehörighet.',
                  'Use HTTPS and a browser with IndexedDB, Web Crypto and Web Locks. Check private mode and storage permissions.',
                )}
              </p>
              <button onClick={() => void init()}>{t('Försök igen', 'Retry')}</button>
            </>
          ) : (
            <form
              key={state}
              onSubmit={(e) => {
                e.preventDefault()
                const f = e.currentTarget
                const entry = (id: string) => f.elements.namedItem(id) as HTMLInputElement | null
                const a = entry('phrase')!.value,
                  b = entry('repeat')?.value ?? '',
                  file = entry('file')?.files?.[0]
                f.reset()
                auth(a, b, file)
              }}
            >
              {create && (
                <p>
                  {state === 'new'
                    ? t(
                        'Välj minst 12 tecken. Lösenfrasen går inte att återställa. Om webbplatsdata rensas kan valvet försvinna.',
                        'Use at least 12 characters. There is no passphrase reset. Clearing site data can remove your vault.',
                      )
                    : t(
                        'Ange kopians lösenfras. Nyckeln måste anges separat efter återläsning.',
                        'Use the backup passphrase. Re-enter your API token separately after restore.',
                      )}
                </p>
              )}
              {state === 'restore' && (
                <label>
                  {t('Krypterad kopia', 'Encrypted backup')}
                  <input type="file" name="file" required />
                </label>
              )}
              <label>
                {t('Lösenfras', 'Passphrase')}
                <input
                  name="phrase"
                  type="password"
                  autoComplete="off"
                  disabled={busy}
                  minLength={12}
                  maxLength={512}
                  required
                />
              </label>
              {create && (
                <label>
                  {t('Bekräfta lösenfras', 'Confirm passphrase')}
                  <input
                    name="repeat"
                    type="password"
                    autoComplete="off"
                    disabled={busy}
                    minLength={12}
                    maxLength={512}
                    required
                  />
                </label>
              )}
              {error && (
                <div role="alert" class="warning">
                  {error}
                </div>
              )}
              <button disabled={busy} class="primary">
                {busy
                  ? t('Arbetar…', 'Working…')
                  : state === 'new'
                    ? t('Skapa valv', 'Create vault')
                    : state === 'restore'
                      ? t('Återläs', 'Restore')
                      : t('Lås upp', 'Unlock')}
                <ArrowRight />
              </button>
            </form>
          )}
          {create && (
            <button
              class="plain"
              disabled={busy}
              onClick={() => {
                mode(state === 'restore' ? 'new' : 'restore')
                fail('')
              }}
            >
              <FileUp />
              {state === 'restore'
                ? t('Skapa nytt valv', 'Create new vault')
                : t('Återläs säkerhetskopia', 'Restore backup')}
            </button>
          )}
          {s && (
            <div class="flex">
              <button
                onClick={() => {
                  fail('')
                  mode('screen')
                }}
              >
                {t('Tillbaka', 'Back')}
              </button>
              <button onClick={() => s.lock()}>{t('Lås', 'Lock')}</button>
            </div>
          )}
        </section>
      </main>
      <footer class="gate-links">
        <a href={home}>
          <ArrowLeft />
          {t('Startsida', 'Home')}
        </a>
        <a href={'../demo/#' + l}>{t('Prova demo', 'Try demo')}</a>
        <a href={home + 'guide/'}>{t('Installera lokalt', 'Install locally')}</a>
      </footer>
    </div>
  )
}
render(<Browser />, document.getElementById('root')!)
