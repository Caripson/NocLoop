import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { z } from 'zod'
import password from '@inquirer/password'
import { credential } from '../../packages/core/provider.ts'
import { fault } from '../../packages/contracts/model.ts'
import { atomic, dir, secret, secure, Journal } from './storage.ts'
import { start, pairCode } from './server.ts'
import { brand } from '../../brand.ts'
const schema = z.strictObject({
  version: z.literal(1),
  secret: z.literal('uptimerobot.key'),
  displays: z
    .array(
      z.strictObject({ port: z.int().min(1024).max(65535), profile: z.string().regex(/^[A-Za-z0-9_-]+$/) }),
    )
    .max(8),
})
async function run() {
  process.umask(0o077)
  const cmd = process.argv[2],
    directory = dir(),
    port = z.coerce
      .number()
      .int()
      .min(1024)
      .max(65535)
      .parse(process.env.NOCLOOP_PORT ?? 4178)
  const file = join(directory, 'config.json')
  const address = 'http://127.0.0.1:' + port
  if (cmd === 'diagnostics') {
    const response = await fetch(address + '/healthz', {
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
    })
    if (!response.ok) throw Error()
    const status = z
      .strictObject({
        ok: z.boolean(),
        mode: z.literal('local'),
        revision: z.int(),
        source: fault.nullable(),
        hasGrant: z.boolean().nullable(),
        freeMiB: z.int(),
        age: z.int().nonnegative().nullable(),
        outbox: z.literal(0),
        clock: z.enum(['unchecked', 'warning']),
        repaired: z.boolean(),
        textOnly: z.boolean(),
      })
      .parse(await response.json())
    console.log(JSON.stringify(status, null, 2))
    // Docker uses this command as a readiness check. A reachable service
    // can still have stale data, a denied key or a failed journal.
    if (!status.ok || status.hasGrant !== true || status.source !== null) process.exitCode = 1
    return
  }
  secure(directory)
  if (cmd === 'pair') {
    if (!process.stdout.isTTY) throw Error('Interactive terminal required')
    console.log('Engångskod · Pairing code (120 s):', pairCode(directory))
    return
  }
  if (cmd === 'import') {
    if (!process.stdin.isTTY || !process.stdout.isTTY || !process.argv[3]) throw Error()
    const { importSettings } = await import('./transfer.ts')
    await importSettings(
      process.argv[3],
      await password({ message: 'Valvets lösenfras / vault passphrase', mask: false }),
      directory,
    )
    console.log('Inställningar importerade · Settings imported. Review public labels before use.')
    return
  }
  if (cmd === 'setup') {
    if (!process.stdin.isTTY || !process.stdout.isTTY) throw Error()
    const token = await password({
      message: 'UptimeRobot v3 · skrivskyddad nyckel / read-only token',
      mask: false,
    })
    const key = credential.parse(token)
    const journal = new Journal(directory)
    try {
      if (!existsSync(file))
        atomic(
          directory,
          'config.json',
          JSON.stringify({ version: 1, secret: 'uptimerobot.key', displays: [] }, null, 2),
        )
      atomic(directory, 'uptimerobot.key', key)
      journal.write({
        ...journal.state,
        quota: { ...journal.budget(), denied: false },
        model: { ...journal.state.model, revision: journal.state.model.revision + 1, error: 'cold' },
      })
    } finally {
      journal.close()
    }
    console.log('Klart · Ready. npm run start:local')
    return
  }
  if (cmd !== 'start') throw Error()
  const mounted = process.env.NOCLOOP_TOKEN_FILE
  if (mounted && !existsSync(file))
    atomic(directory, 'config.json', JSON.stringify({ version: 1, secret: 'uptimerobot.key', displays: [] }))
  const config = schema.parse(JSON.parse(secret(file)))
  const key = credential.parse(secret(mounted ? resolve(mounted) : join(directory, config.secret)))
  const service = await start({
    directory,
    token: key,
    port,
    container: process.env.NOCLOOP_CONTAINER === '1' && existsSync('/.dockerenv'),
    displays: config.displays,
  })
  console.log(brand.name, address, '· npm run pair')
  if (service.health().repaired)
    console.warn('Ofullständig sista post borttagen · Recovered torn journal tail')
  const shutdown = () => {
    void service.close().then(() => process.exit(0))
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
}
run().catch(() => {
  console.error(
    'Start misslyckades. Kontrollera installation, port, lagring och rättigheter. · Check setup, port, storage and permissions. See docs/operations.md.',
  )
  process.exitCode = 1
})
