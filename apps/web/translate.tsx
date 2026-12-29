import { render } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Download, FolderOpen, Search } from 'lucide-preact'
import { brand } from '../../brand.ts'
import { Mark } from '../../packages/views/Mark.tsx'
import { Appearance } from '../../packages/views/Appearance.tsx'
import { CombineDrafts } from './CombineDrafts.tsx'
import { ReviewDraft } from './ReviewDraft.tsx'
import { catalog } from '../../locales/catalog.ts'
import type { Message } from '../../packages/contracts/language.ts'
import {
  maxMessageLength,
  messageIds,
  parseProposal,
  validCode,
  validMessage,
  validName,
  type Proposal,
} from '../../packages/contracts/translation.ts'
import '../../packages/views/common.css'
import './translate.css'

type Area = Message extends `${infer Group}.${string}` ? Group : never
const area = (id: Message) => id.split('.')[0] as Area
const areas = {
  wall: ['TV-vy', 'Wallboard'],
  appearance: ['Utseende', 'Appearance'],
  theme: ['Tema', 'Theme'],
  demo: ['Demo', 'Demo'],
  incidents: ['Incidenter', 'Incidents'],
  report: ['Rapport', 'Report'],
  reports: ['Rapportlista', 'Report list'],
  evidence: ['Underlag', 'Evidence'],
  directory: ['Tjänster', 'Services'],
  profiles: ['Skärmprofiler', 'Screen profiles'],
  maintenance: ['Underhåll', 'Maintenance'],
  operator: ['Inställningar', 'Settings'],
  operatorfields: ['Formulär', 'Form fields'],
  vault: ['Valv', 'Vault'],
  source: ['Datakälla', 'Data source'],
  pairing: ['Parkoppling', 'Pairing'],
  storage: ['Lagring', 'Storage'],
  fault: ['Felmeddelanden', 'Errors'],
  defaults: ['Standardvärden', 'Defaults'],
  sample: ['Exempel', 'Examples'],
} satisfies Record<Area, [string, string]>
const groups = Object.keys(areas) as Area[]
const first: Message[] = ['wall.patrol', 'wall.confirmedOutage', 'wall.recovered']
const ordered = [
  ...first,
  ...groups.flatMap((group) => messageIds.filter((id) => area(id) === group && !first.includes(id))),
]
const suggestions: Record<string, string> = {
  ...Object.fromEntries(Object.values(catalog).map((pack) => [pack.language, pack.name])),
  da: 'Dansk',
  de: 'Deutsch',
  es: 'Español',
  fi: 'Suomi',
  fr: 'Français',
  it: 'Italiano',
  nb: 'Norsk bokmål',
  nl: 'Nederlands',
  pl: 'Polski',
  'pt-BR': 'Português (Brasil)',
  uk: 'Українська',
  ja: '日本語',
}
const size = 6
const offline = location.protocol === 'file:'
const editorLanguage = (): 'en' | 'sv' => (location.hash === '#en' ? 'en' : 'sv')

