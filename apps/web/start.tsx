import { render } from 'preact'
import { useLayoutEffect, useState } from 'preact/hooks'
import { ArrowRight, Languages, Palette, Play, FolderOpen } from 'lucide-preact'
import { brand } from '../../brand.ts'
import { Mark } from '../../packages/views/Mark.tsx'
import { Appearance } from '../../packages/views/Appearance.tsx'
import { Language, siteLanguages, usePageLanguage } from '../../packages/views/Language.tsx'
import { Preview, type SceneMode } from './DemoPreview.tsx'
import '../../packages/views/common.css'
import '../../site/site.css'
import './start.css'

function Start() {
  const [lang, choose] = usePageLanguage(siteLanguages)
  const [scene, select] = useState<SceneMode>('incident')
  const t = (en: string, sv: string) => (lang === 'sv' ? sv : en)
  const title = t('Try', 'Prova')
  useLayoutEffect(() => {
    document.documentElement.lang = lang
    document.title = title + ' ' + brand.name + ' offline'
  }, [lang, title])
  const tools = [
    [
      'demo',
      Play,
      t('Run the demo', 'Starta demon'),
      t('Follow a fictional outage through recovery.', 'Följ ett fiktivt avbrott till återställning.'),
    ],
    [
      'theme',
      Palette,
      t('Design a theme', 'Skapa ett tema'),
      t('Preview your logo and company colours.', 'Prova logotyp och företagsfärger.'),
    ],
    [
      'translate',
      Languages,
      t('Help translate', 'Hjälp till att översätta'),
      t('Suggest a phrase or combine local drafts.', 'Föreslå en rad eller kombinera utkast.'),
    ],
  ] as const
  return (
    <div class="kit">
      <header class="mast wrap">
        <span class="brand">
          <Mark />
          {brand.name}
        </span>
        <div class="end flex">
          <Appearance l={lang} />
          <Language lang={lang} set={choose} available={siteLanguages} />
        </div>
      </header>
      <main class="hero-back">
        <div class="hero wrap">
          <div class="pitch">
            <span class="eyebrow">{t('Offline · No account needed', 'Offline · Inget konto krävs')}</span>
            <h1>
              {title} <em>{brand.name}</em>
            </h1>
            <nav class="kit-tools" aria-label={t('Offline tools', 'Fristående verktyg')}>
              {tools.map(([file, Icon, label, note]) => (
                <a key={file} href={'./' + brand.name + '-' + file + '.html#' + lang}>
                  <span class="kit-icon">
                    <Icon aria-hidden="true" />
                  </span>
                  <span>
                    <strong>{label}</strong>
                    <small>{note}</small>
                  </span>
                  <ArrowRight aria-hidden="true" />
                </a>
              ))}
            </nav>
          </div>
          <Preview lang={lang} selected={scene} select={select} />
        </div>
      </main>
      <footer class="wrap kit-info">
        <FolderOpen aria-hidden="true" />
        <p>
          {t(
            'Keep all four HTML files together. Save your work before using your browser’s Back button to return.',
            'Behåll de fyra HTML-filerna i samma mapp. Spara ditt arbete innan du går tillbaka med webbläsarens bakåtknapp.',
          )}
        </p>
        <span>
          {brand.name} · {brand.version}
        </span>
      </footer>
    </div>
  )
}
render(<Start />, document.getElementById('root')!)
