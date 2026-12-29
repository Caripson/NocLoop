import { useState, type Dispatch, type StateUpdater } from 'preact/hooks'
import {
  Activity,
  Check,
  CircleCheck,
  ImagePlus,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Download,
} from 'lucide-preact'
import { themeSchema, type Theme, type Profile, type Lang } from '../../packages/contracts/model.ts'
import { tx } from '../../packages/views/format.ts'
import { standardTheme, themeStyle } from '../../packages/views/theme.ts'
import { useDark } from '../../packages/views/Appearance.tsx'
import { Identity } from '../../packages/views/Identity.tsx'
import { renderLogo, exportTheme, importTheme } from './logo.ts'
import { download } from './files.ts'
import type { Props } from './Operator.tsx'
import './theme.css'

const hex = (text: string) => /^#[0-9a-f]{6}$/i.test(text)
export function ThemeEditor(props: Props) {
  const c = props.api.model.config,
    t = tx(props.l)
  const [id, select] = useState(c.active)
  const p = c.profiles.find((v) => v.id === id) ?? c.profiles[0]
  return (
    <section class="box theme-editor">
      <div class="theme-heading">
        <h2>{t('theme.displayTheme')}</h2>
        <select
          aria-label={t('theme.screenProfile')}
          value={p.id}
          onChange={(e) => select(e.currentTarget.value)}
        >
          {c.profiles.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
              {v.id === c.active ? ' ✓' : ''}
            </option>
          ))}
        </select>
      </div>
      <Editor key={JSON.stringify([p.id, p.theme])} {...props} profile={p} />
    </section>
  )
}

function Editor({ api, profile, l, run }: Props & { profile: Profile }) {
  const dark = useDark()
  const [fixed, setFixed] = useState<Theme | undefined>(profile.theme)
  const fallback: Theme = {
    ...standardTheme,
    background: dark ? '#0b1322' : '#ffffff',
    accent: dark ? '#9fbfff' : '#2852d7',
  }
  const set: Dispatch<StateUpdater<Theme>> = (value) =>
    setFixed((prev) => (typeof value === 'function' ? value(prev ?? fallback) : value))
  function save(saved: Theme) {
    void run(() =>
      api.dispatch({
        type: 'theme',
        target: profile.id,
        theme: fixed ? saved : null,
        by: 'Operator',
        note: tx(l)('theme.displayTheme'),
      }),
    )
  }
  return (
    <ThemeForm
      l={l}
      theme={fixed ?? fallback}
      set={set}
      save={save}
      reset={() => setFixed(undefined)}
      following={!fixed}
    />
  )
}

