import { catalog } from '../../locales/catalog.ts'
import { brand } from '../../brand.ts'

export type LanguageCode = keyof typeof catalog
export type Message = keyof typeof catalog.en.messages
// English stays first even if a reviewed locale sorts ahead of en.json.
export const languages: ['en', ...LanguageCode[]] = [
  'en',
  ...(Object.keys(catalog) as LanguageCode[]).filter((code) => code !== 'en'),
]
export const languageName = (code: LanguageCode) => catalog[code].name
export const tx = (lang: LanguageCode) => (key: Message) =>
  catalog[lang].messages[key].replaceAll('{brand}', brand.name)
