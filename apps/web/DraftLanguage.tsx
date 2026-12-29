import { languages, languageName } from '../../packages/contracts/language.ts'
import { validCode, validName } from '../../packages/contracts/translation.ts'
import type { SiteLanguage } from '../../packages/views/Language.tsx'

// Suggestions for contributors are independent of the languages available in the app.
const names: Record<string, string> = {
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
  ...Object.fromEntries(languages.map((code) => [code, languageName(code)])),
}
const suggested = (code: string) => (Object.hasOwn(names, code) ? names[code] : '')
const available = new Set<string>(languages)
const more = Object.keys(names).filter((code) => !available.has(code))
export type Target = { code: string; name: string; manual?: boolean }

export function DraftLanguage({
  language,
  target,
  update,
}: {
  language: SiteLanguage
  target: Target
  update: (value: Target) => void
}) {
  const sv = language === 'sv'
  const { code, name } = target
  // Preserve the contributor's spelling when reopening a file, even for an installed locale.
  const manual = target.manual || (!!code && name !== suggested(code))
  const option = (id: string) => (
    <option key={id} lang={id} value={id}>
      {names[id]}
    </option>
  )
  return (
    <>
      <label class="draft-language">
        {sv ? 'Översätt till' : 'Translate into'}
        <select
          name="target"
          value={manual ? 'other' : code}
          onChange={(e) => {
            const id = e.currentTarget.value
            update(id === 'other' ? { code: '', name: '', manual: true } : { code: id, name: suggested(id) })
          }}
        >
          <option value="" disabled>
            {sv ? 'Välj ett språk' : 'Choose a language'}
          </option>
          <optgroup label={sv ? 'Förbättra ett befintligt språk' : 'Improve an existing language'}>
            {languages.map(option)}
          </optgroup>
          {!!more.length && (
            <optgroup label={sv ? 'Föreslå ett nytt språk' : 'Suggest a new language'}>
              {[...more].sort((a, b) => names[a].localeCompare(names[b], language)).map(option)}
            </optgroup>
          )}
          <option value="other">{sv ? 'Annat språk…' : 'Other language…'}</option>
        </select>
      </label>
      {manual && (
        <>
          <label>
            {sv ? 'Språkkod' : 'Language code'}
            <input
              value={code}
              name="language"
              autoComplete="off"
              autoCapitalize="off"
              maxLength={14}
              spellcheck={false}
              aria-invalid={!!code && !validCode(code)}
              onInput={(e) => {
                const next = e.currentTarget.value.trim()
                update({
                  code: next,
                  name: !name || name === suggested(code) ? suggested(next) : name,
                  manual: true,
                })
              }}
            />
          </label>
          <label>
            {sv ? 'Språkets eget namn' : 'Native language name'}
            <input
              value={name}
              name="name"
              dir="auto"
              autoComplete="off"
              maxLength={48}
              aria-invalid={!!name && !validName(name.trim())}
              onInput={(e) => update({ code, name: e.currentTarget.value, manual: true })}
            />
          </label>
          {!!code && !validCode(code) ? (
            <p class="error">{sv ? 'Ange till exempel fi, de eller pt-BR.' : 'Try fi, de or pt-BR.'}</p>
          ) : !!name && !validName(name.trim()) ? (
            <p class="error">{sv ? 'Ange enbart språkets namn.' : 'Enter just the language name.'}</p>
          ) : (
            !code && <p>{sv ? 'Ange till exempel fi och Suomi.' : 'For example, enter fi and Suomi.'}</p>
          )}
        </>
      )}
    </>
  )
}
