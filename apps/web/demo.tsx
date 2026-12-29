import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { Pause, Play, RotateCcw, StepForward, FlaskConical } from 'lucide-preact'
import '../../packages/views/common.css'
import { Wall, Mark } from '../../packages/views/Wall.tsx'
import { Language, usePageLanguage, siteHome } from '../../packages/views/Language.tsx'
import { languages } from '../../packages/contracts/language.ts'
import { replay, moments, branches, type Branch } from '../../fixtures/scenario.ts'
import { tour, tourSteps, examples } from '../../fixtures/patrol.ts'
import { duration, tx } from '../../packages/views/format.ts'
import { rotation, type Position } from '../../packages/core/rotation.ts'
import { wall } from '../../packages/core/engine.ts'
import { brand } from '../../brand.ts'
import { Appearance } from '../../packages/views/Appearance.tsx'
import './demo.css'
const q = new URLSearchParams(location.search)
const capture = q.has('frame')
const offline = location.protocol === 'file:'
function Demo() {
  const [l, language] = usePageLanguage(languages),
    t = tx(l)
  const [second, seek] = useState(capture ? Number(q.get('frame')) || 0 : 0)
  const [playing, play] = useState(!capture)
  const [four, showTour] = useState(q.get('tour') === '1')
  const [speed, rate] = useState(four ? 1 : 2)
  const [repeat, loop] = useState(true)
  const [branch, inject] = useState<Branch>('normal')
  const [scope, change] = useState('main')
  const [custom, set] = useState<Position>()
  const [isolated, disconnect] = useState(false)
  const { m, pos, now } = four ? tour(second, l) : replay(second, l, branch, scope)
  const steps = four ? tourSteps : moments
  const active = wall(m, now)
  if (!four && !capture && active.mode === 'patrol') m.stats = examples
  const selected = custom ? rotation(m, now, custom, undefined, 18) : pos
  useEffect(() => {
    if (custom && JSON.stringify(custom) !== JSON.stringify(selected)) set(selected)
  }, [selected, custom])
  useEffect(() => {
    document.documentElement.lang = l
    document.title = brand.name + ' · ' + t('demo.simulation')
  }, [l])
  useEffect(() => {
    if (!playing) return
    const timer = setInterval(
      () =>
        seek((n) => {
          if (n < 200) return n + 1
          if (!repeat) {
            play(false)
            return n
          }
          set(undefined)
          return 0
        }),
      1000 / speed,
    )
    return () => clearInterval(timer)
  }, [speed, playing, repeat])
  function jump(n: number) {
    set(undefined)
    seek(n)
    play(false)
  }
  const screen = (
    <Wall
      key={String(four) + scope}
      m={m}
      mode="demo"
      now={now}
      position={selected}
      setPosition={set}
      lost={isolated && second >= 60 && second < 65}
      capture={capture}
    />
  )
  if (capture) return <div class="capture">{screen}</div>
  return (
    <main class="demo">
      <nav class="demo-nav">
        <a class="brand" href={offline ? '#' + l : siteHome(l)}>
          <Mark />
          {brand.name}
        </a>
        <span class="tag">
          <FlaskConical />
          {t('demo.simulation')}
        </span>
        <div class="end flex">
          <Appearance l={l} />
          <Language lang={l} set={language} />
          {!offline && (
            <a class="btn primary" href={'../app/#' + l}>
              {t('demo.openApp')}
            </a>
          )}
        </div>
      </nav>
      <div class="stage">{screen}</div>
      <div class="transport">
        <div class="flex">
          <button
            class="primary"
            aria-label={playing ? t('demo.pause') : t('demo.play')}
            onClick={() => {
              if (second === 200) {
                set(undefined)
                seek(0)
              }
              play(!playing)
            }}
          >
            {playing ? <Pause /> : <Play />}
          </button>
          <button aria-label={t('demo.nextEvent')} onClick={() => jump(steps.find((n) => n > second) ?? 0)}>
            <StepForward />
          </button>
          <button
            aria-label={t('demo.reset')}
            onClick={() => {
              jump(0)
              inject('normal')
              change('main')
              disconnect(false)
            }}
          >
            <RotateCcw />
          </button>
          <output>{duration(second * 1000).slice(3)}</output>
          <input
            type="range"
            min="0"
            max="200"
            value={second}
            aria-label={t('demo.virtualTime')}
            onInput={(e) => jump(e.currentTarget.valueAsNumber)}
          />
          <select
            aria-label={t('demo.speed')}
            value={speed}
            onChange={(e) => rate(Number(e.currentTarget.value))}
          >
            {[1, 2, 4, 10].map((v) => (
              <option value={v}>{v}×</option>
            ))}
          </select>
          <label>
            <input type="checkbox" checked={repeat} onChange={() => loop(!repeat)} />
            {t('demo.repeat')}
          </label>
        </div>
        <div class="flex">
          <div class="demo-scenes" role="group" aria-label={t('demo.timeline')}>
            <button aria-current={active.mode === 'patrol' ? 'step' : undefined} onClick={() => jump(0)}>
              {t('demo.patrol')}
            </button>
            <button
              aria-current={active.lead?.priority === 2 ? 'step' : undefined}
              onClick={() => jump(four ? 53 : 25)}
            >
              P2 · {t('demo.outage')}
            </button>
            <button
              aria-current={active.lead?.priority === 1 ? 'step' : undefined}
              onClick={() => jump(four ? 68 : 35)}
            >
              P1 · {t('demo.takeover')}
            </button>
            <button aria-current={active.mode === 'recovery' ? 'step' : undefined} onClick={() => jump(150)}>
              {t('demo.recovery')}
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              showTour(!four)
              rate(four ? 2 : 1)
              change('main')
              inject('normal')
              disconnect(false)
              jump(0)
              play(true)
            }}
          >
            {four ? t('demo.fullScenario') : t('demo.fourSiteTour')}
          </button>
          {!four && (
            <>
              <select
                aria-label={t('demo.faultInjection')}
                value={branch}
                onChange={(e) => {
                  const b = e.currentTarget.value as Branch
                  inject(b)
                  jump(b === 'interrupt' ? 160 : b === 'normal' ? 0 : 150)
                }}
              >
                {branches.map((b, i) => (
                  <option value={b}>
                    {
                      [
                        t('demo.timeline'),
                        t('demo.newOutage'),
                        t('demo.history'),
                        t('demo.conflict'),
                        t('demo.unknown'),
                        t('demo.metadata'),
                        t('demo.skew'),
                      ][i]
                    }
                  </option>
                ))}
              </select>
              <label>
                <input
                  type="checkbox"
                  checked={scope === 'B'}
                  onChange={() => {
                    change(scope === 'B' ? 'main' : 'B')
                    set(undefined)
                  }}
                />
                {t('demo.onlyB')}
              </label>
              <button
                onClick={() => {
                  disconnect(true)
                  jump(60)
                }}
              >
                {t('demo.disconnectScreen')}
              </button>
            </>
          )}
        </div>
        <p>
          {t('demo.fictionalData')}{' '}
          {!offline && <a href={'../translate/#' + (l === 'sv' ? 'sv' : 'en')}>{t('demo.translate')}</a>}
        </p>
      </div>
    </main>
  )
}
render(<Demo />, document.getElementById('root')!)