function Editor() {
  const [language, setLanguage] = useState(editorLanguage)
  const sv = language === 'sv'
  const t = (swedish: string, english: string) => (sv ? swedish : english)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [lines, setLines] = useState<Proposal['messages']>({})
  const [dirty, setDirty] = useState(false)
  const [query, search] = useState('')
  const [group, filter] = useState('')
  const [page, go] = useState(0)
  const [focusLine, focus] = useState<Message>()
  const [notice, announce] = useState<'opened' | 'download' | 'error' | 'merged' | 'different'>()
  const [review, compare] = useState<Proposal>()
  const [draft, inspect] = useState<Proposal>()
  const [reading, wait] = useState(false)
  const mode = useRef<'open' | 'merge'>('open')
  const merge = useRef<HTMLButtonElement>(null)
  const reviewButton = useRef<HTMLButtonElement>(null)
  const returnTo = useRef<HTMLButtonElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLHeadingElement>(null)
  const issues = 'https://github.com/' + brand.repo + '/issues/new?template=translation.yml'
  const title = t('Översätt ' + brand.name, 'Translate ' + brand.name)
  const entered = ordered.filter((key) => lines[key]?.trim())
  const invalid = entered.filter((id) => !validMessage(id, lines[id]?.trim()))
  const done = entered.length - invalid.length
  const ready = validCode(code) && validName(name.trim()) && done > 0 && !invalid.length
  const matches = ordered.filter(
    (id) =>
      (!group || area(id) === group) &&
      [id, catalog.en.messages[id], catalog.sv.messages[id]].some((value) =>
        value.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  )
  const start = page * size
  const rows = matches.slice(start, start + size)
  const missing = matches.find((id) => !lines[id]?.trim())
  const messages = Object.fromEntries([...entered].sort().map((id) => [id, lines[id]!.trim()]))
  const raw = ready ? JSON.stringify({ language: code, name: name.trim(), messages }, null, 2) + '\n' : ''
  function change() {
    setDirty(true)
    announce(undefined)
  }
  function resetFilter() {
    filter('')
    search('')
    go(0)
  }
  function toPage(n: number) {
    go(n)
    list.current?.focus({ preventScroll: true })
    list.current?.scrollIntoView({ block: 'start' })
  }
  function jump(id: Message, all = false) {
    if (all) resetFilter()
    go(Math.floor((all ? ordered : matches).indexOf(id) / size))
    focus(id)
  }
  useLayoutEffect(() => {
    if (!review && !draft && returnTo.current) {
      returnTo.current.focus({ preventScroll: true })
      returnTo.current = null
    }
  }, [review, draft])
  useLayoutEffect(() => {
    if (!focusLine) return
    document.getElementById(focusLine)?.focus()
    focus(undefined)
  }, [focusLine])
  useEffect(() => {
    document.documentElement.lang = language
    document.title = title
    const update = () => setLanguage(editorLanguage())
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [language, title])
  useEffect(() => {
    if (!dirty) return
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  function download() {
    if (!ready) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }))
    a.download = code + '.json'
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    announce('download')
    setDirty(false)
  }
  function choose(action: 'open' | 'merge') {
    mode.current = action
    file.current?.click()
  }
  async function open(chosen: File) {
    const action = mode.current
    mode.current = 'open'
    if (reading || review) return
    wait(true)
    try {
      if (chosen.size > 1024 * 1024) throw Error()
      const next = parseProposal(await chosen.text())
      if (action === 'merge') {
        if (!ready || next.language !== code) return announce('different')
        announce(undefined)
        compare(next)
        return
      }
      if (
        (dirty || entered.length) &&
        !confirm(
          t('Ersätt det öppna utkastet med filens innehåll?', 'Replace the open draft with this file?'),
        )
      )
        return
      setCode(next.language)
      setName(next.name)
      setLines(next.messages)
      setDirty(false)
      resetFilter()
      announce('opened')
    } catch {
      announce('error')
    } finally {
      wait(false)
    }
  }
  return (
    <div class="translator">
      <header class="flex">
        {offline ? (
          <>
            <span class="brand">
              <Mark />
              {brand.name}
            </span>
            <span class="end">Offline</span>
          </>
        ) : (
          <>
            <a class="brand" href={sv ? '../' : '../en/'}>
              <Mark />
              {brand.name}
            </a>
            <a class="end" href={'../demo/#' + language}>
              {t('Se demon', 'View demo')}
            </a>
          </>
        )}
        <Appearance l={language} />
        <a class="btn lang" href={sv ? '#en' : '#sv'} lang={sv ? 'en' : 'sv'}>
          {sv ? 'EN' : 'SV'}
        </a>
      </header>
      <main>
        <div class="intro">
          <p class="eyebrow">{t('Bidra med ditt språk', 'Contribute a language')}</p>
          <h1>{title}</h1>
          <p>
            {t(
              'En rad räcker. Skriv hur du skulle säga det och spara förslaget som en fil.',
              'One line is enough. Write it in your own words and save your suggestion as a file.',
            )}
          </p>
        </div>
        <div class="workspace" inert={reading}>
          <aside aria-labelledby="draft">
            <div class="paper">
              <h2 id="draft">{t('Ditt utkast', 'Your draft')}</h2>
              <label>
                {t('Språkkod', 'Language code')}
                <input
                  value={code}
                  name="language"
                  list="suggestions"
                  placeholder="fi"
                  autoComplete="off"
                  autoCapitalize="off"
                  maxLength={14}
                  spellcheck={false}
                  aria-invalid={!!code && !validCode(code)}
                  onInput={(e) => {
                    const next = e.currentTarget.value.trim()
                    if (!name || name === suggestions[code])
                      setName(Object.hasOwn(suggestions, next) ? suggestions[next] : '')
                    setCode(next)
                    change()
                  }}
                />
                <datalist id="suggestions">
                  {Object.entries(suggestions).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </datalist>
              </label>
              {!!code && !validCode(code) && (
                <p class="error">{t('Ange till exempel fi, de eller pt-BR.', 'Try fi, de or pt-BR.')}</p>
              )}
              <label>
                {t('Språkets eget namn', 'Native language name')}
                <input
                  name="name"
                  dir="auto"
                  value={name}
                  placeholder="Suomi"
                  autoComplete="off"
                  maxLength={48}
                  aria-invalid={!!name && !validName(name.trim())}
                  onInput={(e) => {
                    setName(e.currentTarget.value)
                    change()
                  }}
                />
              </label>
              {!!name && !validName(name.trim()) && (
                <p class="error">{t('Ange enbart språkets namn.', 'Enter just the language name.')}</p>
              )}
              <div class="meter">
                <p>
                  {t('Översatta rader', 'Translated lines')}{' '}
                  <strong>
                    {done} / {ordered.length}
                  </strong>
                </p>
                <progress
                  max={ordered.length}
                  value={done}
                  aria-label={t('Översatta rader', 'Translated lines')}
                />
              </div>
              {invalid.length > 0 && (
                <button class="error" onClick={() => jump(invalid[0], true)}>
                  {t('Kontrollera rad', 'Review line')} · {invalid[0]}
                </button>
              )}
              <button type="button" class="primary" disabled={!ready} onClick={download}>
                <Download aria-hidden="true" />
                {t('Spara JSON-fil', 'Save JSON file')}
              </button>
              {ready && (
                <button ref={reviewButton} type="button" onClick={() => inspect(parseProposal(raw))}>
                  {t('Granska mina förslag', 'Review my suggestions')}
                </button>
              )}
              <input
                ref={file}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                  const chosen = e.currentTarget.files?.[0]
                  e.currentTarget.value = ''
                  if (chosen) void open(chosen)
                }}
              />
              <button type="button" onClick={() => choose('open')}>
                <FolderOpen aria-hidden="true" />
                {t('Öppna utkast', 'Open draft')}
              </button>
              {ready && (
                <button class="combine-link" type="button" ref={merge} onClick={() => choose('merge')}>
                  {t('Kombinera utkast', 'Combine drafts')}
                </button>
              )}
              {notice === 'different' ? (
                <p class="error" role="alert">
                  {t(
                    'Välj en fil med samma språkkod som ditt utkast.',
                    'Choose a file with the same language code as your draft.',
                  )}
                </p>
              ) : notice === 'error' ? (
                <p class="error" role="alert">
                  {t(
                    'Filen gick inte att läsa. Välj ett giltigt JSON-utkast på högst 1 MiB.',
                    'Could not read the file. Choose a valid JSON draft of up to 1 MiB.',
                  )}
                </p>
              ) : (
                <p role="status">
                  {notice === 'download'
                    ? t(
                        'Nedladdningen har startat. Du kan öppna filen här igen.',
                        'Download started. You can reopen the file here.',
                      )
                    : notice === 'opened'
                      ? t('Utkastet är öppet.', 'Draft opened.')
                      : notice === 'merged'
                        ? t(
                            'Utkasten är kombinerade. Spara en ny fil för att behålla ändringarna.',
                            'Drafts combined. Save a new file to keep these changes.',
                          )
                        : t(
                            'Spara innan du stänger sidan. Inget skickas automatiskt.',
                            'Save before closing this page. Nothing is sent automatically.',
                          )}
                </p>
              )}
            </div>
            <div class="share">
              <h2>{t('Dela ditt förslag', 'Share your suggestion')}</h2>
              <p>
                {offline
                  ? t(
                      'Granska filen och lämna den till den som gav dig verktyget. Ta aldrig med nycklar eller kunduppgifter.',
                      'Review the file and share it with the person who gave you this editor. Never include keys or customer data.',
                    )
                  : t(
                      'Klistra in texten från filen i ett ärende på GitHub. Du behöver tillgång till projektet. Ta aldrig med nycklar eller kunduppgifter.',
                      'Paste the file contents into a GitHub issue. You need repository access. Never include keys or customer data.',
                    )}
              </p>
              {ready && (
                <details>
                  <summary>{t('Visa text att kopiera', 'Show text to copy')}</summary>
                  <textarea
                    aria-label={t('JSON att kopiera', 'JSON to copy')}
                    rows={8}
                    value={raw}
                    readOnly
                    onFocus={(e) => e.currentTarget.select()}
                  />
                </details>
              )}
              {!offline && (
                <a href={issues} target="_blank" rel="noopener noreferrer">
                  {t('Öppna formuläret', 'Open the issue form')} <ArrowUpRight aria-hidden="true" />
                </a>
              )}
            </div>
          </aside>
          <section class="paper phrases" aria-labelledby="list-title">
            <h2 ref={list} id="list-title" tabIndex={-1}>
              {t('Välj vad du vill översätta', 'Choose what to translate')}
            </h2>
            <div class="filters">
              <div>
                <Search aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  aria-label={t('Sök i originaltexter', 'Search source text')}
                  placeholder={t('Sök i originaltexter', 'Search source text')}
                  onInput={(e) => {
                    search(e.currentTarget.value)
                    go(0)
                  }}
                />
              </div>
              <select
                value={group}
                aria-label={t('Del av appen', 'App section')}
                onChange={(e) => {
                  filter(e.currentTarget.value)
                  go(0)
                }}
              >
                <option value="">{t('Hela appen', 'All sections')}</option>
                {groups.map((key) => (
                  <option key={key} value={key}>
                    {t(...areas[key])}
                  </option>
                ))}
              </select>
            </div>
            <div class="position flex">
              <p aria-live="polite">
                {matches.length
                  ? start + 1 + '–' + (start + rows.length) + ' ' + t('av', 'of') + ' ' + matches.length
                  : t('Inga träffar', 'No results')}
              </p>
              {missing && !!done && (
                <button class="end" type="button" onClick={() => jump(missing)}>
                  {t('Första tomma raden', 'First empty line')} <ChevronRight aria-hidden="true" />
                </button>
              )}
            </div>
            {!rows.length && <button onClick={resetFilter}>{t('Visa alla rader', 'Show all lines')}</button>}
            {rows.map((id) => {
              const bad = invalid.includes(id)
              const limit = maxMessageLength(id)
              const hasBrand = catalog.en.messages[id].includes('{brand}')
              return (
                <div class="phrase" key={id}>
                  <div>
                    <span class="key">
                      {t(...areas[area(id)])} · {id}
                    </span>
                    {(sv ? (['sv', 'en'] as const) : (['en', 'sv'] as const)).map((l) => (
                      <p key={l} lang={l}>
                        <span>{l.toUpperCase()}</span>
                        {catalog[l].messages[id]}
                      </p>
                    ))}
                  </div>
                  <div class="target">
                    <label htmlFor={id} class="rowLabel">
                      {name.trim() && validName(name.trim()) ? (
                        <bdi>{name}</bdi>
                      ) : (
                        t('Ditt förslag', 'Your suggestion')
                      )}
                      {lines[id]?.trim() && !bad && <Check aria-hidden="true" />}
                    </label>
                    <textarea
                      id={id}
                      name={id}
                      dir="auto"
                      autoComplete="off"
                      lang={validCode(code) ? code : undefined}
                      rows={catalog.en.messages[id].length > 70 ? 4 : 2}
                      value={lines[id] ?? ''}
                      maxLength={limit}
                      aria-invalid={bad}
                      aria-label={t('Förslag för ', 'Suggestion for ') + id}
                      aria-describedby={bad || hasBrand ? id + '-tip' : undefined}
                      placeholder={t('Skriv här…', 'Type here…')}
                      onInput={(e) => {
                        setLines({ ...lines, [id]: e.currentTarget.value })
                        change()
                      }}
                    />
                    {(bad || hasBrand) && (
                      <p class={bad ? 'error' : 'muted'} id={id + '-tip'}>
                        {hasBrand ? t('Behåll {brand} exakt en gång. ', 'Keep {brand} exactly once. ') : ''}
                        {bad &&
                          t(
                            'Använd vanlig text utan länkar, taggar eller radbrytningar.',
                            'Use plain text without links, tags or line breaks.',
                          )}
                      </p>
                    )}
                  </div>
                </div>
              )
            })}
            {!!rows.length && (
              <div class="pager">
                <button disabled={!page} onClick={() => toPage(page - 1)}>
                  <ChevronLeft aria-hidden="true" />
                  {t('Föregående', 'Previous')}
                </button>
                <span>
                  {page + 1} / {Math.ceil(matches.length / size)}
                </span>
                <button disabled={start + size >= matches.length} onClick={() => toPage(page + 1)}>
                  {t('Nästa', 'Next')}
                  <ChevronRight aria-hidden="true" />
                </button>
              </div>
            )}
          </section>
        </div>
        {draft && (
          <ReviewDraft
            language={language}
            draft={draft}
            finish={(line) => {
              inspect(undefined)
              if (line) jump(line, true)
              else returnTo.current = reviewButton.current
            }}
          />
        )}
        {review && (
          <CombineDrafts
            language={language}
            current={lines}
            other={review}
            finish={(result) => {
              if (result) {
                setLines(result)
                setDirty(true)
                announce('merged')
              }
              returnTo.current = merge.current
              compare(undefined)
            }}
          />
        )}
      </main>
    </div>
  )
}
render(<Editor />, document.getElementById('root')!)
