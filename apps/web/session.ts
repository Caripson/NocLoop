import { Vault, encode, fresh, portable, type Data } from './vault.ts'
import { allocate, UptimeRobot } from '../../packages/core/provider.ts'
import { defaults, reduce } from '../../packages/core/engine.ts'
import { Scheduler } from '../../packages/core/scheduler.ts'
import { download, revoke } from './files.ts'
import { raster } from './export.ts'
import { project } from '../../packages/views/evidence.ts'
import type { Command, Model } from '../../packages/contracts/model.ts'

export class Session {
  private control = new AbortController()
  private channel = new BroadcastChannel('nocloop-lock')
  private controller = new AbortController()
  private release?: () => void
  private serial = Promise.resolve()
  private timer?: number
  private scheduler?: Scheduler
  private pending = false
  private generation = 0
  private seen = performance.now()
  private wall = Date.now()
  private epoch = performance.now()
  private failed = false
  attendedScreen = false
  private refreshed = false
  leader = false
  persistent = false
  constructor(
    private store: Vault,
    private data: Data,
    private notify: () => void,
    private onLock: () => void,
  ) {
    this.channel.onmessage = ({ data }) => {
      if (data === 'lock') this.lock(false)
      else if (data === 'read' && this.leader && this.refreshed) this.channel.postMessage(this.store.revision)
      else if (data === 'refresh' && this.leader) resume()
      else if (data === 'stale' && !this.leader) {
        this.invalidate()
        this.notify()
      } else if (
        !this.leader &&
        Number.isSafeInteger(data) &&
        (data > store.revision || (data === store.revision && !this.refreshed))
      ) {
        const generation = this.generation
        void this.queue(async () => {
          if (this.leader || generation !== this.generation) return
          try {
            const snapshot = await this.store.read()
            if (this.leader || generation !== this.generation) return
            this.data = snapshot
            this.refreshed = true
            this.notify()
          } catch {
            this.lock(false)
          }
        })
      }
    }
    const options = { signal: this.control.signal }
    for (const e of ['pointerdown', 'keydown', 'touchstart'])
      window.addEventListener(
        e,
        () => {
          this.seen = performance.now()
        },
        options,
      )
    window.addEventListener('pagehide', () => this.lock(false), options)
    window.addEventListener(
      'pageshow',
      (e) => {
        if (e.persisted) this.lock()
      },
      options,
    )
    const resume = () => {
      if (!this.alive) return
      if (this.leader) {
        this.reset()
        this.tick()
      } else {
        this.invalidate()
        this.channel.postMessage('refresh')
      }
      this.notify()
    }
    const suspend = () => {
      this.invalidate()
      this.notify()
    }
    this.channel.postMessage('read')
    document.addEventListener(
      'visibilitychange',
      () => {
        if (!document.hidden) resume()
      },
      options,
    )
    document.addEventListener('freeze', suspend, options)
    document.addEventListener('resume', resume, options)
    window.addEventListener('online', resume, options)
    window.addEventListener('offline', suspend, options)
    void navigator.storage
      ?.persisted?.()
      .then((v) => {
        if (this.alive) {
          this.persistent = v
          this.notify()
        }
      })
      .catch(() => {})
    this.timer = window.setInterval(() => this.tick(), 1000)
    void navigator.locks
      .request('nocloop-poller', { signal: this.control.signal }, async () => {
        if (!this.alive) return
        try {
          this.data = await this.store.read()
          if (!this.alive) return
          this.leader = true
          this.reset()
          this.notify()
          this.tick()
          await new Promise<void>((ok) => {
            this.release = ok
          })
        } catch {
          this.lock(false)
        }
      })
      .catch(() => this.lock(false))
  }
  get alive() {
    return !this.control.signal.aborted
  }
  get connected() {
    return !!this.data.token
  }
  get bytes() {
    return this.store.size
  }
  get model(): Model {
    const m = this.data.model
    if (this.failed) return { ...m, error: 'disk' }
    if (!navigator.onLine) return { ...m, error: 'offline' }
    return this.refreshed ? m : { ...m, error: 'cold' }
  }
  private queue<T>(task: () => Promise<T>) {
    const result = this.serial.then(() => {
      if (!this.alive) throw Error('locked')
      return task()
    })
    this.serial = result.then(
      () => {},
      () => {},
    )
    return result
  }
  private invalidate() {
    this.generation++
    this.controller.abort()
    this.refreshed = false
    if (this.leader) this.channel.postMessage('stale')
  }
  private reset() {
    this.invalidate()
    this.controller = new AbortController()
    allocate(this.data.quota, this.data.model.config.budget)
    if (!this.data.token) {
      this.scheduler = undefined
      return
    }
    const api = new UptimeRobot(
      this.data.token,
      this.data.quota,
      undefined,
      Date.now,
      Math.random,
      async () => this.persist(this.data),
    )
    this.scheduler = new Scheduler(api, () => api.remaining())
  }
  private async persist(next: Data) {
    if (!this.alive || this.failed) throw Error('locked')
    try {
      await this.store.write(next)
      if (!this.alive) return
      this.data = next
    } catch {
      this.failed = true
      if (this.alive) {
        this.invalidate()
        this.notify()
      }
      throw Error('disk')
    }
  }
  private async accept(model: Model, pollGeneration?: number) {
    const before = this.data.model
    const images = this.data.images.filter(
      (v) =>
        v.at > Date.now() - 7 * 86400000 && model.reports.some((r) => r.key === v.key && r.phase === v.phase),
    )
    const additions = model.reports.filter(
      (r) => !before.reports.some((v) => v.key === r.key && v.phase === r.phase),
    )
    await this.persist({ ...this.data, model, images })
    if (!this.alive) return
    // Only the two critical lists (or a visible polling error) settle a resume.
    // A settings edit, chart, quota reservation or late write cannot do that.
    if (pollGeneration === this.generation) this.refreshed = true
    if (this.refreshed) this.channel.postMessage(this.store.revision)
    this.notify()
    if (additions.length) {
      const updated = images.slice()
      for (const report of additions.slice(-64)) {
        if (!this.alive) return
        let png: string | null = null
        try {
          const blob = await raster(project(report, 'operator', report.language))
          png = encode(new Uint8Array(await blob.arrayBuffer()))
        } catch {
          /* Explicit null records the text fallback. */
        }
        updated.push({ key: report.key, phase: report.phase, at: report.created, png })
      }
      await this.persist({ ...this.data, images: updated.slice(-64) })
      this.notify()
    }
  }
  private tick() {
    const m = this.data.model,
      now = Date.now(),
      mono = performance.now()
    if (
      !(this.attendedScreen && m.config.attended) &&
      (mono - this.seen > m.config.idleMinutes * 60000 || now - this.wall > m.config.idleMinutes * 60000)
    ) {
      this.lock()
      return
    }
    if (Math.abs(now - this.wall - (mono - this.epoch)) > 5000 || mono - this.epoch > 15000) {
      if (this.leader) this.reset()
      else {
        this.invalidate()
        this.channel.postMessage('refresh')
      }
      this.notify()
    }
    this.wall = now
    this.epoch = mono
    if (
      this.pending ||
      !this.leader ||
      !this.scheduler ||
      this.controller.signal.aborted ||
      this.failed ||
      !navigator.onLine ||
      now < this.scheduler.due
    )
      return
    this.pending = true
    const generation = this.generation
    void this.queue(async () => {
      if (generation !== this.generation) return
      const sync = this.scheduler!,
        signal = this.controller.signal
      const next = await sync.poll(this.data.model, signal)
      if (signal.aborted || generation !== this.generation) return
      if (next !== this.data.model) await this.accept(next, generation)
      if (!next.error && !signal.aborted) this.charts()
    })
      .catch(() => {
        if (this.alive && !this.failed) {
          this.refreshed = false
          this.channel.postMessage('stale')
          this.notify()
        }
      })
      .finally(() => {
        this.pending = false
      })
  }
  private charts() {
    const sync = this.scheduler,
      signal = this.controller.signal
    if (!sync || signal.aborted || !this.refreshed || this.failed) return
    void this.queue(async () => {
      if (signal.aborted || this.failed) return
      const extra = await sync.enrich(this.data.model, signal)
      if (!signal.aborted && this.alive && extra !== this.data.model) await this.accept(extra)
    }).catch(() => {})
  }
  private writable() {
    if (!this.leader || this.failed || !this.alive) throw Error('readonly')
  }
  async verify(phrase: string) {
    await this.store.verify(phrase)
  }
  async dispatch(cmd: Command, expected: Model) {
    this.writable()
    await this.queue(async () => {
      // The serialized poll may advance telemetry while a theme is in the
      // queue. Only a scoped theme edit can survive a new measurement, and
      // only if the exact configuration the operator reviewed is still current.
      const latest = this.data.model
      if (
        latest.revision !== expected.revision &&
        !(cmd.type === 'theme' && latest.config === expected.config)
      )
        throw Error('conflict')
      const previousBudget = this.data.model.config.budget
      const next = reduce(this.data.model, cmd, defaults, Date.now()).next
      if (next.error === 'clock') throw Error('clock')
      await this.accept(next)
      if (cmd.type === 'configure' && (next.error === 'cold' || next.config.budget !== previousBudget))
        this.reset()
      else if (
        cmd.type === 'configure' &&
        !next.error &&
        next.config.services.some((s) => !latest.config.services.some((old) => old.id === s.id))
      )
        this.charts()
    })
    this.tick()
  }
  async connect(token: string) {
    this.writable()
    new UptimeRobot(token)
    this.invalidate()
    this.notify()
    await this.queue(async () => {
      const budget = { ...this.data.quota, denied: false }
      const model = {
        ...this.data.model,
        error: 'cold' as const,
        retry: null,
        revision: this.data.model.revision + 1,
        historyAt: null,
      }
      await this.persist({ ...this.data, token, quota: budget, model })
      this.reset()
      this.notify()
    })
    this.tick()
  }
  async backup(phrase: string) {
    await this.store.verify(phrase)
    const { e } = await fresh(phrase, portable(this.data))
    if (this.alive) download(new Blob([JSON.stringify(e)], { type: 'application/json' }), 'vault')
  }
  async change(phrase: string) {
    this.writable()
    await this.queue(async () => {
      await this.store.change(phrase, this.data)
      this.lock()
    })
  }
  async remove() {
    this.writable()
    this.controller.abort()
    await this.queue(async () => {
      await this.store.remove()
      this.lock()
    })
  }
  lock(all = true) {
    if (!this.alive) return
    this.control.abort()
    this.controller.abort()
    this.store.close()
    if (all) this.channel.postMessage('lock')
    this.channel.close()
    this.release?.()
    clearInterval(this.timer)
    revoke()
    this.onLock()
  }
}
