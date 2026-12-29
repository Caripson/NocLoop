import { catalog } from '../../locales/catalog.ts'
import { brand } from '../../brand.ts'

export type LanguageCode = keyof typeof catalog
export type Message = keyof typeof catalog.en.messages
export const languages = Object.keys(catalog) as [LanguageCode, ...LanguageCode[]]
export const languageName = (code: LanguageCode) => catalog[code].name
export const tx = (lang: LanguageCode) => (key: Message) =>
  catalog[lang].messages[key].replaceAll('{brand}', brand.name)
