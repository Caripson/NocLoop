import test from 'node:test'
import assert from 'node:assert/strict'
import { affiliateId } from '../scripts/UptimeRobot.tsx'

test('affiliate links require explicit configuration for the project Pages site', () => {
  const site = 'https://caripson.github.io/NocLoop/'
  assert.equal(affiliateId(undefined, undefined), undefined)
  assert.equal(affiliateId(site, ''), undefined)
  assert.equal(affiliateId(site, 'sample-1'), 'sample-1')
  for (const base of [undefined, 'https://example.org/', site + 'fork/'])
    assert.throws(() => affiliateId(base, 'sample-1'))
  for (const id of ['a&other=b', 'a#b', '/', 'a b', 'a"b', 'a'.repeat(49)])
    assert.throws(() => affiliateId(site, id))
})
