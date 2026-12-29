import {
  closeSync,
  existsSync,
  fsyncSync,
  fstatSync,
  openSync,
  readFileSync,
  mkdirSync,
  renameSync,
  statfsSync,
  lstatSync,
  unlinkSync,
  writeFileSync,
  ftruncateSync,
  constants,
} from 'node:fs'
import { join, resolve, relative } from 'node:path'
import { homedir } from 'node:os'
import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { empty } from '../../packages/core/engine.ts'
import { modelSchema } from '../../packages/contracts/model.ts'
import { quota, quotaSchema } from '../../packages/core/provider.ts'
export const dir = () => resolve(process.env.NOCLOOP_HOME || join(homedir(), '.nocloop'))
export const stateSchema = z.strictObject({
  version: z.literal(1),
  model: modelSchema,
  quota: quotaSchema,
  commands: z.array(z.uuid()).max(512),
})
export type State = z.infer<typeof stateSchema>
const cap = 256 * 1024 * 1024,
  maxRecord = 16 * 1024 * 1024
export const digest = (data: Buffer | string) => createHash('sha256').update(data).digest('hex')
const syncDir = (directory: string) => {
  if (process.platform === 'win32') return
  const fd = openSync(directory, 'r')
  try {
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
}
export function secure(directory: string) {
  if (
    !relative(process.cwd(), directory).startsWith('..') &&
    !/^[A-Za-z]:/.test(relative(process.cwd(), directory))
  )
    throw Error('Use storage outside the checkout')
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const stat = lstatSync(directory)
  if (!stat.isDirectory() || (process.getuid && stat.uid !== process.getuid())) throw Error('Unsafe storage')
  if (process.platform !== 'win32' && (stat.mode & 0o077) !== 0) throw Error('Private directory required')
}
export function atomic(directory: string, name: string, data: string | Buffer) {
  const tmp = join(directory, '.' + randomUUID() + '.tmp')
  const fd = openSync(tmp, 'wx', 0o600)
  try {
    writeFileSync(fd, data)
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
  renameSync(tmp, join(directory, name))
  syncDir(directory)
}
export function secret(path: string) {
  const stat = lstatSync(path)
  if (
    !stat.isFile() ||
    stat.size > 4096 ||
    (process.platform !== 'win32' &&
      ((stat.mode & 0o077) !== 0 || (process.getuid && stat.uid !== process.getuid())))
  )
    throw Error('Unsafe secret')
  return readFileSync(path, 'utf8').trim()
}
const frame = (state: State) => {
  const body = Buffer.from(JSON.stringify(stateSchema.parse(state)))
  if (body.length > maxRecord) throw Error('Capacity')
  return Buffer.concat([
    Buffer.from(body.length.toString(16).padStart(8, '0') + ' ' + digest(body) + ' '),
    body,
    Buffer.from('\n'),
  ])
}
function scan(file: string, torn: boolean) {
  const buf = readFileSync(file)
  if (buf.length > cap) throw Error('Capacity')
  let pos = 0,
    latest: State | undefined
  while (pos < buf.length) {
    if (buf.length - pos < 74) break
    const head = buf.toString('utf8', pos, pos + 74)
    if (!/^[a-f0-9]{8} [a-f0-9]{64} $/.test(head)) throw Error('Journal header')
    const length = parseInt(head.slice(0, 8), 16)
    if (length > maxRecord || length === 0) throw Error('Journal length')
    const end = pos + 74 + length
    if (end >= buf.length) {
      if (buf.indexOf(10, pos + 74) !== -1) throw Error('Interior damage')
      break
    }
    const body = buf.subarray(pos + 74, end)
    if (buf[end] !== 10 || digest(body) !== head.slice(9, 73)) throw Error('Journal checksum')
    const next = stateSchema.parse(JSON.parse(body.toString('utf8')))
    if (latest && next.model.revision <= latest.model.revision) throw Error('Revision order')
    latest = next
    pos = end + 1
  }
  if (pos !== buf.length && !torn) throw Error('Incomplete snapshot')
  return { latest, pos, size: buf.length }
}
export function freeSpace(directory: string) {
  const s = statfsSync(directory)
  return s.bavail * s.bsize
}
export class Journal {
  readonly path: string
  readonly snapshot: string
  private lock: string
  private nonce = randomUUID()
  private closed = false
  private bytes = 0
  repaired = false
  state: State
  constructor(readonly directory: string) {
    secure(directory)
    this.path = join(directory, 'events.v1')
    this.snapshot = join(directory, 'snapshot.v1')
    this.lock = join(directory, '.writer')
    this.acquire()
    try {
      const start: State = { version: 1, model: empty(), quota: quota(), commands: [] }
      if (!existsSync(this.snapshot) && !existsSync(this.path)) atomic(directory, 'snapshot.v1', frame(start))
      const snap = scan(this.snapshot, false).latest
      if (!snap) throw Error('No snapshot')
      this.state = snap
      if (existsSync(this.path)) {
        const r = scan(this.path, true)
        if (r.latest && r.latest.model.revision > snap.model.revision) this.state = r.latest
        this.bytes = r.pos
        if (r.pos !== r.size) {
          const fd = openSync(this.path, 'r+')
          try {
            ftruncateSync(fd, r.pos)
            fsyncSync(fd)
          } finally {
            closeSync(fd)
          }
          this.repaired = true
        }
      }
    } catch (err) {
      this.close()
      throw err
    }
  }
  private acquire() {
    if (existsSync(this.lock)) {
      const pid = Number(secret(this.lock).split(' ')[0])
      if (!Number.isSafeInteger(pid) || pid <= 0) throw Error('Writer lock requires review')
      try {
        process.kill(pid, 0)
        throw Error('Already running')
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ESRCH') throw e
      }
      const stale = secret(this.lock)
      if (Number(stale.split(' ')[0]) !== pid) throw Error('Writer changed')
      unlinkSync(this.lock)
    }
    writeFileSync(this.lock, process.pid + ' ' + this.nonce, { mode: 0o600, flag: 'wx' })
  }
  private owned() {
    return !this.closed && secret(this.lock) === process.pid + ' ' + this.nonce
  }
  // Only reservations from the current revision can be newer than the journal.
  // Keep the reservation small so each request does not rewrite incident history.
  budget() {
    const path = join(this.directory, 'window.v1')
    if (existsSync(path)) {
      const saved = z
        .strictObject({ revision: z.int().nonnegative(), quota: quotaSchema })
        .parse(JSON.parse(secret(path)))
      if (saved.revision === this.state.model.revision) return saved.quota
      if (saved.revision > this.state.model.revision) throw Error('Newer reservation')
    }
    return structuredClone(this.state.quota)
  }
  reserve(q: State['quota']) {
    if (!this.owned()) throw Error('Writer required')
    atomic(
      this.directory,
      'window.v1',
      JSON.stringify({
        revision: this.state.model.revision,
        quota: quotaSchema.parse(q),
      }),
    )
  }
  write(next: State) {
    if (!this.owned() || next.model.revision !== this.state.model.revision + 1)
      throw Error('Revision conflict')
    const record = frame(next)
    if (freeSpace(this.directory) < record.length * 3 + 16777216) throw Error('Disk full')
    if (this.bytes + record.length > 32 * 1024 * 1024) this.compact()
    const fd = openSync(
      this.path,
      constants.O_WRONLY | constants.O_APPEND | constants.O_CREAT | (constants.O_NOFOLLOW ?? 0),
      0o600,
    )
    try {
      if (fstatSync(fd).size !== this.bytes) throw Error('Journal changed')
      writeFileSync(fd, record)
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
    if (!this.bytes) syncDir(this.directory)
    this.bytes += record.length
    this.state = next
  }
  compact() {
    if (!this.owned()) throw Error('Writer required')
    atomic(this.directory, 'snapshot.v1', frame(this.state))
    if (scan(this.snapshot, false).latest?.model.revision !== this.state.model.revision)
      throw Error('Snapshot invalid')
    atomic(this.directory, 'events.v1', '')
    this.bytes = 0
  }
  close() {
    if (this.owned()) unlinkSync(this.lock)
    this.closed = true
  }
}
