import { ArrowUpRight, Cable, ShieldCheck } from 'lucide-preact'
import { active } from '../../packages/core/engine.ts'
import { tx } from '../../packages/contracts/language.ts'
import { stamp } from '../../packages/views/format.ts'
import type { Props } from './Operator.tsx'
import './mcp.css'

export function McpSettings({ api, l }: Props) {
  const t = tx(l)
  const { sharing: s, model } = api
  const p = active(model)
  const on = s.mode === 'desktop' || s.mode === 'web'
  const path = (l === 'sv' ? 'sv/' : '') + 'guide/#mcp'
  return (
    <section class="box mcp-panel">
      <div class="mcp-title">
        <h2>{t('mcp.title')}</h2>
        <span class={on ? 'mcp-on' : 'badge'} role="status">
          {on
            ? t('mcp.active') + ' · ' + (s.mode === 'web' ? 'WebMCP' : 'MCP')
            : s.mode === 'waiting'
              ? '…'
              : t('mcp.off')}
        </span>
      </div>
      <p>{t('mcp.summary')}</p>
      {p.scope.length > 0 && (
        <details>
          <summary>
            {t('mcp.map')} · {p.scope.length}
          </summary>
          <ol>
            {p.scope.map((id) => (
              <li>{model.config.services.find((service) => service.id === id)?.alias}</li>
            ))}
          </ol>
        </details>
      )}
      <div class="info">
        <ShieldCheck aria-hidden="true" />
        <span>{t('mcp.privacy')}</span>
      </div>
      {s.mode === 'failed' && (
        <p class="warning" role="alert">
          {t('mcp.failure')}
        </p>
      )}
      {!s.canStart && <p role="status">{t(on ? 'mcp.paused' : 'mcp.unavailable')}</p>}
      {s.enabled ? (
        <>
          {s.lastRead ? (
            <p class="info" role="status">
              <Cable aria-hidden="true" />
              <span>
                {t('mcp.reads')} · {s.lastRead.count}
                <br />
                <code>{s.lastRead.name}</code> · {stamp(s.lastRead.at, p.zone)} {p.zone}
              </span>
            </p>
          ) : (
            <p role="status">{t(on ? 'mcp.try' : 'mcp.wait')}</p>
          )}
          <button onClick={s.stop}>{t('mcp.stop')}</button>
        </>
      ) : (
        <>
          <div class="mcp-channel">
            <h3>{t('mcp.desktop')}</h3>
            <p>{t('mcp.steps')}</p>
            <code>npm run --silent mcp:config</code>
            <div class="flex">
              <button class="primary" disabled={!s.canStart} onClick={() => s.start('desktop')}>
                <Cable />
                {t('mcp.open')}
              </button>
              <a
                href={(api.browser ? '../' : 'https://caripson.github.io/NocLoop/') + path}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('mcp.help')} <ArrowUpRight aria-hidden="true" />
              </a>
            </div>
          </div>
          {s.hasWeb && (
            <div class="mcp-channel">
              <h3>{t('mcp.web')}</h3>
              <p>{t('mcp.webNote')}</p>
              <button disabled={!s.canStart} onClick={() => s.start('web')}>
                {t('mcp.enable')}
              </button>
            </div>
          )}
        </>
      )}
      <p>{t('mcp.window')}</p>
    </section>
  )
}
