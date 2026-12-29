import { ChevronDown, Globe2 } from 'lucide-preact'
import { useEffect, useState } from 'preact/hooks'
import { type LanguageCode, languages, languageName, tx } from '../contracts/language.ts'

export const siteLanguages = ['en', 'sv'] as const
export type SiteLanguage = (typeof siteLanguages)[number]
export const siteHome = (code: LanguageCode) => (code === 'sv' ? '../sv/' : '../')

/** Only an explicit public language choice belongs in a deep link. Never copy a
 * private profile's language or any other setting into the address bar. */
export function usePageLanguage<L extends LanguageCode>(available: readonly ['en', ...L[]]) {
  const fromLink = () => available.find((code) => location.hash === '#' + code) ?? 'en'
  const [language, set] = useState<L | 'en'>(fromLink)
  useEffect(() => {
    const change = () => set(fromLink())
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [available])
  useEffect(() => {
    const credits = document.querySelector('.credits > summary')
    if (credits) credits.textContent = tx(language)('demo.licenses')
  }, [language])
  function choose(code: L | 'en') {
    set(code)
    try {
      history.replaceState(null, '', '#' + code)
    } catch {
      // Some file viewers restrict history changes. The picker still works.
    }
  }
  return [language, choose] as const
}

export function LanguageOptions({ available = languages }: { available?: readonly LanguageCode[] }) {
  return (
    <>
      {available.map((code) => (
        <option key={code} value={code} lang={code}>
          {languageName(code)}
        </option>
      ))}
    </>
  )
}

export function LanguageFace({ lang, decorative }: { lang: LanguageCode; decorative?: boolean }) {
  return (
    <span class="language-face" aria-hidden={decorative}>
      <Globe2 aria-hidden="true" />
      <span class="language-name">{languageName(lang)}</span>
      <span class="language-code">{lang.toUpperCase()}</span>
      <ChevronDown aria-hidden="true" />
    </span>
  )
}

export function Language<L extends LanguageCode>({
  lang,
  set,
  available,
}: {
  lang: L
  set: (l: L) => void
  available?: readonly L[]
}) {
  const label = tx(lang)('wall.language')
  return (
    <div class="language-picker" title={label + ' · ' + languageName(lang)}>
      <LanguageFace lang={lang} decorative />
      <select class="lang" aria-label={label} value={lang} onChange={(e) => set(e.currentTarget.value as L)}>
        <LanguageOptions available={available} />
      </select>
    </div>
  )
}
