import { useState } from 'preact/hooks'
import { Activity, Check, CircleCheck, ImagePlus, RotateCcw, ShieldAlert, Trash2 } from 'lucide-preact'
import { themeSchema, type Theme, type Profile } from '../../packages/contracts/model.ts'
import { tx } from '../../packages/views/format.ts'
import { standardTheme, themeStyle } from '../../packages/views/theme.ts'
import { Identity } from '../../packages/views/Identity.tsx'
import { renderLogo } from './logo.ts'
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
        <h2>{t('Skärmtema', 'Display theme')}</h2>
        <select
          aria-label={t('Skärmprofil', 'Screen profile')}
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
      <Editor key={p.id} {...props} profile={p} />
    </section>
  )
}

function Editor({ api, profile, l, run }: Props & { profile: Profile }) {
  const t = tx(l)
  const [theme, set] = useState<Theme>(profile.theme ?? standardTheme)
  const [failed, fail] = useState(false),
    [busy, wait] = useState(false)
  function change(patch: Partial<Theme>) {
    set((prev) => ({ ...prev, ...patch }))
  }
  const colors = {
    background: hex(theme.background) ? theme.background : standardTheme.background,
    accent: hex(theme.accent) ? theme.accent : standardTheme.accent,
  }
  const palette = themeStyle({ ...theme, ...colors })!
  const valid = themeSchema.safeParse(theme)
  const presets = [
    [t('Grafit', 'Graphite'), '#101419', '#a9c5ff'],
    [t('Hav', 'Ocean'), '#09243c', '#7ce2f9'],
    [t('Skog', 'Forest'), '#0b2924', '#aceda0'],
    [t('Ljus', 'Light'), '#faf8f3', '#83321e'],
  ]
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (busy || !valid.success) return
        void run(async () => {
          const config = structuredClone(api.model.config)
          const p = config.profiles.find((v) => v.id === profile.id)!
          const saved = valid.data
          if (JSON.stringify(saved) === JSON.stringify(standardTheme)) delete p.theme
          else p.theme = saved
          await api.dispatch({
            type: 'configure',
            config,
            by: 'Operator',
            note: t('Skärmtema', 'Display theme'),
          })
        })
      }}
    >
      <div class="theme-preview" style={palette} aria-label={t('Förhandsvisning', 'Preview')} role="group">
        <div class="sample-head">
          <Identity theme={theme} />
          <b>
            <Activity />
            {t('Patrull', 'Patrol')}
          </b>
          <span>09:00:12</span>
        </div>
        <div class="sample-body">
          <strong>{t('Översikt', 'Overview')}</strong>
          <div>
            <CircleCheck />
            {t('I drift', 'Healthy')}
          </div>
          <div>
            <ShieldAlert />
            {t('Avbrott', 'Down')}
          </div>
        </div>
        <div class="sample-caption">{t('Förhandsvisning · exempeldata', 'Preview · example data')}</div>
      </div>
      <div class="presets">
        {presets.map(([label, background, accent]) => {
          const selected = theme.background === background && theme.accent === accent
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
          const label = field === 'accent' ? t('Accentfärg', 'Accent color') : t('Bakgrund', 'Background')
          return (
            <div key={field} class="theme-color">
              <label for={'theme-' + field}>{label}</label>
              <div>
                <input
                  type="color"
                  aria-label={label + ' ' + t('färgväljare', 'picker')}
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
          {t('För bättre kontrast visas accentfärgen som', 'For readability, the accent is displayed as')}{' '}
          {palette['--patrol']}
        </div>
      )}
      <div class="grid">
        <label>
          {t('Företagsnamn på skärmen', 'Company name on screen')}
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
            {t('Logotyp', 'Logo')}
            <span class="btn">
              <ImagePlus />
              {theme.logo ? t('Byt logotyp', 'Replace logo') : t('Lägg till logotyp', 'Add logo')}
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
            {t('Vit bakgrund under logotypen', 'White backing for the logo')}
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
            {t('Ta bort logotyp', 'Remove logo')}
          </button>
        </div>
      )}
      {failed && (
        <div class="warning" role="alert">
          {t(
            'Kunde inte läsa bilden. Välj en mindre PNG, JPEG eller WebP.',
            'Cannot read the image. Choose a smaller PNG, JPEG or WebP.',
          )}
        </div>
      )}
      {!valid.success && (
        <div role="alert" class="warning">
          {t(
            'Ange sexsiffrig hexkod med # och ett publikt namn utan kontaktuppgifter.',
            'Use six hex digits after # and a public name without contact details.',
          )}
        </div>
      )}
      <p>
        {t(
          'PNG, JPEG eller WebP upp till 4 MB. Bilden skalas ned på enheten. Använd en logotyp som får visas på den här skärmen. Den följer inte med i rapporter.',
          'Use a PNG, JPEG or WebP up to 4 MB. Your device resizes the image. Choose a logo approved for this display. Reports exclude it.',
        )}
      </p>
      <div class="flex theme-actions">
        <button class="primary" disabled={!valid.success || busy}>
          {t('Spara tema', 'Save theme')}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            set(standardTheme)
            fail(false)
          }}
        >
          <RotateCcw />
          {t('Återställ standard', 'Restore default')}
        </button>
      </div>
    </form>
  )
}
