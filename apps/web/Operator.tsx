import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import {
  ArrowRight,
  Monitor,
  Download,
  LockKeyhole,
  Plus,
  Trash2,
  Check,
  Activity,
  FileText,
  Server,
  Layers,
  ArrowUp,
  Palette,
} from 'lucide-preact'
import { active, health, mapping, queue, select } from '../../packages/core/engine.ts'
import { civil, instantFor } from '../../packages/core/calendar.ts'
import {
  command,
  configSchema,
  type Audience,
  type Lang,
  type Model,
  type Packet,
  type Profile,
  type Service,
} from '../../packages/contracts/model.ts'
import { duration, reason, stamp, tx } from '../../packages/views/format.ts'
import { Mark, labels, Spark } from '../../packages/views/Wall.tsx'
import { project, htmlReport, textReport } from '../../packages/views/evidence.ts'
import { brand } from '../../brand.ts'
import { download, preview, url, release, raster } from './export.ts'
import type { Operator as API } from './runtime.ts'
import { ThemeEditor } from './ThemeEditor.tsx'
type Run = (task: () => Promise<void>, success?: string) => Promise<void>
export type Props = { api: API; l: Lang; run: Run }
const value = (form: HTMLFormElement, key: string) => String(new FormData(form).get(key) ?? '').trim()
const fields = (t: ReturnType<typeof tx>) => ({
  alias: t('Publikt tjänstenamn', 'Public service alias'),
  site: t('Plats', 'Site'),
  group: t('Publikt gruppnamn', 'Public group name'),
  owner: t('Ansvarig roll', 'Owner role'),
  next: t('Nästa åtgärd', 'Next action'),
  supplier: t('Leverantörsalias', 'Supplier alias'),
  customer: t('Kund', 'Customer'),
  contract: t('Kundnummer', 'Account number'),
  supplierId: t('Tjänste-ID', 'Service ID'),
  contact: t('Mottagare', 'Recipient'),
  route: t('Supportväg', 'Support channel'),
  escalation: t('Eskalering', 'Escalation'),
  sla: 'SLA',
  slo: 'SLO',
  window: t('Rapportperiod', 'Reporting window'),
})
function OperatorFields({ l }: { l: Lang }) {
  const t = tx(l)
  return (
    <div class="grid">
      <label>
        {t('Operatör', 'Operator')}
        <input name="by" maxLength={80} required />
      </label>
      <label>
        {t('Anledning eller notering', 'Reason or note')}
        <input name="note" maxLength={80} required />
      </label>
    </div>
  )
}
function Source({ api, l, run }: Props) {
  const t = tx(l),
    m = api.model,
    b = api.browser
  const [ids, pick] = useState(m.config.services.map((s) => s.id))
  const [query, filter] = useState('')
  const available = m.observations.filter((o) => o.name.toLowerCase().includes(query.toLowerCase()))
  const configured = m.config.services
  return (
    <>
      <div class="box">
        <h2>
          UptimeRobot <span class="tagline">v3 · GET</span>
        </h2>
        <p>
          {b
            ? t(
                'Din nyckel skickas direkt till UptimeRobot. Den sparas krypterad i valvet. ' +
                  brand.name +
                  ' kan inte kontrollera nyckelns behörighetsnivå. Använd bara en skrivskyddad nyckel för samma konto.',
                'The token goes directly to UptimeRobot and is encrypted in your vault. ' +
                  brand.name +
                  ' cannot inspect its permissions. Only use a read-only key for the same account.',
              )
            : t(
                'Nyckeln hanteras av den lokala tjänsten. Byt den med npm run setup:local när tjänsten är avstängd.',
                'The companion manages credentials. Rotate using npm run setup:local with the service stopped.',
              )}
        </p>
        {b && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const f = e.currentTarget,
                key = value(f, 'token')
              f.reset()
              void run(() => b.connect(key), t('Hämtar mätpunkter…', 'Loading monitors…'))
            }}
          >
            <label>
              {b.connected
                ? t('Byt skrivskyddad nyckel', 'Rotate read-only token')
                : t('Skrivskyddad API-nyckel', 'Read-only API key')}
              <input type="password" autoComplete="off" name="token" minLength={8} maxLength={512} required />
            </label>
            <label class="check">
              <input type="checkbox" required />
              {t('Jag har valt en skrivskyddad nyckel.', 'I selected a read-only key.')}
            </label>
            <button class="primary">
              {t('Anslut', 'Connect')}
              <ArrowRight />
            </button>
          </form>
        )}
        {!m.error && !m.observations.length && (
          <p>{t('Inga mätpunkter hittades på det anslutna kontot.', 'No monitors found on this account.')}</p>
        )}
        <div class="info">
          {t('Senaste hämtning', 'Last sync')} · {stamp(m.last, active(m).zone, true)} ·{' '}
          {t('Kvar i lokal budget', 'Local budget left')} {m.remaining}/{m.config.budget}
        </div>
        {m.optional && (
          <p>
            {t('Kompletterande data', 'Optional data')} · {reason(m.optional, l)}
          </p>
        )}
      </div>
      {m.observations.length > 0 && (
        <div class="box">
          <h2>
            {t('Välj tjänster', 'Select services')} · {ids.length}
          </h2>
          <p>
            {t(
              'Mätpunkternas namn blir skärmens alias. Kontrollera namn och ansvariga i tjänstekatalogen innan du visar skärmen offentligt.',
              'Monitor names become public aliases. Review names and owners in the directory before public display.',
            )}
          </p>
          {!!configured.length && (
            <p class="info">
              {t(
                'Nya tjänster visas först när du väljer dem under Skärmar.',
                'To display new services, select them under Displays after saving.',
              )}
            </p>
          )}
          <div class="flex">
            <input
              type="search"
              aria-label={t('Sök mätpunkt', 'Search monitors')}
              placeholder={t('Sök mätpunkt', 'Search monitors')}
              onInput={(e) => filter(e.currentTarget.value)}
            />
            <button onClick={() => pick(m.observations.slice(0, 200).map((o) => o.id))}>
              {t('Välj alla', 'Select all')}
            </button>
            <button onClick={() => pick([])}>{t('Rensa urval', 'Clear selection')}</button>
          </div>
          <div class="checklist">
            {available.map((o) => (
              <label key={o.id} class="check">
                <input
                  type="checkbox"
                  checked={ids.includes(o.id)}
                  onChange={() => pick(ids.includes(o.id) ? ids.filter((i) => i !== o.id) : [...ids, o.id])}
                />
                {o.name}
                <span class="end">{o.state}</span>
              </label>
            ))}
          </div>
          <button
            class="primary"
            disabled={!ids.length}
            onClick={() =>
              run(async () => {
                const services = m.observations
                  .filter((o) => ids.includes(o.id))
                  .map((o) => configured.find((s) => s.id === o.id) ?? mapping(o, l))
                const config = select(m, services)
                await api.dispatch({ type: 'configure', config, by: 'Operator', note: 'Monitor selection' })
                api.leave()
              })
            }
          >
            {t('Starta driftvy', 'Start wallboard')}
            <Monitor />
          </button>
        </div>
      )}
    </>
  )
}
function Maintenance({
  current,
  displayZone,
  l,
}: {
  current: Service['maintenance']
  displayZone: string
  l: Lang
}) {
  const t = tx(l)
  const device = Intl.DateTimeFormat().resolvedOptions().timeZone
  const [zone, setZone] = useState(current?.zone ?? displayZone)
  const [dates, setDates] = useState({
    from: current ? civil(current.from, zone) : '',
    to: current ? civil(current.to, zone) : '',
  })
  const zones = Array.from(new Set([zone, displayZone, device, 'UTC', ...(current ? [current.zone] : [])]))
  let summary = '',
    invalid = false
  if (dates.from && dates.to) {
    try {
      const start = instantFor(dates.from, zone),
        end = instantFor(dates.to, zone)
      if (start >= end) throw Error()
      summary =
        civil(start, 'UTC').replace('T', ' ') +
        ' — ' +
        civil(end, 'UTC').replace('T', ' ') +
        ' UTC · ' +
        duration(end - start)
    } catch {
      invalid = true
    }
  }
  return (
    <>
      <h3>{t('Underhåll', 'Maintenance')}</h3>
      <div class="grid">
        <label>
          {t('Tidszon för underhåll', 'Maintenance time zone')}
          <select name="maintenanceZone" value={zone} onChange={(e) => setZone(e.currentTarget.value)}>
            {zones.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
        </label>
        {(['from', 'to'] as const).map((k) => (
          <label key={k}>
            {k === 'from' ? t('Start', 'From') : t('Slut', 'Until')}
            <input
              name={k}
              type="datetime-local"
              value={dates[k]}
              aria-invalid={invalid}
              required={!!(dates.from || dates.to)}
              onInput={(e) => setDates({ ...dates, [k]: e.currentTarget.value })}
            />
          </label>
        ))}
      </div>
      {invalid && (
        <p role="alert">
          {t(
            'Kontrollera tidsordningen. Om klockslaget saknas eller inträffar två gånger vid tidsomställning, ange tiderna i UTC.',
            'Check the order. For skipped or repeated local times at a clock change, enter both times in UTC.',
          )}
        </p>
      )}
      {summary && (
        <p class="info" role="status">
          {summary}
        </p>
      )}
    </>
  )
}
function Directory({ api, l, run }: Props) {
  const t = tx(l),
    m = api.model
  const [key, set] = useState(m.config.services[0]?.id)
  const service = m.config.services.find((v) => v.id === key)
  if (!service) return <p>{t('Välj mätpunkter under Källa.', 'Choose monitors under Source.')}</p>
  const s = service
  const st = m.stats.find((r) => r.id === s.id)
  const keys = fields(t)
  return (
    <div class="box">
      <h2>{t('Tjänstekatalog', 'Service directory')}</h2>
      <select aria-label={t('Tjänst', 'Service')} value={s.id} onChange={(e) => set(e.currentTarget.value)}>
        {m.config.services.map((v) => (
          <option value={v.id}>
            {v.site} · {v.alias}
          </option>
        ))}
      </select>
      <div class="info">
        {labels(l)[health(m, s, Date.now())]} · {t('Intervall', 'Interval')}{' '}
        {m.observations.find((o) => o.id === s.id)?.interval ?? '—'} s
      </div>
      {st && (
        <div class="info">
          UptimeRobot · {stamp(st.from, 'UTC', true)} — {stamp(st.to, 'UTC', true)} UTC · {st.uptime ?? '—'} %
          · {st.average ?? '—'} ms · {t('Täckning okänd', 'Coverage unknown')}{' '}
          <Spark points={st.points.map((v) => v[1])} />
        </div>
      )}
      <p>
        {t(
          'Visa bara publika alias, roller och instruktioner. Kontaktuppgifter stannar i operatörsläget. Efter kundbyte väljer du skärmarna på nytt.',
          'Use public aliases, roles and instructions. Contacts stay in operator mode. After a customer change, select displays again.',
        )}
      </p>
      <form
        key={key}
        onSubmit={(e) => {
          e.preventDefault()
          const f = e.currentTarget
          void run(async () => {
            const form = new FormData(f)
            const next: Service = { ...s }
            for (const field of Object.keys(keys) as (keyof typeof keys)[]) next[field] = value(f, field)
            next.priority = Number(value(f, 'priority'))
            next.dependencies = form.getAll('dependencies').map(String)
            next.language = value(f, 'language') as Lang
            next.approved = form.has('approved') && !!next.contact && !!next.route
            const from = value(f, 'from'),
              to = value(f, 'to'),
              zone = value(f, 'maintenanceZone')
            if (from || to) {
              const a = instantFor(from, zone),
                b = instantFor(to, zone)
              if (a >= b) throw Error('local-time')
              if (s.maintenance?.from !== a || s.maintenance.to !== b || s.maintenance.zone !== zone)
                next.maintenance = { from: a, to: b, zone, reason: value(f, 'note') }
            } else next.maintenance = null
            const config =
              next.customer !== s.customer
                ? select(
                    m,
                    m.config.services.map((v) => (v.id === key ? next : v)),
                  )
                : structuredClone(m.config)
            config.services[config.services.findIndex((v) => v.id === key)] = next
            for (const p of config.profiles)
              for (const view of p.views)
                if (
                  view.site === s.site &&
                  !config.services.some((v) => p.scope.includes(v.id) && v.site === s.site)
                )
                  view.site = next.site
            await api.dispatch(
              command.parse({ type: 'configure', config, by: value(f, 'by'), note: value(f, 'note') }),
            )
          })
        }}
      >
        <div class="grid">
          {(Object.keys(keys) as (keyof typeof keys)[]).map((field) => (
            <label key={field}>
              {keys[field]}
              <input
                name={field}
                defaultValue={s[field]}
                onInput={(event) => {
                  if (!['customer', 'supplier', 'contact', 'route'].includes(field)) return
                  const check = event.currentTarget.form?.elements.namedItem('approved')
                  if (check instanceof HTMLInputElement) check.checked = false
                }}
                required={['alias', 'site', 'customer', 'owner', 'next', 'supplier'].includes(field)}
                maxLength={80}
              />
            </label>
          ))}
          <label>
            {t('Prioritet', 'Priority')}
            <select name="priority" defaultValue={s.priority}>
              {[1, 2, 3, 4].map((v) => (
                <option value={v}>P{v}</option>
              ))}
            </select>
          </label>
          <label>
            {t('Rapportspråk', 'Report language')}
            <select name="language" defaultValue={s.language}>
              <option value="sv">Svenska</option>
              <option value="en">English</option>
            </select>
          </label>
        </div>
        <label class="check">
          <input type="checkbox" name="approved" defaultChecked={s.approved} />
          {t(
            'Godkänn extern förhandsvisning för angiven mottagare och supportväg. Inget skickas.',
            'Allow external preview for the designated recipient and support channel. Nothing is sent.',
          )}
        </label>
        <details>
          <summary>
            {t('Beroenden', 'Dependencies')} ({s.dependencies.length})
          </summary>
          {m.config.services
            .filter((v) => v.id !== s.id && v.customer === s.customer)
            .map((v) => (
              <label class="check">
                <input
                  name="dependencies"
                  type="checkbox"
                  value={v.id}
                  defaultChecked={s.dependencies.includes(v.id)}
                />
                {v.alias}
              </label>
            ))}
        </details>
        <Maintenance l={l} current={s.maintenance} displayZone={active(m).zone} />
        <OperatorFields l={l} />
        <button class="primary">{t('Spara tjänst', 'Save service')}</button>
      </form>
    </div>
  )
}
function Profiles({ api, l, run }: Props) {
  const t = tx(l),
    m = api.model
  const [c, update] = useState(() => structuredClone(m.config))
  const [index, show] = useState(c.profiles.findIndex((v) => v.id === c.active))
  const p = c.profiles[index]
  const change = (patch: Partial<Profile>) =>
    update({ ...c, profiles: c.profiles.map((v, i) => (i === index ? { ...v, ...patch } : v)) })
  const sites = Array.from(new Set(c.services.filter((s) => p.scope.includes(s.id)).map((s) => s.site)))
  return (
    <div class="box">
      <h2>{t('Skärmprofiler', 'Screen profiles')}</h2>
      <div class="flex">
        <select
          aria-label={t('Profil', 'Profile')}
          value={index}
          onChange={(e) => show(Number(e.currentTarget.value))}
        >
          {c.profiles.map((v, i) => (
            <option value={i}>
              {v.name}
              {v.id === c.active ? ' ✓' : ''}
            </option>
          ))}
        </select>
        <button
          onClick={() => {
            update({
              ...c,
              profiles: [
                ...c.profiles,
                {
                  ...p,
                  id: crypto.randomUUID(),
                  theme: undefined,
                  name: 'TV ' + (c.profiles.length + 1),
                  scope: [],
                  views: [{ site: '*', seconds: 20 }],
                },
              ],
            })
            show(c.profiles.length)
          }}
        >
          <Plus />
          {t('Ny profil', 'New profile')}
        </button>
        {p.id !== c.active && (
          <button
            onClick={() => {
              const profiles = c.profiles.filter((v) => v.id !== p.id)
              show(profiles.findIndex((v) => v.id === c.active))
              update({ ...c, profiles })
            }}
          >
            {t('Ta bort', 'Remove')}
          </button>
        )}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const f = e.currentTarget
          void run(async () => {
            if (!p.scope.length) throw Error('scope')
            await api.dispatch({
              type: 'configure',
              config: configSchema.parse({ ...c, active: p.id }),
              by: value(f, 'by'),
              note: value(f, 'note'),
            })
            if (p.id !== m.config.active) api.lock()
          })
        }}
      >
        <div class="grid">
          <p class="info">
            {t('Profil-ID', 'Profile ID')} · {p.id}
          </p>
          <label>
            {t('Namn', 'Name')}
            <input
              required
              maxLength={80}
              value={p.name}
              onInput={(e) => change({ name: e.currentTarget.value })}
            />
          </label>
          <label>
            {t('Språk', 'Language')}
            <select value={p.lang} onChange={(e) => change({ lang: e.currentTarget.value as Lang })}>
              <option value="sv">Svenska</option>
              <option value="en">English</option>
            </select>
          </label>
          <label>
            {t('Tidszon', 'Time zone')}
            <input required value={p.zone} onInput={(e) => change({ zone: e.currentTarget.value })} />
          </label>
          <label>
            {t('Återställningsvy i sekunder', 'Recovery in seconds')}
            <input
              type="number"
              required
              min={5}
              max={300}
              value={p.recovery}
              onInput={(e) => change({ recovery: Number(e.currentTarget.value) })}
            />
          </label>
        </div>
        <details>
          <summary>
            {t('Tjänster som får visas', 'Permitted services')} · {p.scope.length}
          </summary>
          {c.services.map((s) => (
            <label class="check">
              <input
                type="checkbox"
                checked={p.scope.includes(s.id)}
                onChange={(e) =>
                  change({
                    scope: e.currentTarget.checked ? [...p.scope, s.id] : p.scope.filter((v) => v !== s.id),
                  })
                }
              />
              {s.site} · {s.alias}
            </label>
          ))}
        </details>
        <h3>{t('Spellista · sekunder per vy', 'Playlist · seconds per view')}</h3>
        {p.views.map((v, i) => (
          <div class="flex" key={i}>
            <select
              aria-label={t('Plats', 'Site') + ' ' + (i + 1)}
              value={v.site}
              onChange={(e) =>
                change({
                  views: p.views.map((a, n) => (i === n ? { ...v, site: e.currentTarget.value } : a)),
                })
              }
            >
              <option value="*">{t('Översikt', 'Overview')}</option>
              {sites.map((s) => (
                <option value={s}>{s}</option>
              ))}
            </select>
            <input
              aria-label={t('Sekunder', 'Seconds') + ' ' + (i + 1)}
              type="number"
              required
              min={5}
              max={300}
              value={v.seconds}
              onInput={(e) =>
                change({
                  views: p.views.map((a, n) =>
                    i === n ? { ...v, seconds: Number(e.currentTarget.value) } : a,
                  ),
                })
              }
            />
            <button
              type="button"
              disabled={!i}
              aria-label={t('Flytta upp', 'Move up')}
              onClick={() => {
                const views = [...p.views]
                views.splice(i, 1)
                views.splice(i - 1, 0, v)
                change({ views })
              }}
            >
              <ArrowUp />
            </button>
            <button
              type="button"
              disabled={p.views.length === 1}
              aria-label={t('Ta bort vy', 'Remove view')}
              onClick={() => change({ views: p.views.filter((_, n) => n !== i) })}
            >
              <Trash2 />
            </button>
          </div>
        ))}
        <button type="button" onClick={() => change({ views: [...p.views, { site: '*', seconds: 20 }] })}>
          <Plus />
          {t('Lägg till vy', 'Add view')}
        </button>
        {(
          [
            ['slow', t('Låg uppdateringsfrekvens', 'Low refresh rate')],
            ['portrait', t('Stående skärm', 'Portrait display')],
            ['sound', t('Visa ljudtest på skärmen', 'Enable sound test on screen')],
          ] as const
        ).map(([field, text]) => (
          <label class="check">
            <input type="checkbox" checked={p[field]} onChange={() => change({ [field]: !p[field] })} />
            {text}
          </label>
        ))}
        <label>
          {t('API-budget per minut', 'API budget per minute')}
          <input
            type="number"
            min={2}
            max={8}
            required
            value={c.budget}
            onInput={(e) => update({ ...c, budget: Number(e.currentTarget.value) })}
          />
        </label>
        {api.browser && (
          <>
            <label>
              {t('Lås efter inaktivitet i minuter', 'Idle lock in minutes')}
              <input
                type="number"
                min={1}
                max={720}
                required
                value={c.idleMinutes}
                onInput={(e) => update({ ...c, idleMinutes: Number(e.currentTarget.value) })}
              />
            </label>
            <label class="check">
              <input
                type="checkbox"
                checked={c.attended}
                onChange={() => update({ ...c, attended: !c.attended })}
              />
              {t(
                'Bemannad TV. Håll valvet upplåst tills jag låser eller stänger fliken.',
                'Attended TV. Stay unlocked until I lock or close the tab.',
              )}
            </label>
          </>
        )}
        <OperatorFields l={l} />
        <p>
          {t(
            'Profilbyte kräver ny upplåsning eller parkoppling.',
            'Switching profiles requires a new unlock or pairing.',
          )}
        </p>
        <button class="primary">{t('Spara och aktivera', 'Save and activate')}</button>
      </form>
    </div>
  )
}
function Incidents({ api, l, run }: Props) {
  const t = tx(l),
    m = api.model
  const zone = active(m).zone
  const title = (i: Model['incidents'][number]) =>
    m.config.services.find((s) => s.id === i.monitor && s.customer === i.customer)?.alias ?? '—'
  const all = m.incidents.filter((i) => i.end === null)
  const actions = {
    ack: t('Kvittens', 'Acknowledgement'),
    snooze: t('Tystad', 'Muted'),
    maintenance: t('Underhåll', 'Maintenance'),
    mapping: t('Konfiguration', 'Configuration'),
    delete: t('Raderade rapporter', 'Reports deleted'),
  }
  return (
    <>
      <div class="box">
        <h2>
          {t('Öppna incidenter', 'Open incidents')} · {all.length}
        </h2>
        {all.map((i) => (
          <article key={i.id}>
            <h3>
              P{i.priority} · {title(i)}
            </h3>
            <p>
              {stamp(i.start, zone, true)} · {zone} ·{' '}
              {i.confirmed === null
                ? t('Underhåll', 'Maintenance')
                : t('Bekräftad', 'Confirmed') + ' ' + stamp(i.confirmed, zone)}
            </p>
            {i.ack !== null && (
              <p>
                {t('Kvitterad', 'Acknowledged')} · {stamp(i.ack, zone, true)}
              </p>
            )}
            {i.snooze !== null && i.snooze > Date.now() && (
              <p>
                {t('Tyst till', 'Muted until')} · {stamp(i.snooze, zone, true)}
              </p>
            )}
            {i.confirmed !== null && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const f = e.currentTarget,
                    button = (e as unknown as SubmitEvent).submitter as HTMLButtonElement
                  void run(() =>
                    api.dispatch({
                      type: button.value === 'ack' ? 'ack' : 'snooze',
                      target: i.id,
                      by: value(f, 'by'),
                      note: value(f, 'note'),
                    }),
                  )
                }}
              >
                <OperatorFields l={l} />
                <div class="flex">
                  <button disabled={i.ack !== null} value="ack">
                    <Check />
                    {t('Kvittera', 'Acknowledge')}
                  </button>
                  <button value="snooze">{t('Tysta i 15 minuter', 'Mute for 15 minutes')}</button>
                </div>
              </form>
            )}
          </article>
        ))}
      </div>
      <div class="box">
        <h2>{t('Historik', 'History')}</h2>
        {m.incidents
          .filter((i) => i.end !== null)
          .sort((a, b) => b.end! - a.end!)
          .slice(0, 200)
          .map((i) => (
            <div class="info">
              {title(i)} · {stamp(i.start, zone, true)} — {stamp(i.end, zone, true)} ·{' '}
              {duration(i.end! - i.start)} {i.historical && t('Historisk', 'Historical')}
            </div>
          ))}
        <h3>{t('Åtgärdslogg', 'Audit log')}</h3>
        {m.audit
          .slice(-100)
          .reverse()
          .map((v) => (
            <div class="info">
              {stamp(v.at, zone, true)} · {v.by} · {actions[v.action]} · {v.note}{' '}
              {v.until !== null && ' → ' + stamp(v.until, zone, true)}
            </div>
          ))}
      </div>
    </>
  )
}
function Report({ api, l, run, r }: { r: Packet } & Props) {
  const t = tx(l)
  const [scope, set] = useState<Audience>('operator')
  const recipient = api.model.config.services.find(
    (s) => s.id === r.monitor && s.customer === r.customer && s.approved && s.contact && s.route,
  )
  const allowed = r.approved && !!recipient
  const [src, show] = useState('')
  const external = scope === 'supplier' || scope === 'customer'
  const e = external && !allowed ? null : project(r, scope, external ? r.language : l)
  const [permit, approve] = useState(false)
  const [pngFailed, failed] = useState(false)
  const current = useRef(0)
  useLayoutEffect(() => {
    // Cancel a pending canvas export when this exact preview disappears or is revoked.
    return () => {
      current.current++
    }
  }, [scope, allowed, permit, l, r.created])
  useLayoutEffect(() => {
    approve(false)
    failed(false)
    if (!e) {
      show('')
      return
    }
    const u = url(preview(e))
    show(u)
    return () => release(u)
  }, [r.key, r.phase, r.created, scope, allowed, l])
  if (!e) return <p role="alert">{t('Behörigheten har återkallats.', 'Permission revoked.')}</p>
  return (
    <>
      <select
        aria-label={t('Mottagarvy', 'Audience')}
        value={scope}
        onChange={(event) => {
          set(event.currentTarget.value as Audience)
          approve(false)
        }}
      >
        <option value="operator">{t('Operatör', 'Operator')}</option>
        <option value="staff">{t('Personal', 'Staff')}</option>
        <option disabled={!allowed} value="customer">
          {t('Kund', 'Customer')}
        </option>
        <option disabled={!allowed} value="supplier">
          {t('Leverantör', 'Supplier')}
        </option>
      </select>
      {!allowed && (
        <p>
          {t(
            'Externa vyer kräver godkänd mottagare när händelsen registreras.',
            'External previews require recipient approval at event time.',
          )}
        </p>
      )}
      {external && recipient && (
        <p class="info">
          {t('Granska mottagare', 'Review recipient')} · {recipient.contact} · {recipient.route}
        </p>
      )}
      {src && <img class="report" src={src} alt={e.title} onError={() => failed(true)} />}
      {pngFailed && (
        <p role="alert">
          {t(
            'Bilden är inte tillgänglig. Granska textversionen.',
            'Image unavailable. Review the text version.',
          )}
        </p>
      )}
      <details>
        <summary>{t('Textversion', 'Text version')}</summary>
        <pre>{textReport(e)}</pre>
      </details>
      <label class="check">
        <input type="checkbox" checked={permit} onChange={() => approve(!permit)} />
        {t(
          'Jag har granskat mottagare och innehåll. Exporten sparas i klartext.',
          'I reviewed scope and content. Export saves an unencrypted file.',
        )}
      </label>
      <div class="flex">
        {['png', 'json', 'html', 'txt'].map((ext) => (
          <button
            disabled={!permit}
            onClick={() =>
              run(async () => {
                const generation = current.current
                const blob =
                  ext === 'png'
                    ? await raster(e).catch(() => {
                        failed(true)
                        return null
                      })
                    : new Blob(
                        [
                          ext === 'json'
                            ? JSON.stringify(e, null, 2)
                            : ext === 'html'
                              ? htmlReport(e)
                              : textReport(e),
                        ],
                        { type: ext === 'html' ? 'text/html' : 'text/plain' },
                      )
                if (!blob || !permit || generation !== current.current) return
                download(blob, ext)
              })
            }
          >
            <Download />
            {ext.toUpperCase()}
          </button>
        ))}
      </div>
      <details>
        <summary>{t('Radera incidentens rapporter', 'Delete incident reports')}</summary>
        <form
          onSubmit={(ev) => {
            ev.preventDefault()
            const f = ev.currentTarget
            void run(() =>
              api.dispatch({ type: 'delete', target: r.key, by: value(f, 'by'), note: value(f, 'note') }),
            )
          }}
        >
          <OperatorFields l={l} />
          <button class="danger">{t('Radera rapporter', 'Delete reports')}</button>
        </form>
      </details>
    </>
  )
}
function Reports(props: Props) {
  const t = tx(props.l),
    m = props.api.model
  const [choice, choose] = useState('')
  const rows = m.reports.slice().reverse()
  const key = (r: Packet) => r.key + '_' + r.phase
  const r = rows.find((v) => key(v) === choice) ?? rows[0]
  return (
    <div class="box">
      <h2>{t('Rapporter', 'Reports')}</h2>
      <p>{t('Endast förhandsvisning. Inget skickas.', 'Preview only. Nothing is sent.')}</p>
      {r ? (
        <>
          <select
            aria-label={t('Rapport', 'Report')}
            value={key(r)}
            onChange={(e) => choose(e.currentTarget.value)}
          >
            {rows.map((v) => (
              <option value={key(v)}>
                {stamp(v.created, v.zone, true)} · {v.alias} ·{' '}
                {v.phase === 'open' ? t('Avbrott', 'Outage') : t('Återställd', 'Restored')}
              </option>
            ))}
          </select>
          <Report key={key(r)} {...props} r={r} />
        </>
      ) : (
        <p>{t('Inga rapporter ännu.', 'No reports yet.')}</p>
      )}
    </div>
  )
}
function Storage({ api, l, run }: Props) {
  const b = api.browser!,
    t = tx(l)
  return (
    <>
      <div class="box">
        <h2>{t('Valv och säkerhetskopia', 'Vault and backup')}</h2>
        <p>
          {(b.bytes / 1048576).toFixed(2)} MiB / 32 MiB ·{' '}
          {b.persistent
            ? t('Beständig lagring beviljad', 'Persistent storage granted')
            : t(
                'Beständighet ej beviljad. Webbläsaren kan rensa data.',
                'Persistence not granted. The browser may evict data.',
              )}
        </p>
        <p>
          {t(
            'Kopian använder din nuvarande lösenfras. Nyckeln utelämnas. Återläs i en tom profil och anslut samma konto igen.',
            'The backup uses your current passphrase and excludes your API token. Restore in an empty profile and reconnect the same account.',
          )}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const f = e.currentTarget
            const phrase = (f.elements.namedItem('phrase') as HTMLInputElement).value
            f.reset()
            void run(() => b.backup(phrase))
          }}
        >
          <label>
            {t('Nuvarande lösenfras', 'Current passphrase')}
            <input type="password" name="phrase" autoComplete="off" required />
          </label>
          <button>
            <Download />
            {t('Spara krypterad kopia', 'Save encrypted backup')}
          </button>
        </form>
      </div>
      <div class="box">
        <h2>{t('Byt lösenfras', 'Change passphrase')}</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const f = e.currentTarget,
              a = (f.elements.namedItem('first') as HTMLInputElement).value,
              c = (f.elements.namedItem('second') as HTMLInputElement).value
            f.reset()
            void run(async () => {
              if (a !== c) throw Error('phrase')
              await b.change(a)
            })
          }}
        >
          {['first', 'second'].map((key, i) => (
            <label>
              {i
                ? t('Bekräfta', 'Confirm')
                : t('Ny lösenfras, minst 12 tecken', 'New passphrase, at least 12 characters')}
              <input name={key} type="password" required minLength={12} maxLength={512} autoComplete="off" />
            </label>
          ))}
          <button>{t('Byt och lås', 'Change and lock')}</button>
        </form>
      </div>
      <div class="box">
        <h2>{t('Radera lokala uppgifter', 'Delete local data')}</h2>
        <p>
          {t(
            'Hela valvet raderas permanent. Säkerhetskopior på disk påverkas inte.',
            'This permanently deletes the entire vault. File backups are unaffected.',
          )}
        </p>
        <button
          class="danger"
          onClick={() => {
            if (confirm(t('Radera valvet permanent?', 'Permanently delete vault?'))) void run(b.remove)
          }}
        >
          <Trash2 />
          {t('Radera valvet', 'Delete vault')}
        </button>
      </div>
    </>
  )
}
export function Operator({ api }: { api: API }) {
  const m = api.model,
    l = active(m).lang,
    t = tx(l)
  const tabs = [
    { name: t('Källa', 'Source'), view: Source, icon: Server },
    { name: t('Tjänster', 'Services'), view: Directory, icon: Layers },
    { name: t('Skärmar', 'Displays'), view: Profiles, icon: Monitor },
    { name: t('Tema', 'Theme'), view: ThemeEditor, icon: Palette },
    { name: t('Incidenter', 'Incidents'), view: Incidents, icon: Activity },
    { name: t('Rapporter', 'Reports'), view: Reports, icon: FileText },
    ...(api.browser ? [{ name: t('Valv', 'Vault'), view: Storage, icon: LockKeyhole }] : []),
  ]
  const [index, show] = useState(
    m.config.services.length && queue(m).all.length ? tabs.findIndex((v) => v.view === Incidents) : 0,
  )
  const [msg, message] = useState(''),
    [busy, wait] = useState(false)
  const Current = tabs[index].view
  const run: Run = async (task, success) => {
    if (busy) return
    wait(true)
    message('')
    try {
      await task()
      message(success ?? t('Klart', 'Done'))
    } catch (err) {
      message(
        err instanceof Error && err.message === 'conflict'
          ? t('Uppgifterna har ändrats. Granska och försök igen.', 'State changed. Review and retry.')
          : t(
              'Kunde inte spara. Kontrollera fält, behörighet, beroenden och öppna incidenter.',
              'Could not save. Check values, permissions, dependencies and unresolved incidents.',
            ),
      )
    } finally {
      wait(false)
    }
  }
  return (
    <div class="operator">
      <header class="top">
        <span class="brand">
          <Mark />
          {brand.name}
        </span>
        <span class="badge">{api.browser ? t('Webbläsare', 'Browser') : t('Lokalt', 'Local')}</span>
        <div class="end flex">
          <button onClick={api.lock}>
            <LockKeyhole />
            {t('Lås', 'Lock')}
          </button>
          <button class="primary" onClick={api.leave}>
            <Monitor />
            {t('Driftvy', 'Wallboard')}
          </button>
        </div>
      </header>
      <main class="workspace">
        <aside>
          <h1>{t('Operatör', 'Operator')}</h1>
          <nav>
            {tabs.map(({ icon: Icon, name }, i) => (
              <button
                aria-current={index === i ? 'page' : undefined}
                onClick={() => {
                  message('')
                  show(i)
                }}
              >
                <Icon />
                {name}
              </button>
            ))}
          </nav>
        </aside>
        <div class="forms">
          {m.error && (m.error !== 'cold' || api.browser?.connected || !api.browser) && (
            <div class="warning" role="alert">
              {reason(m.error, l)} {m.retry && stamp(m.retry, active(m).zone)}
            </div>
          )}
          {msg && (
            <div class="notice" role="status">
              {msg}
            </div>
          )}
          <fieldset disabled={busy}>
            <Current key={JSON.stringify(m.config)} api={api} l={l} run={run} />
          </fieldset>
        </div>
      </main>
    </div>
  )
}
