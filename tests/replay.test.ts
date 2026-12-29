import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { start } from '../apps/companion/server.ts'
import { Journal } from '../apps/companion/storage.ts'
import { modelSchema } from '../packages/contracts/model.ts'
import { wall } from '../packages/core/engine.ts'
import { replay } from '../fixtures/scenario.ts'
import { checkpoints, configuredModel, pollingTime, sample } from '../fixtures/v3.ts'

test('companion reconciles the 50-monitor rehearsal across cold restarts and a rate limit', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: pollingTime(0) })
  const directory = mkdtempSync(join(tmpdir(), 'nocloop-sequence-'))
  try {
    const seed = new Journal(directory)
    seed.write({ ...seed.state, model: { ...configuredModel(), revision: 1 } })
    seed.close()
    for (const second of checkpoints) {
      t.mock.timers.setTime(pollingTime(second))
      const service = await start({
        directory,
        token: 'synthetic-fixture-key',
        port: 0,
        fetch: async (url, init) => {
          assert.equal(init?.method, 'GET')
          const answer = sample(second, String(url))
          return Response.json('json' in answer ? answer.json : {}, {
            status: answer.status,
            headers: answer.headers,
          })
        },
      })
      try {
        for (let n = 0; n < 100 && service.health().source === 'cold'; n++) await delay(10)
        const res = await fetch('http://127.0.0.1:' + service.port + '/api/v1/snapshot')
        const body = await res.text()
        assert.doesNotMatch(body, /PRIVATE-CANARY|synthetic-fixture-key/)
        const m = modelSchema.parse(JSON.parse(body))
        const ref = replay(second, 'en')
        const actual = wall(m, Date.now()),
          expected = wall(ref.m, ref.now)
        assert.equal(m.error, second === 65 ? 'rate' : null)
        assert.equal(actual.mode, expected.mode)
        assert.equal(actual.lead?.priority, expected.lead?.priority)
        assert.equal(actual.all.length, expected.all.length)
        assert.equal(actual.parents.size, expected.parents.size)
      } finally {
        await service.close()
      }
    }
    const stored = new Journal(directory)
    try {
      assert.equal(stored.state.model.reports.length, 6)
      assert.equal(stored.state.model.incidents.length, 3)
      assert.ok(stored.state.model.incidents.every((i) => i.closed !== null))
    } finally {
      stored.close()
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
