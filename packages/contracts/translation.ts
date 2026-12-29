import JSONbig from 'json-bigint'
import english from '../../locales/en.json' with { type: 'json' }
import type { Message } from './language.ts'

export type Proposal = { language: string; name: string; messages: Partial<Record<Message, string>> }
export const messageIds = Object.keys(english.messages) as Message[]
const json = JSONbig({ strict: true })
const text = (value: unknown, max: number): value is string =>
  typeof value === 'string' &&
  !!value.trim() &&
  value.length <= max &&
  !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}<>@]|:\/\/|www\./iu.test(value)
export function validCode(code: string) {
  if (!/^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-(?:[A-Z]{2}|\d{3}))?$/.test(code)) return false
  try {
    return Intl.getCanonicalLocales(code)[0] === code
  } catch {
    return false
  }
}
export const validName = (name: string) =>
  text(name, 48) && name === name.trim() && /^[\p{L}\p{M}][\p{L}\p{M} .,'’()\d-]*$/u.test(name)
export const maxMessageLength = (id: Message) =>
  /^(sample|defaults)\.|^demo\.(platform|onCall|storePortal|apiLog|backupLink)$/.test(id) ? 80 : 480
export function validMessage(id: Message, value: unknown): value is string {
  if (!Object.hasOwn(english.messages, id)) return false
  const limit = maxMessageLength(id)
  if (!text(value, limit) || value !== value.trim()) return false
  if (limit === 80 && /\?|\b(?:\d{1,3}\.){3}\d{1,3}\b|[a-z\d]{28,}/i.test(value)) return false
  const tags = (s: string) => s.match(/\{brand\}/g)?.length ?? 0
  return tags(value) === tags(english.messages[id]) && !/[{}]/.test(value.replaceAll('{brand}', ''))
}
export function parseProposal(raw: string, full = false): Proposal {
  if (raw.length > 1024 * 1024) throw Error('File too large')
  const input = JSON.parse(raw) as Proposal
  json.parse(raw) // Reject duplicate keys as well as malformed JSON.
  if (
    !input ||
    typeof input !== 'object' ||
    Object.keys(input).length !== 3 ||
    typeof input.language !== 'string' ||
    !validCode(input.language) ||
    !validName(input.name) ||
    !input.messages ||
    typeof input.messages !== 'object' ||
    Array.isArray(input.messages)
  )
    throw Error('Invalid language file')
  const keys = Object.keys(input.messages) as Message[]
  if (!keys.length || keys.some((k) => !validMessage(k, input.messages[k])))
    throw Error('Invalid message or placeholder')
  if (full && messageIds.some((k) => !Object.hasOwn(input.messages, k))) throw Error('Incomplete translation')
  return { language: input.language, name: input.name, messages: { ...input.messages } }
}
