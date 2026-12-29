import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { Pause, Play, RotateCcw, StepForward, FlaskConical } from 'lucide-preact'
import '../../packages/views/common.css'
import { Wall, Language, Mark, langFromURL } from '../../packages/views/Wall.tsx'
import { replay, moments, branches, type Branch } from '../../fixtures/scenario.ts'
import { duration, tx } from '../../packages/views/format.ts'
import { rotation, type Position } from '../../packages/core/rotation.ts'
import { brand } from '../../brand.ts'
import './demo.css'
const q = new URLSearchParams(location.search)
const capture = q.has('frame')
const offline = location.protocol === 'file:'
function Demo() {
  const [l, language] = useState(langFromURL()),
    t = tx(l)
  const [second, seek] = useState(capture ? Number(q.get('frame')) || 0 : 0)
  const [playing, play] = useState(!capture)
  const [speed, rate] = useState(2)
  const [repeat, loop] = useState(true)
  const [branch, inject] = useState<Branch>('normal')
  const [scope, change] = useState('main')
  const [custom, set] = useState<Position>()
  const [isolated, disconnect] = useState(false)
  const { m, pos, now } = replay(second, l, branch, scope)
  const selected = custom ? rotation(m, now, custom, undefined, 18) : pos
  useEffect(() => {
    if (custom && JSON.stringify(custom) !== JSON.stringify(selected)) set(selected)
  }, [selected, custom])
  useEffect(() => {
    document.documentElement.lang = l
    document.title = brand.name + ' · ' + t('Simulering', 'Simulation')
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
        <a class="brand" href={offline ? '#' : l === 'sv' ? '../' : '../en/'}>
          <Mark />
          {brand.name}
        </a>
        <span class="tag">
          <FlaskConical />
          {t('Simulering', 'Simulation')}
        </span>
        <div class="end flex">
          <Language lang={l} set={language} />
          {!offline && (
            <a class="btn primary" href={'../app/#' + l}>
              {t('Öppna appen', 'Open app')}
            </a>
          )}
        </div>
      </nav>
      <div class="stage">{screen}</div>
      <div class="transport">
        <div class="flex">
          <button
            class="primary"
            aria-label={playing ? t('Pausa', 'Pause') : t('Spela', 'Play')}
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
          <button
            aria-label={t('Nästa händelse', 'Next event')}
            onClick={() => jump(moments.find((n) => n > second) ?? 0)}
          >
            <StepForward />
          </button>
          <button
            aria-label={t('Börja om', 'Reset')}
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
            aria-label={t('Virtuell tid', 'Virtual time')}
            onInput={(e) => jump(e.currentTarget.valueAsNumber)}
          />
          <select
            aria-label={t('Hastighet', 'Speed')}
            value={speed}
            onChange={(e) => rate(Number(e.currentTarget.value))}
          >
            {[1, 2, 4, 10].map((v) => (
              <option value={v}>{v}×</option>
            ))}
          </select>
          <label>
            <input type="checkbox" checked={repeat} onChange={() => loop(!repeat)} />
            {t('Upprepa', 'Repeat')}
          </label>
        </div>
        <div class="flex">
          <button onClick={() => jump(0)}>{t('Patrull', 'Patrol')}</button>
          <button onClick={() => jump(25)}>P2 · {t('Avbrott', 'Outage')}</button>
          <button onClick={() => jump(35)}>P1 · {t('Övertagande', 'Takeover')}</button>
          <button onClick={() => jump(150)}>{t('Återställning', 'Recovery')}</button>
          <select
            aria-label={t('Feltest', 'Fault injection')}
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
                  (l === 'sv'
                    ? [
                        'Standardförlopp',
                        'Nytt avbrott',
                        'Historiskt glapp',
                        'Motstridiga data',
                        'Okänd mättid',
                        'Metadata saknas',
                        'Klockfel',
                      ]
                    : [
                        'Default timeline',
                        'New outage',
                        'History gap',
                        'Conflict',
                        'Unknown probe time',
                        'Missing metadata',
                        'Clock drift',
                      ])[i]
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
            {t('Bara B', 'Only B')}
          </label>
          <button
            onClick={() => {
              disconnect(true)
              jump(60)
            }}
          >
            {t('Koppla ned skärm', 'Disconnect screen')}
          </button>
        </div>
        <p>
          {t(
            'Fiktiva data · 50 mätpunkter · 2 kunder · 3 platser. Klockan visar simulerad tid.',
            'Fictional data · 50 monitors · 2 customers · 3 sites. The clock shows simulated time.',
          )}
        </p>
      </div>
    </main>
  )
}
render(<Demo />, document.getElementById('root')!)
