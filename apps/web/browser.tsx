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
  Info,
  FileUp,
} from 'lucide-preact'
import '../../packages/views/common.css'
import { active } from '../../packages/core/engine.ts'
import { Wall, Mark } from '../../packages/views/Wall.tsx'
import { Language, usePageLanguage, siteHome } from '../../packages/views/Language.tsx'
import { languages, type Message } from '../../packages/contracts/language.ts'
import { tx } from '../../packages/views/format.ts'
import { brand } from '../../brand.ts'
import { Vault, blank, commit, exists, fresh, load, restore, vaultCapacity } from './vault.ts'
import { Session } from './session.ts'
import { Operator } from './Operator.tsx'
import { useSharing } from './mcp.ts'
import { ticker } from './runtime.ts'
import { Appearance } from '../../packages/views/Appearance.tsx'
import './operator.css'
function Browser() {
  const [gateLanguage, set] = usePageLanguage(languages)
  const [verificationLanguage, chooseVerification] = useState<typeof gateLanguage>()
  const [state, mode] = useState<
    'wait' | 'new' | 'unlock' | 'unsupported' | 'restore' | 'screen' | 'admin' | 'verify'
  >('wait')
  const ref = useRef<Session | null>(null)
  const [busy, wait] = useState(false),
    [error, fail] = useState<Message | ''>(''),
    [now, tick] = useState(Date.now())
  const [, refresh] = useState(0)
  const s = ref.current
  const m = s?.model
  const p = m && active(m)
  const l = (state === 'verify' ? verificationLanguage : undefined) ?? p?.lang ?? gateLanguage
  const t = tx(l)
  const sharing = useSharing(m, l, () => {
    const current = ref.current
    return current?.alive && current.leader && current.connected ? current.model : undefined
  })
  useEffect(() => {
    if (s) s.attendedScreen = state === 'screen'
  }, [state, s])
  const home = siteHome(l)
  const init = async () => {
    try {
      mode((await exists()) ? 'unlock' : 'new')
    } catch {
      mode('unsupported')
    }
  }
  useEffect(() => {
    void init()
  }, [])
  useEffect(() => {
    document.documentElement.lang = l
    document.title = brand.name + ' · ' + t('vault.browser')
  }, [l])
  useEffect(() => {
    if (s) return ticker(tick, p?.slow)
  }, [!!s, p?.slow])
  function locked() {
    sharing.stop()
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
        session = await Vault.unlock(raw, phrase)
      } else {
        if (raw !== undefined || phrase !== confirmation || phrase.length < 12) throw Error('phrase')
        const data = state === 'restore' && file ? await restore(file, phrase) : blank(l)
        const { e, key } = await fresh(phrase, data)
        await commit(undefined, e)
        session = { data, vault: new Vault(e, key) }
        void navigator.storage?.persist?.().catch(() => {})
      }
      const { data, vault } = session
      const instance = new Session(vault, data, () => refresh((n) => n + 1), locked)
      ref.current = instance
      tick(Date.now())
      mode(!data.token || !data.model.config.services.length ? 'admin' : 'screen')
    })()
      .catch((err) =>
        fail(
          err instanceof Error && err.message === 'phrase'
            ? 'vault.useMatchingPassphrasesOfAtLeast12'
            : state === 'new'
              ? 'vault.couldNotSaveCheckFreeSpaceAnd'
              : 'vault.couldNotUnlockCheckPassphraseFormatAnd',
        ),
      )
      .finally(() => wait(false))
  }
  if (state === 'wait') return <main class="pending">{t('vault.readingStorage')}</main>
  if (s && m && state === 'admin' && s.leader)
    return (
      <Operator
        api={{
          model: m,
          sharing,
          dispatch: (e) => s.dispatch(e, m),
          leave: () => mode('screen'),
          lock: () => s.lock(),
          browser: {
            connected: s.connected,
            bytes: s.bytes,
            capacity: vaultCapacity,
            persistent: s.persistent,
            connect: (key) => {
              sharing.stop()
              return s.connect(key)
            },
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
            {t('vault.browser')} · {p?.name}
          </span>
          {!s.leader && <span>{t('vault.viewerUsePrimaryTabForSettings')}</span>}
          <div class="end flex">
            <Appearance l={l} custom={!!p?.theme} />
            {sharing.enabled && (
              <button class="stop-mcp" onClick={sharing.stop}>
                {t('mcp.stop')}
              </button>
            )}
            {s.leader && (
              <button
                onClick={() => {
                  chooseVerification(undefined)
                  mode('verify')
                }}
              >
                <Settings />
                {t('vault.settings')}
              </button>
            )}
            <button onClick={() => s.lock()}>
              <LockKeyhole />
              {t('vault.lock')}
            </button>
          </div>
        </header>
        <Wall m={m} now={Math.max(now, Date.now())} mode="web" />
      </main>
    )
  const create = state === 'new' || state === 'restore'
  const title =
    state === 'new'
      ? t('vault.createYourVault')
      : state === 'restore'
        ? t('vault.restoreBackup')
        : state === 'unsupported'
          ? t('vault.secureStorageUnavailable')
          : state === 'verify'
            ? t('vault.openSettings')
            : t('vault.unlockYourVault')
  return (
    <div class="gate">
      <header class="top">
        <a href={home} class="brand">
          <Mark />
          {brand.name}
        </a>
        <span class="badge">{t('vault.browser')}</span>
        <div class="end flex">
          <Appearance l={l} />
          <Language
            lang={l}
            set={(code) => {
              if (state === 'verify') chooseVerification(code)
              else set(code)
            }}
          />
        </div>
      </header>
      <main class="gate-main">
        <div class="gate-intro">
          <span class="eyebrow">{t('vault.storageLabel')}</span>
          <h1>{t('vault.yourWallboardInThisBrowser')}</h1>
          <div>
            <Database />
            <p>{t('vault.yourKeyReadingsAndIncidentsAreEncrypted')}</p>
          </div>
          <div>
            <ShieldCheck />
            <p>{t('vault.yourReadOnlyKeyGoesDirectlyTo')}</p>
          </div>
          <div>
            <Monitor />
            <p>{t('vault.keepTheTabOpenAndUnlockedUpdates')}</p>
          </div>
          {location.hostname.endsWith('.github.io') && (
            <aside class="shared-host">
              <Info aria-hidden="true" />
              <div>
                <strong>{t('vault.preview')}</strong>
                <p>{t('vault.sharedHost')}</p>
                <a href={'../demo/?tour=1#' + l}>{t('vault.tryDemo')}</a>
                <a href={home + 'guide/#local'}>{t('vault.installLocally')}</a>
              </div>
            </aside>
          )}
        </div>
        <section class="box login">
          <div class="symbol">
            <LockKeyhole />
          </div>
          <h2>{title}</h2>
          {state === 'unsupported' ? (
            <>
              <p>{t('vault.useHTTPSAndABrowserWithIndexedDB')}</p>
              <button onClick={() => void init()}>{t('vault.retry')}</button>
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
                    ? t('vault.useAtLeast12CharactersThereIs')
                    : t('vault.useTheBackupPassphraseReEnterYour')}
                </p>
              )}
              {state === 'restore' && (
                <label>
                  {t('vault.encryptedBackup')}
                  <input type="file" name="file" required />
                </label>
              )}
              <label>
                {t('vault.passphrase')}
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
                  {t('vault.confirmPassphrase')}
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
                  {t(error)}
                </div>
              )}
              <button disabled={busy} class="primary">
                {busy
                  ? t('vault.working')
                  : state === 'new'
                    ? t('vault.createVault')
                    : state === 'restore'
                      ? t('vault.restore')
                      : t('vault.unlock')}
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
              {state === 'restore' ? t('vault.createNewVault') : t('vault.restoreBackup')}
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
                {t('vault.back')}
              </button>
              <button onClick={() => s.lock()}>{t('vault.lock')}</button>
            </div>
          )}
        </section>
      </main>
      <footer class="gate-links">
        <a href={home}>
          <ArrowLeft />
          {t('vault.home')}
        </a>
        <a href={'../demo/#' + l}>{t('vault.tryDemo')}</a>
        <a href={home + 'guide/#local'}>{t('vault.installLocally')}</a>
        <a href={'../translate/#' + (l === 'sv' ? 'sv' : 'en')}>{t('demo.translate')}</a>
      </footer>
    </div>
  )
}
render(<Browser />, document.getElementById('root')!)
