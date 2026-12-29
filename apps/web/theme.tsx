import { render } from 'preact'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Maximize2, Monitor, X } from 'lucide-preact'
import { brand } from '../../brand.ts'
import { type Lang, type Theme, themeSchema } from '../../packages/contracts/model.ts'
import { tx } from '../../packages/views/format.ts'
import { Language, langFromURL, Mark, Wall } from '../../packages/views/Wall.tsx'
import { standardTheme, themeStyle } from '../../packages/views/theme.ts'
import { Identity } from '../../packages/views/Identity.tsx'
import { replay } from '../../fixtures/scenario.ts'
import '../../packages/views/common.css'
import './operator.css'
import { ThemeForm } from './ThemeEditor.tsx'
import './studio.css'

const offline = location.protocol === 'file:'

function Example({ l, at, theme }: { l: Lang; at: number; theme: Theme }) {
  // Snapshot of the fictional rehearsal only. Never open a vault or a service session here.
  const snapshot = useMemo(() => {
    const snapshot = replay(at, l)
    // Keep a representative five services per site. This includes all three
    // affected services and avoids clipping the preview on a phone.
    const config = snapshot.m.config
    for (const profile of config.profiles)
      profile.scope = profile.views.flatMap((view) =>
        config.services
          .filter((s) => s.site === view.site && profile.scope.includes(s.id))
          .slice(0, 5)
          .map((s) => s.id),
      )
    return snapshot
  }, [at, l])
  const m = {
    ...snapshot.m,
    config: {
      ...snapshot.m.config,
      profiles: snapshot.m.config.profiles.map((profile) => ({ ...profile, theme })),
    },
  }
  return <Wall m={m} mode="demo" capture locked now={snapshot.now} position={snapshot.pos} />
}

function Designer() {
  const [l, language] = useState(langFromURL)
  const [theme, set] = useState(standardTheme)
  const [at, select] = useState(0)
  const modal = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [large, expand] = useState(false)
  const t = tx(l)
  const checked = themeSchema.safeParse(theme)
  const preview = checked.success ? checked.data : standardTheme
  function showPreview(button: HTMLButtonElement) {
    trigger.current = button
    expand(true)
  }
  useLayoutEffect(() => {
    if (large) modal.current?.showModal()
    else trigger.current?.focus({ preventScroll: true })
  }, [large])
  useEffect(() => {
    document.documentElement.lang = l
    document.title = brand.name + ' · ' + t('theme.displayTheme')
  }, [l])
  const identity = (
    <>
      <Mark />
      {brand.name}
    </>
  )
  const scenes = [
    { time: 0, name: t('demo.patrol') },
    { time: 35, name: 'P1 · ' + t('demo.outage') },
    { time: 150, name: t('demo.recovery') },
  ]
  const choices = (
    <div class="scenes" role="group" aria-label={t('theme.preview')}>
      {scenes.map((scene) => (
        <button key={scene.time} aria-pressed={at === scene.time} onClick={() => select(scene.time)}>
          {scene.name}
        </button>
      ))}
    </div>
  )
  const board = <Example l={l} at={at} theme={preview} />
  return (
    <div class="studio">
      <header class="studio-nav">
        {offline ? (
          <span class="brand">{identity}</span>
        ) : (
          <a class="brand" href={l === 'sv' ? '../' : '../en/'}>
            {identity}
          </a>
        )}
        <div class="end flex">
          {!offline && (
            <a class="btn" href={'../app/#' + l}>
              {t('demo.openApp')}
            </a>
          )}
          <Language lang={l} set={language} />
        </div>
      </header>
      <main>
        <div class="studio-title">
          <h1>{t('theme.buildTitle')}</h1>
          <p>{t('theme.start')}</p>
        </div>
        <div class="workbench">
          <section aria-label={t('theme.preview')} class="canvas">
            <div class="scene-controls">
              {choices}
              <button
                aria-label={t('theme.previewLarge')}
                title={t('theme.previewLarge')}
                onClick={(e) => showPreview(e.currentTarget)}
              >
                <Maximize2 aria-hidden="true" />
              </button>
            </div>
            <figure>
              <div class="studio-stage" inert>
                {board}
              </div>
              <figcaption>{t('theme.previewExampleData')}</figcaption>
            </figure>
            <p>{t('theme.previewHint')}</p>
            <details class="instructions">
              <summary>
                <Monitor aria-hidden="true" />
                {t('theme.instructions')}
              </summary>
              <p>{t('theme.useFile')}</p>
            </details>
          </section>
          <section class="theme-editor box" aria-labelledby="edit">
            <h2 id="edit">{t('theme.controls')}</h2>
            <p>{t('theme.draftHint')}</p>
            <button
              type="button"
              class="mini-preview"
              style={themeStyle(preview)}
              onClick={(e) => showPreview(e.currentTarget)}
            >
              <Identity theme={preview} />
              <span>
                <Maximize2 aria-hidden="true" />
                {t('theme.preview')}
              </span>
            </button>
            <ThemeForm l={l} theme={theme} set={set} />
          </section>
        </div>
      </main>
      <dialog ref={modal} aria-label={t('theme.previewExampleData')} onClose={() => expand(false)}>
        {large && (
          <>
            <div class="scene-controls">
              {choices}
              <button
                type="button"
                aria-label={t('theme.closePreview')}
                onClick={() => modal.current?.close()}
              >
                <X aria-hidden="true" />
              </button>
            </div>
            <div class="large-stage">{board}</div>
          </>
        )}
      </dialog>
    </div>
  )
}
render(<Designer />, document.getElementById('root')!)
