import test from 'node:test'
import assert from 'node:assert/strict'
import { affiliateLink } from '../scripts/UptimeRobot.tsx'

test('affiliate links require explicit configuration for the project Pages site', () => {
  const site = 'https://caripson.github.io/NocLoop/'
  assert.equal(affiliateLink(undefined, undefined), undefined)
  assert.equal(affiliateLink(site, ''), undefined)
  assert.equal(affiliateLink(site, 'sample-1'), 'https://uptimerobot.com/?red=sample-1')
  for (const base of [undefined, 'https://example.org/', site + 'fork/'])
    assert.throws(() => affiliateLink(base, 'sample-1'))
  for (const id of ['a&other=b', 'a#b', '/', 'a b', 'a"b', 'a'.repeat(49)])
    assert.throws(() => affiliateLink(site, id))
})
