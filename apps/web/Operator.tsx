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
  Cable,
} from 'lucide-preact'
import { active, health, mapping, queue, select } from '../../packages/core/engine.ts'
import { patrolSettings } from '../../packages/core/rotation.ts'
import { Appearance } from '../../packages/views/Appearance.tsx'
import { civil, instantFor } from '../../packages/core/calendar.ts'
import {
  command,
  configSchema,
  serviceLimit,
  type Audience,
  type Lang,
  type Model,
  type Packet,
  type Profile,
  type Service,
} from '../../packages/contracts/model.ts'
import { duration, reason, stamp, tx } from '../../packages/views/format.ts'
import { Mark, labels, Spark } from '../../packages/views/Wall.tsx'
import { LanguageOptions } from '../../packages/views/Language.tsx'
import { project, htmlReport, textReport } from '../../packages/views/evidence.ts'
import { brand } from '../../brand.ts'
import { download, url, release } from './files.ts'
import { preview, raster } from './export.ts'
import type { Operator as API } from './runtime.ts'
import type { Message } from '../../packages/contracts/language.ts'
import { ThemeEditor } from './ThemeEditor.tsx'
import { McpSettings } from './McpSettings.tsx'
type Run = (task: () => Promise<void>, options?: { silentSuccess: boolean }) => Promise<void>
export type Props = { api: API; l: Lang; run: Run }
const value = (form: HTMLFormElement, key: string) => String(new FormData(form).get(key) ?? '').trim()
const fields = (t: ReturnType<typeof tx>) => ({
  alias: t('directory.publicServiceAlias'),
  site: t('directory.site'),
  group: t('directory.publicGroupName'),
  owner: t('directory.ownerRole'),
  next: t('directory.nextAction'),
  supplier: t('directory.supplierAlias'),
  customer: t('directory.customer'),
  contract: t('directory.accountNumber'),
  supplierId: t('directory.serviceID'),
  contact: t('directory.recipient'),
  route: t('directory.supportChannel'),
  escalation: t('directory.escalation'),
  sla: 'SLA',
  slo: 'SLO',
  window: t('directory.reportingWindow'),
})
function OperatorFields({ l }: { l: Lang }) {
  const t = tx(l)
  return (
    <div class="grid">
      <label>
        {t('operatorfields.operator')}
        <input name="by" maxLength={80} required />
      </label>
      <label>
        {t('operatorfields.reasonOrNote')}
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
  const search = query.trim().toLowerCase()
  const selected = new Set(ids)
  const available = search
    ? m.observations.filter((o) => o.name.toLowerCase().includes(search))
    : m.observations
  const visible = new Set(available.map((o) => o.id))
  const outside = ids.filter((id) => !visible.has(id))
  const additions = available.filter((o) => !selected.has(o.id))
  const tooMany = ids.length + additions.length > serviceLimit
  // The provider can refresh while the operator is editing the initial selection.
  const missing = m.observations.filter((o) => selected.has(o.id)).length !== ids.length
  const configured = m.config.services
  return (
    <>
      <div class="box">
        <h2>
          UptimeRobot <span class="tagline">v3 · GET</span>
        </h2>
        <p>{b ? t('source.readOnlyKeyNotice') : t('source.theCompanionManagesCredentialsRotateUsingNpm')}</p>
        {b && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const f = e.currentTarget,
                key = value(f, 'token')
              f.reset()
              void run(() => b.connect(key), { silentSuccess: true })
            }}
          >
            <label>
              {b.connected ? t('source.rotateReadOnlyToken') : t('source.readOnlyAPIKey')}
              <input type="password" autoComplete="off" name="token" minLength={8} maxLength={512} required />
            </label>
            <label class="check">
              <input type="checkbox" required />
              {t('source.iSelectedAReadOnlyKey')}
            </label>
            <button class="primary">
              {t('source.connect')}
              <ArrowRight />
            </button>
          </form>
        )}
        {!m.error && !m.observations.length && <p>{t('source.noMonitorsFoundOnThisAccount')}</p>}
        <div class="info">
          {t('source.lastSync')} · {stamp(m.last, active(m).zone, true)} · {t('source.localBudgetLeft')}{' '}
          {m.remaining}/{m.config.budget}
        </div>
        {m.optional && (
          <p>
            {t('source.optionalData')} · {reason(m.optional, l)}
          </p>
        )}
      </div>
      {m.observations.length > 0 && (
        <div class="box">
          <h2 aria-live="polite">
            {t('source.selectServices')} · {ids.length} / {serviceLimit}
          </h2>
          <p>{t('source.monitorNamesBecomePublicAliasesReviewNames')}</p>
          {!!configured.length && <p class="info">{t('source.toDisplayNewServicesSelectThemUnder')}</p>}
          <div class="flex monitor-search">
            <input
              type="search"
              autoComplete="off"
              spellcheck={false}
              value={query}
              aria-label={t('source.searchMonitors')}
              placeholder={t('source.searchMonitors')}
              onInput={(e) => filter(e.currentTarget.value)}
            />
            <button
              disabled={tooMany || !additions.length}
              onClick={() => pick([...ids, ...additions.map((o) => o.id)])}
            >
              {search ? t('source.selectMatches') : t('source.selectAll')}
            </button>
            <button
              disabled={search ? ids.length === outside.length : !ids.length}
              onClick={() => pick(search ? outside : [])}
            >
              {search ? t('source.clearMatches') : t('source.clearSelection')}
            </button>
          </div>
          {!!search && (
            <div class="info result-summary">
              <span role="status">
                {t('source.matches')} · {available.length}
                {!!outside.length && (
                  <>
                    {' '}
                    · {t('source.selectedOutsideSearch')} · {outside.length}
                  </>
                )}
              </span>
              <button class="end" onClick={() => filter('')}>
                {t('source.clearSearch')}
              </button>
            </div>
          )}
          {tooMany && <p class="selection-limit">{t('source.limitSelection')}</p>}
          {missing && (
            <p class="error" role="alert">
              {t('source.selectionChanged')}
            </p>
          )}
          <div class="checklist">
            {available.map((o) => (
              <label key={o.id} class="check">
                <input
                  type="checkbox"
                  checked={selected.has(o.id)}
                  disabled={!selected.has(o.id) && ids.length >= serviceLimit}
                  onChange={() => pick(selected.has(o.id) ? ids.filter((i) => i !== o.id) : [...ids, o.id])}
                />
                {o.name}
                <span class="end">{o.state}</span>
              </label>
            ))}
          </div>
          <button
            class="primary"
            disabled={!ids.length || missing}
            onClick={() =>
              run(async () => {
                const services = m.observations
                  .filter((o) => selected.has(o.id))
                  .map((o) => configured.find((s) => s.id === o.id) ?? mapping(o, l))
                const config = select(m, services)
                await api.dispatch({ type: 'configure', config, by: 'Operator', note: 'Monitor selection' })
                api.leave()
              })
            }
          >
            {t('source.startWallboard')}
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
      <h3>{t('maintenance.maintenance')}</h3>
      <div class="grid">
        <label>
          {t('maintenance.maintenanceTimeZone')}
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
            {k === 'from' ? t('maintenance.from') : t('maintenance.until')}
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
      {invalid && <p role="alert">{t('maintenance.checkTheOrderForSkippedOrRepeated')}</p>}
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
  if (!service) return <p>{t('directory.chooseMonitorsUnderSource')}</p>
  const s = service
  const st = m.stats.find((r) => r.id === s.id)
  const keys = fields(t)
  return (
    <div class="box">
      <h2>{t('directory.serviceDirectory')}</h2>
      <select aria-label={t('directory.service')} value={s.id} onChange={(e) => set(e.currentTarget.value)}>
        {m.config.services.map((v) => (
          <option value={v.id}>
            {v.site} · {v.alias}
          </option>
        ))}
      </select>
      <div class="info">
        {labels(l)[health(m, s, Date.now())]} · {t('directory.interval')}{' '}
        {m.observations.find((o) => o.id === s.id)?.interval ?? '—'} s
      </div>
      {st && (
        <div class="info">
          UptimeRobot · {stamp(st.from, 'UTC', true)} — {stamp(st.to, 'UTC', true)} UTC · {st.uptime ?? '—'} %
          · {st.average ?? '—'} ms · {t('directory.coverageUnknown')}{' '}
          <Spark points={st.points.map((v) => v[1])} />
        </div>
      )}
      <p>{t('directory.usePublicAliasesRolesAndInstructionsContacts')}</p>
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
            {t('directory.priority')}
            <select name="priority" defaultValue={s.priority}>
              {[1, 2, 3, 4].map((v) => (
                <option value={v}>P{v}</option>
              ))}
            </select>
          </label>
          <label>
            {t('directory.reportLanguage')}
            <select name="language" defaultValue={s.language}>
              <LanguageOptions />
            </select>
          </label>
        </div>
        <label class="check">
          <input type="checkbox" name="approved" defaultChecked={s.approved} />
          {t('directory.allowExternalPreviewForTheDesignatedRecipient')}
        </label>
        <details>
          <summary>
            {t('directory.dependencies')} ({s.dependencies.length})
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
        <button class="primary">{t('directory.saveService')}</button>
      </form>
    </div>
  )
}
function Profiles({ api, l, run }: Props) {
  const t = tx(l),
    m = api.model
  const [c, update] = useState(() => {
    const config = structuredClone(m.config)
    for (const profile of config.profiles) Object.assign(profile, patrolSettings(profile))
    return config
  })
  const [index, show] = useState(c.profiles.findIndex((v) => v.id === c.active))
  const p = c.profiles[index]
  const change = (patch: Partial<Profile>) =>
    update({ ...c, profiles: c.profiles.map((v, i) => (i === index ? { ...v, ...patch } : v)) })
  const available = c.services.filter((s) => p.scope.includes(s.id))
  const sites = Array.from(new Set(available.map((s) => s.site)))
  return (
    <div class="box">
      <h2>{t('profiles.screenProfiles')}</h2>
      <div class="flex">
        <select
          aria-label={t('profiles.profile')}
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
                  fixed: undefined,
                  tour: true,
                  name: 'TV ' + (c.profiles.length + 1),
                  scope: [],
                  views: [{ site: '*', seconds: 8 }],
                },
              ],
            })
            show(c.profiles.length)
          }}
        >
          <Plus />
          {t('profiles.newProfile')}
        </button>
        {p.id !== c.active && (
          <button
            onClick={() => {
              const profiles = c.profiles.filter((v) => v.id !== p.id)
              show(profiles.findIndex((v) => v.id === c.active))
              update({ ...c, profiles })
            }}
          >
            {t('profiles.remove')}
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
            {t('profiles.profileID')} · {p.id}
          </p>
          <label>
            {t('profiles.name')}
            <input
              required
              maxLength={80}
              value={p.name}
              onInput={(e) => change({ name: e.currentTarget.value })}
            />
          </label>
          <label>
            {t('profiles.language')}
            <select value={p.lang} onChange={(e) => change({ lang: e.currentTarget.value as Lang })}>
              <LanguageOptions />
            </select>
          </label>
          <label>
            {t('profiles.timeZone')}
            <input required value={p.zone} onInput={(e) => change({ zone: e.currentTarget.value })} />
          </label>
          <label>
            {t('profiles.recoveryInSeconds')}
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
            {t('profiles.permittedServices')} · {p.scope.length}
          </summary>
          {c.services.map((s) => (
            <label class="check">
              <input
                type="checkbox"
                checked={p.scope.includes(s.id)}
                onChange={(e) => {
                  const scope = e.currentTarget.checked
                    ? [...p.scope, s.id]
                    : p.scope.filter((v) => v !== s.id)
                  const views = p.views.filter(
                    (v) =>
                      v.site === '*' || c.services.some((a) => scope.includes(a.id) && a.site === v.site),
                  )
                  change({
                    scope,
                    fixed: p.fixed && scope.includes(p.fixed) ? p.fixed : undefined,
                    views: views.length ? views : [{ site: '*', seconds: 8 }],
                  })
                }}
              />
              {s.site} · {s.alias}
            </label>
          ))}
        </details>
        <h3>{t('wall.patrol')}</h3>
        <div class="grid">
          <label>
            {t('profiles.displayMode')}
            <select
              value={p.fixed ? 'single' : p.tour ? 'tour' : 'lists'}
              onChange={(e) => {
                const mode = e.currentTarget.value
                change(
                  mode === 'single'
                    ? { fixed: available[0]?.id }
                    : { tour: mode === 'tour', fixed: undefined },
                )
              }}
            >
              <option value="tour">{t('profiles.tour')}</option>
              <option value="lists">{t('profiles.lists')}</option>
              <option value="single" disabled={!available.length}>
                {t('profiles.fixed')}
              </option>
            </select>
          </label>
          {p.fixed ? (
            <label>
              {t('profiles.fixedService')}
              <select value={p.fixed} onChange={(e) => change({ fixed: e.currentTarget.value })}>
                {available.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.site} · {s.alias}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            p.tour && (
              <label>
                {t('profiles.chartSeconds')}
                <input
                  type="number"
                  min={5}
                  max={300}
                  required
                  value={p.chartSeconds}
                  onInput={(e) => change({ chartSeconds: Number(e.currentTarget.value) })}
                />
              </label>
            )
          )}
          <label>
            {t('profiles.incidentSeconds')}
            <input
              type="number"
              min={5}
              max={300}
              required
              value={p.incidentSeconds}
              onInput={(e) => change({ incidentSeconds: Number(e.currentTarget.value) })}
            />
          </label>
        </div>
        <p>{t('profiles.rotationHelp')}</p>
        {!p.fixed && (
          <>
            {p.tour && <p>{t('profiles.tourHelp')}</p>}
            <h3>{t('profiles.playlistSecondsPerView')}</h3>
            {p.views.map((v, i) => (
              <div class="flex" key={i}>
                <select
                  aria-label={t('profiles.site') + ' ' + (i + 1)}
                  value={v.site}
                  onChange={(e) =>
                    change({
                      views: p.views.map((a, n) => (i === n ? { ...v, site: e.currentTarget.value } : a)),
                    })
                  }
                >
                  <option value="*">{t('profiles.overview')}</option>
                  {sites.map((s) => (
                    <option value={s}>{s}</option>
                  ))}
                </select>
                <input
                  aria-label={t('profiles.seconds') + ' ' + (i + 1)}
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
                  aria-label={t('profiles.moveUp')}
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
                  aria-label={t('profiles.removeView')}
                  onClick={() => change({ views: p.views.filter((_, n) => n !== i) })}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
            <button type="button" onClick={() => change({ views: [...p.views, { site: '*', seconds: 20 }] })}>
              <Plus />
              {t('profiles.addView')}
            </button>
          </>
        )}
        {(
          [
            ['slow', t('profiles.lowRefreshRate')],
            ['portrait', t('profiles.portraitDisplay')],
            ['sound', t('profiles.enableSoundTestOnScreen')],
          ] as const
        ).map(([field, text]) => (
          <label class="check">
            <input type="checkbox" checked={p[field]} onChange={() => change({ [field]: !p[field] })} />
            {text}
          </label>
        ))}
        <label>
          {t('profiles.apiBudgetPerMinute')}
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
              {t('profiles.idleLockInMinutes')}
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
              {t('profiles.attendedTVStayUnlockedUntilILock')}
            </label>
          </>
        )}
        <OperatorFields l={l} />
        <p>{t('profiles.switchingProfilesRequiresANewUnlockOr')}</p>
        <button class="primary">{t('profiles.saveAndActivate')}</button>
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
    ack: t('incidents.acknowledgement'),
    snooze: t('incidents.muted'),
    maintenance: t('incidents.maintenance'),
    mapping: t('incidents.configuration'),
    delete: t('incidents.reportsDeleted'),
  }
  return (
    <>
      <div class="box">
        <h2>
          {t('incidents.openIncidents')} · {all.length}
        </h2>
        {all.map((i) => (
          <article key={i.id}>
            <h3>
              P{i.priority} · {title(i)}
            </h3>
            <p>
              {stamp(i.start, zone, true)} · {zone} ·{' '}
              {i.confirmed === null
                ? t('incidents.maintenance')
                : t('incidents.confirmed') + ' ' + stamp(i.confirmed, zone)}
            </p>
            {i.ack !== null && (
              <p>
                {t('incidents.acknowledged')} · {stamp(i.ack, zone, true)}
              </p>
            )}
            {i.snooze !== null && i.snooze > Date.now() && (
              <p>
                {t('incidents.mutedUntil')} · {stamp(i.snooze, zone, true)}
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
                    {t('incidents.acknowledge')}
                  </button>
                  <button value="snooze">{t('incidents.muteFor15Minutes')}</button>
                </div>
              </form>
            )}
          </article>
        ))}
      </div>
      <div class="box">
        <h2>{t('incidents.history')}</h2>
        {m.incidents
          .filter((i) => i.end !== null)
          .sort((a, b) => b.end! - a.end!)
          .slice(0, 200)
          .map((i) => (
            <div class="info">
              {title(i)} · {stamp(i.start, zone, true)} — {stamp(i.end, zone, true)} ·{' '}
              {duration(i.end! - i.start)} {i.historical && t('incidents.historical')}
            </div>
          ))}
        <h3>{t('incidents.auditLog')}</h3>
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
  let e: ReturnType<typeof project> | null = null
  let invalid = false
  if (!external || allowed) {
    try {
      e = project(r, scope, external ? r.language : l)
    } catch {
      invalid = true
    }
  }
  const [permit, approve] = useState(false)
  const [pngFailed, failed] = useState(false)
  const current = useRef(0)
  useLayoutEffect(() => {
    // Cancel a pending canvas export when this exact preview disappears or is revoked.
    return () => {
      current.current++
    }
  }, [scope, allowed, invalid, permit, l, r.created])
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
  }, [r.key, r.phase, r.created, scope, allowed, invalid, l])
  if (!e) return <p role="alert">{t(invalid ? 'report.invalid' : 'report.permissionRevoked')}</p>
  return (
    <>
      <select
        aria-label={t('report.audience')}
        value={scope}
        onChange={(event) => {
          set(event.currentTarget.value as Audience)
          approve(false)
        }}
      >
        <option value="operator">{t('report.operator')}</option>
        <option value="staff">{t('report.staff')}</option>
        <option disabled={!allowed} value="customer">
          {t('report.customer')}
        </option>
        <option disabled={!allowed} value="supplier">
          {t('report.supplier')}
        </option>
      </select>
      {!allowed && <p>{t('report.externalPreviewsRequireRecipientApprovalAtEvent')}</p>}
      {external && recipient && (
        <p class="info">
          {t('report.reviewRecipient')} · {recipient.contact} · {recipient.route}
        </p>
      )}
      {src && <img class="report" src={src} alt={e.title} onError={() => failed(true)} />}
      {pngFailed && <p role="alert">{t('report.imageUnavailableReviewTheTextVersion')}</p>}
      <p>{t('report.fullText')}</p>
      <details open={pngFailed || undefined}>
        <summary>{t('report.textVersion')}</summary>
        <pre>{textReport(e)}</pre>
      </details>
      <label class="check">
        <input type="checkbox" checked={permit} onChange={() => approve(!permit)} />
        {t('report.iReviewedScopeAndContentExportSaves')}
      </label>
      <div class="flex">
        {['png', 'json', 'html', 'txt'].map((ext) => (
          <button
            disabled={!permit || (ext === 'png' && pngFailed)}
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
                        {
                          type:
                            ext === 'html' ? 'text/html' : ext === 'json' ? 'application/json' : 'text/plain',
                        },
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
        <summary>{t('report.deleteIncidentReports')}</summary>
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
          <button class="danger">{t('report.deleteReports')}</button>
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
      <h2>{t('reports.reports')}</h2>
      <p>{t('reports.previewOnlyNothingIsSent')}</p>
      {r ? (
        <>
          <select
            aria-label={t('reports.report')}
            value={key(r)}
            onChange={(e) => choose(e.currentTarget.value)}
          >
            {rows.map((v) => (
              <option value={key(v)}>
                {stamp(v.created, v.zone, true)} · {v.alias} ·{' '}
                {v.phase === 'open' ? t('reports.outage') : t('reports.restored')}
              </option>
            ))}
          </select>
          <Report key={key(r)} {...props} r={r} />
        </>
      ) : (
        <p>{t('reports.noReportsYet')}</p>
      )}
    </div>
  )
}
function Storage({ api, l, run }: Props) {
  const b = api.browser!,
    t = tx(l)
  const number = new Intl.NumberFormat(l, { maximumFractionDigits: 2 })
  const formatSize = (n: number) =>
    n < 1048576 ? number.format(n / 1024) + ' KiB' : number.format(n / 1048576) + ' MiB'
  const size = formatSize(b.bytes) + ' / ' + formatSize(b.capacity)
  return (
    <>
      <div class="box">
        <h2>{t('storage.vaultAndBackup')}</h2>
        <div class="vault-usage">
          <div>
            <label for="vault-size">{t('storage.encryptedData')}</label>
            <span>{size}</span>
          </div>
          <meter
            id="vault-size"
            aria-valuetext={size}
            aria-describedby="vault-size-help"
            min={0}
            max={b.capacity}
            value={b.bytes}
          />
          <p id="vault-size-help">{t('storage.sizeNote')}</p>
        </div>
        <p>
          {b.persistent
            ? t('storage.persistentStorageGranted')
            : t('storage.persistenceNotGrantedTheBrowserMayEvict')}
        </p>
        <p>{t('storage.theBackupUsesYourCurrentPassphraseAnd')}</p>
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
            {t('storage.currentPassphrase')}
            <input type="password" name="phrase" autoComplete="off" required />
          </label>
          <button>
            <Download />
            {t('storage.saveEncryptedBackup')}
          </button>
        </form>
      </div>
      <div class="box">
        <h2>{t('storage.changePassphrase')}</h2>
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
              {i ? t('storage.confirm') : t('storage.newPassphraseAtLeast12Characters')}
              <input name={key} type="password" required minLength={12} maxLength={512} autoComplete="off" />
            </label>
          ))}
          <button>{t('storage.changeAndLock')}</button>
        </form>
      </div>
      <div class="box">
        <h2>{t('storage.deleteLocalData')}</h2>
        <p>{t('storage.thisPermanentlyDeletesTheEntireVaultFile')}</p>
        <button
          class="danger"
          onClick={() => {
            if (confirm(t('storage.permanentlyDeleteVault'))) void run(b.remove)
          }}
        >
          <Trash2 />
          {t('storage.deleteVault')}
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
    { name: t('operator.source'), view: Source, icon: Server },
    { name: t('operator.services'), view: Directory, icon: Layers },
    { name: t('operator.displays'), view: Profiles, icon: Monitor },
    { name: t('operator.theme'), view: ThemeEditor, icon: Palette },
    { name: t('operator.incidents'), view: Incidents, icon: Activity },
    { name: t('operator.reports'), view: Reports, icon: FileText },
    ...(api.browser ? [{ name: t('operator.vault'), view: Storage, icon: LockKeyhole }] : []),
    { name: t('mcp.tab'), view: McpSettings, icon: Cable },
  ]
  const [index, show] = useState(
    m.config.services.length && queue(m).all.length ? tabs.findIndex((v) => v.view === Incidents) : 0,
  )
  const [msg, message] = useState<{ key: Message; error: boolean }>(),
    [busy, wait] = useState(false)
  const Current = tabs[index].view
  const loading =
    Current === Source && m.error === 'cold' && !!api.browser?.connected && !m.observations.length
  const run: Run = async (task, options) => {
    if (busy) return
    wait(true)
    message(undefined)
    try {
      await task()
      if (!options?.silentSuccess) message({ key: 'operator.done', error: false })
    } catch (err) {
      message({
        error: true,
        key:
          err instanceof Error && err.message === 'conflict'
            ? 'operator.stateChangedReviewAndRetry'
            : err instanceof Error && err.message === 'clock'
              ? 'fault.checkTheDeviceClock'
              : 'operator.couldNotSaveCheckValuesPermissionsDependencies',
      })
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
        <span class="badge">{api.browser ? t('operator.browser') : t('operator.local')}</span>
        <div class="end flex">
          <Appearance l={l} custom={!!active(m).theme} />
          {api.sharing.enabled && Current !== McpSettings && (
            <button class="stop-mcp" onClick={api.sharing.stop}>
              <Cable />
              {t('mcp.stop')}
            </button>
          )}
          <button onClick={api.lock}>
            <LockKeyhole />
            {t('operator.lock')}
          </button>
          <button class="primary" onClick={api.leave}>
            <Monitor />
            {t('operator.wallboard')}
          </button>
        </div>
      </header>
      <main class="workspace">
        <aside>
          <h1>{t('operator.operator')}</h1>
          <nav>
            {tabs.map(({ icon: Icon, name }, i) => (
              <button
                aria-current={index === i ? 'page' : undefined}
                onClick={() => {
                  message(undefined)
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
          {loading ? (
            <div class="warning pending-sync" role="status">
              {t('source.loadingMonitors')}
            </div>
          ) : (
            m.error &&
            (m.error !== 'cold' || api.browser?.connected || !api.browser) && (
              <div class="warning" role="alert">
                {reason(m.error, l)} {m.retry && stamp(m.retry, active(m).zone)}
              </div>
            )
          )}
          {msg && (
            <div class={msg.error ? 'notice save-error' : 'notice'} role={msg.error ? 'alert' : 'status'}>
              {t(msg.key)}
            </div>
          )}
          <fieldset disabled={busy}>
            <Current
              key={Current === ThemeEditor ? 'theme' : JSON.stringify(m.config)}
              api={api}
              l={l}
              run={run}
            />
          </fieldset>
        </div>
      </main>
    </div>
  )
}
