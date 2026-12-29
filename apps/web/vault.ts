import { z } from 'zod'
import { modelSchema, id, time, type Lang } from '../../packages/contracts/model.ts'
import { quota, quotaSchema, credential } from '../../packages/core/provider.ts'
import { empty } from '../../packages/core/engine.ts'

export const vaultCapacity = 32 * 1024 * 1024
const encoded = z
  .string()
  .max(vaultCapacity)
  .regex(/^[A-Za-z0-9+/]+={0,2}$/)
const header = z.strictObject({
  format: z.union([z.literal(1), z.literal(2)]),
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
// Only the installed vault uses the encrypted index. Portable files retain
// the self-contained original format, including their bounded image history.
const reference = z.strictObject({ record: z.uuid(), revision: z.int().positive() })
const indexed = payload.extend({
  version: z.literal(2),
  images: z.array(reference).max(64),
})
type Image = z.infer<typeof imageSchema>
type Photo = { ref: z.infer<typeof reference>; bytes: number }
export type Records = { keys: IDBValidKey[]; values: unknown[] }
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
function aad(h: Header, store: 'vault' | 'image') {
  return encoder.encode(
    JSON.stringify([store, h.format, h.vault, h.record, h.revision, h.kdf, h.iterations, h.salt]),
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
async function seal(
  data: unknown,
  h: Header,
  key: CryptoKey,
  store: 'vault' | 'image' = 'vault',
): Promise<Envelope> {
  const iv = random(12)
  const bytes = encoder.encode(JSON.stringify(data))
  try {
    if (bytes.length > vaultCapacity * 0.74) throw Error('capacity')
    const ciphertext = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, tagLength: 128, additionalData: aad(h, store) },
      key,
      bytes,
    )
    return { ...h, iv: encode(iv), ciphertext: encode(new Uint8Array(ciphertext)) }
  } finally {
    bytes.fill(0)
  }
}
async function decrypt(e: Envelope, key: CryptoKey, store: 'vault' | 'image' = 'vault'): Promise<unknown> {
  const bytes = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decode(e.iv), tagLength: 128, additionalData: aad(e, store) },
    key,
    decode(e.ciphertext),
  )
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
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
  const e = await seal(payload.parse(data), h, key)
  payload.parse(await decrypt(e, key))
  return { e, key }
}
export async function open(raw: unknown, phrase: string) {
  const e = envelope.parse(raw)
  if (e.format !== 1) throw Error('format')
  const key = await derive(phrase, e)
  return { key, e, data: payload.parse(await decrypt(e, key)) }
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
  if (file.size > vaultCapacity + 2048) throw Error('size')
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
export async function exists() {
  const db = await database()
  try {
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction('vault', 'readonly')
      const count = tx.objectStore('vault').count()
      tx.oncomplete = () => resolve(count.result > 0)
      tx.onabort = () => reject(Error('read'))
    })
  } finally {
    db.close()
  }
}
export async function load() {
  const db = await database()
  try {
    // Both requests share one transaction, even if a different tab commits.
    return await new Promise<Records | undefined>((resolve, reject) => {
      const tx = db.transaction('vault', 'readonly')
      const store = tx.objectStore('vault')
      const keys = store.getAllKeys(undefined, 66)
      const values = store.getAll(undefined, 66)
      tx.oncomplete = () =>
        resolve(keys.result.length ? { keys: keys.result, values: values.result } : undefined)
      tx.onabort = () => reject(Error('read'))
    })
  } finally {
    db.close()
  }
}
export async function commit(
  expected: Envelope | undefined,
  next: Envelope | null,
  {
    previous = [],
    add = [],
    remove = [],
  }: {
    previous?: string[]
    add?: Envelope[]
    remove?: string[]
  } = {},
) {
  const expectedKeys = new Set(expected ? ['current', ...previous] : [])
  const db = await database()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('vault', 'readwrite', { durability: 'strict' })
      const store = tx.objectStore('vault')
      // Check the previous record set in the same transaction as the root
      // comparison. Missing or unexpected images must not be silently adopted.
      const keys = store.getAllKeys(undefined, 66)
      const r = store.get('current')
      r.onsuccess = () => {
        const old = r.result as Envelope | undefined
        if (
          keys.result.length !== expectedKeys.size ||
          keys.result.some((id) => typeof id !== 'string' || !expectedKeys.has(id)) ||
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
        try {
          if (!next || next.vault !== expected?.vault) store.clear()
          for (const id of remove) store.delete(id)
          for (const image of add) store.add(image, image.record)
          if (next) store.put(next, 'current')
        } catch {
          tx.abort()
        }
      }
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(Error('write'))
    })
  } finally {
    db.close()
  }
}
export class Vault {
  private photos = new Map<Image, Photo>()
  constructor(
    private e: Envelope,
    private key: CryptoKey | null,
  ) {}
  static async unlock(records: Records | undefined, phrase: string) {
    const root = current(records)
    const vault = new Vault(root, await derive(phrase, root))
    const data = await vault.readSnapshot(root, records!)
    return { vault, data }
  }
  get size() {
    let bytes = this.e.ciphertext.length
    for (const photo of this.photos.values()) bytes += photo.bytes
    return bytes
  }
  get revision() {
    return this.e.revision
  }
  private get records() {
    return [...this.photos.values()].map(({ ref }) => ref.record)
  }
  close() {
    this.key = null
    this.photos.clear()
  }
  async verify(phrase: string) {
    const e = this.e
    await decrypt(e, await derive(phrase, e))
    if (!this.key || e.vault !== this.e.vault) throw Error('locked')
  }
  async read() {
    const records = await load()
    const e = current(records)
    if (e.vault !== this.e.vault || e.revision < this.e.revision) throw Error('stale')
    return this.readSnapshot(e, records!)
  }
  private async readSnapshot(e: Envelope, records: Records): Promise<Data> {
    if (!this.key) throw Error('locked')
    const raw = await decrypt(e, this.key)
    const photos = new Map<Image, Photo>()
    let data: Data
    if (e.format === 1) {
      if (records.keys.length !== 1) throw Error('format')
      data = payload.parse(raw)
    } else {
      const index = indexed.parse(raw)
      if (records.keys.length !== 1 + index.images.length) throw Error('format')
      let total = e.ciphertext.length
      const seen = new Set([e.record])
      const rows = index.images.map((ref) => {
        if (seen.has(ref.record) || ref.revision > e.revision) throw Error('format')
        seen.add(ref.record)
        const row = envelope.parse(records.values[records.keys.indexOf(ref.record)])
        total += row.ciphertext.length
        if (
          total > vaultCapacity ||
          row.record !== ref.record ||
          row.revision !== ref.revision ||
          row.vault !== e.vault ||
          row.salt !== e.salt ||
          row.format !== 2
        )
          throw Error('format')
        return { row, ref }
      })
      // Keep input order and bound concurrent Web Crypto work on small devices.
      for (let i = 0; i < rows.length; i += 8) {
        const key = this.key
        if (!key) throw Error('locked')
        const batch = await Promise.all(
          rows.slice(i, i + 8).map(async ({ row, ref }) => {
            const image = Object.freeze(imageSchema.parse(await decrypt(row, key, 'image')))
            return { image, ref, bytes: row.ciphertext.length }
          }),
        )
        for (const { image, ref, bytes } of batch) photos.set(image, { ref, bytes })
      }
      data = { ...index, version: 1, images: [...photos.keys()] }
    }
    if (!this.key) throw Error('locked')
    this.photos = photos
    this.e = e
    return data
  }
  async write(data: Data) {
    const old = this.e
    const h = header.parse({ ...pick(old), revision: old.revision + 1 })
    if (!this.key) throw Error('locked')
    // Legacy envelopes remain intact until the first write with a picture.
    if (old.format === 1 && data.images.length === 0) {
      const next = await seal(payload.parse(data), h, this.key)
      if (!this.key) throw Error('locked')
      await commit(old, next)
      this.e = next
      return
    }
    h.format = 2
    if (data.version !== 1 || data.images.length > 64) throw Error('format')
    const photos = new Map<Image, Photo>()
    const add: Envelope[] = []
    let bytes = 0
    for (const image of data.images) {
      if (!this.key) throw Error('locked')
      if (photos.has(image)) throw Error('format')
      // Session operations preserve references to unchanged, frozen images.
      let photo = this.photos.get(image)
      if (!photo) {
        const row = await seal(
          imageSchema.parse(image),
          { ...h, record: crypto.randomUUID() },
          this.key,
          'image',
        )
        add.push(row)
        photo = { ref: { record: row.record, revision: row.revision }, bytes: row.ciphertext.length }
      }
      photos.set(Object.freeze(image), photo)
      bytes += photo.bytes
      if (bytes > vaultCapacity) throw Error('capacity')
    }
    const images = [...photos.values()].map(({ ref }) => ref)
    const snapshot = indexed.parse({ ...data, version: 2, images })
    if (!this.key) throw Error('locked')
    const next = await seal(snapshot, h, this.key)
    if (bytes + next.ciphertext.length > vaultCapacity * 0.98) throw Error('capacity')
    const remove = [...this.photos]
      .filter(([image]) => !photos.has(image))
      .map(([, photo]) => photo.ref.record)
    if (!this.key) throw Error('locked')
    await commit(old, next, { previous: this.records, add, remove })
    if (!this.key) return
    this.e = next
    this.photos = photos
  }
  async change(phrase: string, data: Data) {
    const { e, key } = await fresh(phrase, data)
    if (!this.key) throw Error('locked')
    await commit(this.e, e, { previous: this.records })
    if (!this.key) return
    this.photos.clear()
    this.key = key
    this.e = e
  }
  async remove() {
    if (!this.key) throw Error('locked')
    await commit(this.e, null, { previous: this.records })
    this.close()
  }
}
function current(records: Records | undefined) {
  if (!records || records.keys.length > 65 || records.keys.length !== records.values.length)
    throw Error('format')
  return envelope.parse(records.values[records.keys.indexOf('current')])
}
function pick({ vault, record, format, revision, iterations, kdf, salt }: Envelope) {
  return { vault, record, format, revision, iterations, kdf, salt }
}