type ThemeFields = {
  l: Lang
  theme: Theme
  set: Dispatch<StateUpdater<Theme>>
  save?: (value: Theme) => void
  reset?: () => void
  following?: boolean
}
export function ThemeForm({ l, theme, set, save, reset, following }: ThemeFields) {
  const t = tx(l)
  const [failed, fail] = useState(false),
    [busy, wait] = useState(false)
  const [fileStatus, notify] = useState<'invalid' | 'preview' | 'downloaded'>()
  function change(patch: Partial<Theme>) {
    notify(undefined)
    set((prev) => ({ ...prev, ...patch }))
  }
  const colors = {
    background: hex(theme.background) ? theme.background : standardTheme.background,
    accent: hex(theme.accent) ? theme.accent : standardTheme.accent,
  }
  const palette = themeStyle({ ...theme, ...colors })!
  const valid = themeSchema.safeParse(theme)
  const presets = [
    [t('theme.graphite'), '#101419', '#a9c5ff'],
    [t('theme.ocean'), '#09243c', '#7ce2f9'],
    [t('theme.forest'), '#0b2924', '#aceda0'],
    [t('theme.light'), '#faf8f3', '#83321e'],
  ]
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (busy || !valid.success) return
        if (save) save(valid.data)
        else {
          download(exportTheme(valid.data), 'theme.json')
          notify('downloaded')
        }
      }}
    >
      {save && (
        <div class="theme-preview" style={palette} aria-label={t('theme.preview')} role="group">
          <div class="sample-head">
            <Identity theme={theme} />
            <b>
              <Activity />
              {t('theme.patrol')}
            </b>
            <span>09:00:12</span>
          </div>
          <div class="sample-body">
            <strong>{t('theme.overview')}</strong>
            <div>
              <CircleCheck />
              {t('theme.healthy')}
            </div>
            <div>
              <ShieldAlert />
              {t('theme.down')}
            </div>
          </div>
          <div class="sample-caption">{t('theme.previewExampleData')}</div>
        </div>
      )}
      {following && (
        <p class="theme-following">
          <strong>{t('theme.follow')}</strong> · {t('theme.auto')}
        </p>
      )}
      <div class="presets">
        {presets.map(([label, background, accent]) => {
          const selected = !following && theme.background === background && theme.accent === accent
          return (
            <button
              type="button"
              aria-pressed={selected}
              key={label}
              onClick={() => change({ background, accent })}
            >
              <span style={{ background, color: accent }}>{selected ? <Check /> : <Activity />}</span>
              {label}
            </button>
          )
        })}
      </div>
      <div class="grid">
        {(['background', 'accent'] as const).map((field) => {
          const label = field === 'accent' ? t('theme.accentColor') : t('theme.background')
          return (
            <div key={field} class="theme-color">
              <label for={'theme-' + field}>{label}</label>
              <div>
                <input
                  type="color"
                  aria-label={label + ' ' + t('theme.picker')}
                  value={colors[field]}
                  onInput={(e) => change({ [field]: e.currentTarget.value })}
                />
                <input
                  id={'theme-' + field}
                  type="text"
                  name={field}
                  maxLength={7}
                  spellcheck={false}
                  autoComplete="off"
                  value={theme[field]}
                  aria-invalid={!hex(theme[field])}
                  onInput={(e) => change({ [field]: e.currentTarget.value })}
                />
              </div>
            </div>
          )
        })}
      </div>
      {palette['--patrol'] !== colors.accent.toLowerCase() && (
        <div class="info">
          {t('theme.forReadabilityTheAccentIsDisplayedAs')} {palette['--patrol']}
        </div>
      )}
      <div class="grid">
        <label>
          {t('theme.companyNameOnScreen')}
          <input
            name="displayTitle"
            value={theme.title}
            maxLength={36}
            autoComplete="off"
            onInput={(e) => change({ title: e.currentTarget.value })}
          />
        </label>
        <div class="logo-select">
          <label for="profile-logo">
            {t('theme.logo')}
            <span class="btn">
              <ImagePlus />
              {theme.logo ? t('theme.replaceLogo') : t('theme.addLogo')}
            </span>
          </label>
          <input
            type="file"
            id="profile-logo"
            disabled={busy}
            accept="image/png,image/jpeg,image/webp"
            onChange={async (event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (!file) return
              wait(true)
              fail(false)
              try {
                change({ logo: await renderLogo(file) })
              } catch {
                fail(true)
              } finally {
                wait(false)
              }
            }}
          />
        </div>
      </div>
      {theme.logo && (
        <div class="flex">
          <label class="check">
            <input
              type="checkbox"
              checked={theme.plate}
              onChange={(e) => change({ plate: e.currentTarget.checked })}
            />
            {t('theme.whiteBackingForTheLogo')}
          </label>
          <button
            type="button"
            class="plain"
            disabled={busy}
            onClick={() => {
              fail(false)
              change({ logo: null, plate: false })
            }}
          >
            <Trash2 />
            {t('theme.removeLogo')}
          </button>
        </div>
      )}
      {failed && (
        <div class="warning" role="alert">
          {t('theme.cannotReadTheImageChooseASmaller')}
        </div>
      )}
      {!valid.success && (
        <div role="alert" class="warning">
          {t('theme.useSixHexDigitsAfterAndA')}
        </div>
      )}
      <p>{t('theme.useAPNGJPEGOrWebPUp')}</p>
      {!save && <p class="file-note">{t('theme.fileNotice')}</p>}
      <div class="flex theme-actions">
        <button class="primary" disabled={!valid.success || busy}>
          {!save && <Download aria-hidden="true" />}
          {t(save ? 'theme.saveTheme' : 'theme.download')}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (reset) reset()
            else set(standardTheme)
            notify(undefined)
            fail(false)
          }}
        >
          <RotateCcw />
          {t('theme.restoreDefault')}
        </button>
      </div>
      <details class="theme-transfer">
        <summary>{t(save ? 'theme.move' : 'theme.open')}</summary>
        {save && (
          <>
            <p>{t('theme.fileNotice')}</p>
            <button
              type="button"
              disabled={busy || !valid.success}
              onClick={() => download(exportTheme(theme), 'theme.json')}
            >
              <Download aria-hidden="true" />
              {t('theme.download')}
            </button>
          </>
        )}
        <label>
          {t('theme.open')}
          <input
            name="themeFile"
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={async (event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (!file) return
              wait(true)
              try {
                const next = await importTheme(file)
                set(next)
                fail(false)
                notify('preview')
              } catch {
                notify('invalid')
              } finally {
                wait(false)
              }
            }}
          />
        </label>
      </details>
      {fileStatus === 'downloaded' && (
        <p class="info" role="status">
          {t('theme.useFile')}
        </p>
      )}
      {fileStatus === 'preview' && (
        <p class="info" role="status">
          {t(save ? 'theme.previewImported' : 'theme.openedFile')}
        </p>
      )}
      {fileStatus === 'invalid' && (
        <p class="warning" role="alert">
          {t('theme.invalidFile')}
        </p>
      )}
    </form>
  )
}
