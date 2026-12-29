import { Activity, ArrowUpRight, CircleCheck, Layers, Radio, ShieldAlert, UserRound } from 'lucide-preact'
import { replay } from '../../fixtures/scenario.ts'
import type { Lang } from '../../packages/contracts/model.ts'
import { wall } from '../../packages/core/engine.ts'
import { tx, duration, stamp } from '../../packages/views/format.ts'

export type SceneMode = 'patrol' | 'incident' | 'recovery'

// Static extracts from the demo. No simulated clock or provider in the landing page bundle.
function Scene({ lang, seconds, selected }: { lang: Lang; seconds: number; selected: SceneMode }) {
  const { m, now } = replay(seconds, lang)
  const { mode, roots, closed } = wall(m, now)
  const t = tx(lang)
  const incident = mode === 'incident' ? roots[0] : closed
  const service = m.config.services.find((s) => s.id === incident?.monitor)
  const recovered = mode === 'recovery'
  const Symbol = recovered ? CircleCheck : incident ? ShieldAlert : Activity
  return (
    <div data-scene={mode} hidden={mode !== selected}>
      <div class="state-line">
        <span>
          <Symbol aria-hidden="true" />
          {incident && !recovered && <b>P{incident.priority}</b>}
          {t(recovered ? 'wall.recovered' : incident ? 'wall.confirmedOutage' : 'wall.patrol')}
        </span>
        <time>
          {stamp(now, 'UTC')} <small>UTC</small>
        </time>
      </div>
      {incident && service ? (
        <>
          <div class="state-center">
            <div>
              <div class="scene-label">
                <Layers aria-hidden="true" />
                {service.site}
              </div>
              <strong>{service.alias}</strong>
            </div>
            <div class="scene-clock">
              <div class="scene-label">{t(recovered ? 'wall.duration' : 'wall.elapsedImpact')}</div>
              <b>{duration((incident.end ?? now) - incident.start)}</b>
            </div>
          </div>
          <dl class="scene-actions">
            <div>
              <dt class="scene-label">
                <UserRound aria-hidden="true" />
                {t('wall.owner')}
              </dt>
              <dd>{service.owner}</dd>
            </div>
            <div>
              <dt class="scene-label">
                <ArrowUpRight aria-hidden="true" />
                {t('wall.nextAction')}
              </dt>
              <dd>{recovered ? t('wall.reviewTheIncident') : service.next}</dd>
            </div>
          </dl>
          <div class="scene-history">
            <span>
              {t('wall.lastOK')} <time>{stamp(incident.success, 'UTC')}</time>
            </span>
            <span>
              Start <time>{stamp(incident.start, 'UTC')}</time>
            </span>
            <span>
              {t(recovered ? 'wall.recovered' : 'wall.confirmed')}{' '}
              <time>{stamp(recovered ? incident.end : incident.confirmed, 'UTC')}</time>
            </span>
          </div>
        </>
      ) : (
        <div class="scene-list">
          <div class="scene-label">
            <Layers aria-hidden="true" />
            {m.config.services[0].site}
          </div>
          {m.config.services.slice(0, 3).map((s) => {
            const reading = m.observations.find((x) => x.id === s.id)!
            const samples = m.samples.find((x) => x.id === s.id)!.values
            if (reading.state !== 'UP' || !samples.every((n) => n !== null))
              throw Error('Incomplete patrol fixture')
            return (
              <div class="scene-service">
                <CircleCheck aria-label={reading.state} /> {s.alias}
                <svg viewBox="0 0 114 28" aria-hidden="true">
                  <polyline
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    fill="none"
                    points={samples.map((n, i) => [i * 6, 44 - n].join(',')).join(' ')}
                  />
                </svg>
                <time>{reading.latency} ms</time>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function Preview({
  lang,
  selected = 'incident',
  select,
}: {
  lang: Lang
  selected?: SceneMode
  select?: (mode: SceneMode) => void
}) {
  const en = lang === 'en'
  const t = tx(lang)
  return (
    <figure class="specimen">
      <svg class="orbit" viewBox="0 0 1000 800" aria-hidden="true" fill="none">
        <defs>
          <linearGradient id="wave" x1="0%" y1="50%" x2="90%" y2="10%">
            <stop stop-color="#6b52fc" />
            <stop offset=".48" stop-color="#256aff" />
            <stop offset="1" stop-color="#00b6b9" />
          </linearGradient>
        </defs>
        <g transform="rotate(-27 506 406)" stroke="url(#wave)">
          {[0, 1, 2, 3].map((i) => (
            <ellipse
              cx="506"
              cy="406"
              rx={505 - i * 29}
              ry={214 + i * 18}
              opacity={i === 0 ? '.65' : '.32'}
              stroke-width={i === 0 ? '1.5' : '1'}
            />
          ))}
          <g fill="url(#wave)">
            <circle cx="160" cy="562" r="7" />
            <circle cx="899" cy="272" r="6" />
            <circle cx="221" cy="210" r="4" />
          </g>
        </g>
      </svg>
      <div class="scene-frame">
        <div class="scene-panel" aria-live="polite" aria-atomic="true">
          {[5, 25, 155].map((seconds) => (
            <Scene lang={lang} seconds={seconds} selected={selected} />
          ))}
        </div>
      </div>
      <figcaption>
        <span>
          <Radio aria-hidden="true" />
          {t('wall.simulation')}
        </span>
        <div
          class="scene-switch"
          role="group"
          aria-label={en ? 'Display mode' : 'Visningsläge'}
          hidden={!select}
        >
          {(
            [
              [t('wall.patrol'), 'patrol'],
              ['Incident', 'incident'],
              [en ? 'Recovery' : 'Återställning', 'recovery'],
            ] as const
          ).map(([label, mode]) => (
            <button
              type="button"
              aria-pressed={mode === selected}
              data-preview={mode}
              onClick={select ? () => select(mode) : undefined}
            >
              {label}
            </button>
          ))}
        </div>
      </figcaption>
    </figure>
  )
}
