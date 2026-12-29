import { z } from 'zod'
import { modelSchema, id, time, type Lang } from '../../packages/contracts/model.ts'
import { quota, quotaSchema, credential } from '../../packages/core/provider.ts'
import { empty } from '../../packages/core/engine.ts'

const limit = 32 * 1024 * 1024
const encoded = z
  .string()
  .max(limit)
  .regex(/^[A-Za-z0-9+/]+={0,2}$/)
const header = z.strictObject({
  format: z.literal(1),
  kdf: z.literal('PBKDF2-SHA256'),
  iterations: z.literal(600000),
  salt: encoded.length(24),
  vault: z.uuid(),
  record: z.uuid(),
  revision: z.int().positive(),
})
const envelope = header.extend({ iv: encoded.length(16), ciphertext: encoded.min(24) })
export const imageSchema = z.strictObject({
  key: id,
  phase: z.enum(['open', 'resolved']),
  at: time,
  png: encoded.nullable(),
})
export const payload = z.strictObject({
  version: z.literal(1),
  token: z.union([credential, z.literal('')]),
  quota: quotaSchema,
  model: modelSchema,
  images: z.array(imageSchema).max(64),
})
export type Data = z.infer<typeof payload>
export type Envelope = z.infer<typeof envelope>
type Header = z.infer<typeof header>
const encoder = new TextEncoder()
export function encode(bytes: Uint8Array) {
  const native = (bytes as Uint8Array & { toBase64?: () => string }).toBase64
  if (native) return native.call(bytes)
  let result = ''
  for (let i = 0; i < bytes.length; i += 16384) result += String.fromCharCode(...bytes.subarray(i, i + 16384))
  return btoa(result)
}
function decode(s: string) {
  const native = (Uint8Array as typeof Uint8Array & { fromBase64?: (s: string) => Uint8Array<ArrayBuffer> })
    .fromBase64
  const bytes = native ? native(s) : decodeLegacy(s)
  if (encode(bytes) !== s) throw Error('format')
  return bytes
}
function decodeLegacy(s: string) {
  const b = atob(s)
  const bytes = new Uint8Array(b.length)
  for (let i = 0; i < b.length; i++) bytes[i] = b.charCodeAt(i)
  return bytes
}
function random(n: number) {
  return crypto.getRandomValues(new Uint8Array(n))
}
function aad(h: Header) {
  return encoder.encode(
    JSON.stringify(['vault', h.format, h.vault, h.record, h.revision, h.kdf, h.iterations, h.salt]),
  )
}
async function derive(phrase: string, h: Header) {
  const salt = decode(h.salt)
  if (salt.length !== 16 || phrase.length < 12 || phrase.length > 512) throw Error('format')
  const bytes = encoder.encode(phrase)
  const material = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey'])
  bytes.fill(0)
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: h.iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}
async function seal(data: Data, h: Header, key: CryptoKey): Promise<Envelope> {
  const iv = random(12)
  const bytes = encoder.encode(JSON.stringify(payload.parse(data)))
  if (bytes.length > limit * 0.74) throw Error('capacity')
  try {
    const ciphertext = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, tagLength: 128, additionalData: aad(h) },
      key,
      bytes,
    )
    return { ...h, iv: encode(iv), ciphertext: encode(new Uint8Array(ciphertext)) }
  } finally {
    bytes.fill(0)
  }
}
async function decrypt(e: Envelope, key: CryptoKey) {
  const bytes = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decode(e.iv), tagLength: 128, additionalData: aad(e) },
    key,
    decode(e.ciphertext),
  )
  try {
    return payload.parse(JSON.parse(new TextDecoder().decode(bytes)))
  } finally {
    new Uint8Array(bytes).fill(0)
  }
}
export async function fresh(phrase: string, data: Data) {
  const h: Header = {
    format: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: 600000,
    salt: encode(random(16)),
    vault: crypto.randomUUID(),
    record: crypto.randomUUID(),
    revision: 1,
  }
  const key = await derive(phrase, h)
  const e = await seal(data, h, key)
  await decrypt(e, key)
  return { e, key }
}
export async function open(raw: unknown, phrase: string) {
  const e = envelope.parse(raw)
  const key = await derive(phrase, e)
  return { key, e, data: await decrypt(e, key) }
}
export function portable(data: Data): Data {
  const result = structuredClone(data)
  result.token = ''
  result.quota = quota()
  result.model.error = 'cold'
  result.model.retry = null
  for (const s of result.model.config.services) s.approved = false
  for (const r of result.model.reports) r.approved = false
  result.model.config.attended = false
  return result
}
export async function restore(file: File, phrase: string) {
  if (file.size > limit + 2048) throw Error('size')
  const { data } = await open(JSON.parse(await file.text()), phrase)
  return portable(data)
}
export function blank(lang: Lang): Data {
  return {
    version: 1,
    model: empty(lang, Intl.DateTimeFormat().resolvedOptions().timeZone),
    token: '',
    quota: quota(),
    images: [],
  }
}
async function database() {
  if (!isSecureContext || !crypto.subtle || !navigator.locks || !globalThis.BroadcastChannel)
    throw Error('unsupported')
  return new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open('nocloop-v1', 1)
    r.onupgradeneeded = (event) => {
      if (event.oldVersion === 0) r.result.createObjectStore('vault')
      else r.transaction?.abort()
    }
    r.onerror = r.onblocked = () => reject(Error('storage'))
    r.onsuccess = () => {
      r.result.onversionchange = () => r.result.close()
      resolve(r.result)
    }
  })
}
export async function load() {
  const db = await database()
  try {
    return await new Promise<Envelope | undefined>((resolve, reject) => {
      const tx = db.transaction('vault', 'readonly')
      const r = tx.objectStore('vault').get('current')
      tx.oncomplete = () => resolve(r.result)
      tx.onabort = () => reject(Error('read'))
    })
  } finally {
    db.close()
  }
}
export async function commit(expected: Envelope | undefined, next: Envelope | null) {
  const db = await database()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('vault', 'readwrite', { durability: 'strict' })
      const store = tx.objectStore('vault')
      const r = store.get('current')
      r.onsuccess = () => {
        const old = r.result as Envelope | undefined
        if (
          old?.revision !== expected?.revision ||
          old?.vault !== expected?.vault ||
          old?.ciphertext !== expected?.ciphertext ||
          old?.iv !== expected?.iv ||
          old?.salt !== expected?.salt ||
          old?.record !== expected?.record ||
          old?.format !== expected?.format ||
          old?.iterations !== expected?.iterations ||
          old?.kdf !== expected?.kdf
        ) {
          tx.abort()
          return
        }
        if (next) store.put(next, 'current')
        else store.delete('current')
      }
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(Error('write'))
    })
  } finally {
    db.close()
  }
}
export class Vault {
  private live = true
  constructor(
    private e: Envelope,
    private key: CryptoKey,
  ) {}
  get size() {
    return this.e.ciphertext.length
  }
  get revision() {
    return this.e.revision
  }
  close() {
    this.live = false
  }
  async verify(phrase: string) {
    const { e } = await open(this.e, phrase)
    if (!this.live || e.vault !== this.e.vault) throw Error('locked')
  }
  async read() {
    const e = envelope.parse(await load())
    if (!this.live || e.vault !== this.e.vault || e.revision < this.e.revision) throw Error('stale')
    const data = await decrypt(e, this.key)
    if (!this.live) throw Error('locked')
    this.e = e
    return data
  }
  async write(data: Data) {
    const old = this.e
    const next = await seal(data, { ...header.parse(pick(old)), revision: old.revision + 1 }, this.key)
    if (!this.live) throw Error('locked')
    await commit(old, next)
    this.e = next
  }
  async change(phrase: string, data: Data) {
    const { e, key } = await fresh(phrase, data)
    if (!this.live) throw Error('locked')
    await commit(this.e, e)
    this.key = key
    this.e = e
  }
  async remove() {
    if (!this.live) throw Error('locked')
    await commit(this.e, null)
    this.close()
  }
}
function pick({ vault, record, format, revision, iterations, kdf, salt }: Envelope) {
  return { vault, record, format, revision, iterations, kdf, salt }
}
