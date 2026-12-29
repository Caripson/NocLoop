import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, open, portable, blank } from '../apps/web/vault.ts'
test('authenticated metadata, bounded parameters, nonextractable keys and portable backups', async () => {
  const phrase = 'Only for synthetic tests'
  const data = blank('sv')
  data.token = 'ONLY-TEST-CANARY'
  const { e, key } = await fresh(phrase, data)
  assert.equal(key.extractable, false)
  assert.ok(!JSON.stringify(e).includes(data.token))
  assert.deepEqual((await open(e, phrase)).data, data)
  await assert.rejects(open(e, 'Wrong test phrase'))
  for (const patch of [
    { format: 2 },
    { iterations: 900000000 },
    { vault: crypto.randomUUID() },
    { revision: 3 },
    { ciphertext: 'abc' + e.ciphertext.slice(3) },
  ]) {
    await assert.rejects(open({ ...e, ...patch }, phrase))
  }
  const archive = await fresh(phrase, portable(data))
  assert.notEqual(archive.e.iv, e.iv)
  assert.notEqual(archive.e.salt, e.salt)
  assert.equal((await open(archive.e, phrase)).data.token, '')
})
