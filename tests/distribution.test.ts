import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, renameSync, writeFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { checkedSiteFiles, recordSite } from '../scripts/site-files.ts'

test('site packaging detects changed bytes, new files, renames and unexpected links', () => {
  const temp = mkdtempSync(join(tmpdir(), 'nocloop-site-'))
  const root = join(temp, 'dist')
  const original = join(root, 'index.html')
  const extra = join(root, 'private.webp')
  const receipt = join(temp, 'receipt')
  const check = () => checkedSiteFiles(root, receipt)
  try {
    mkdirSync(join(root, 'app'), { recursive: true })
    writeFileSync(original, 'landing')
    assert.throws(() => recordSite(root, receipt), /Incomplete/)
    writeFileSync(join(root, 'app', 'index.html'), 'vault')
    writeFileSync(join(root, 'mark.svg'), 'symbol')
    recordSite(root, receipt)
    assert.deepEqual(check(), ['app/index.html', 'index.html', 'mark.svg'])
    writeFileSync(extra, 'fictional capture')
    assert.throws(check, /changed/)
    rmSync(extra)
    writeFileSync(original, 'changed')
    assert.throws(check, /changed/)
    writeFileSync(original, 'landing')
    renameSync(join(root, 'mark.svg'), extra)
    assert.throws(check, /changed/)
    renameSync(extra, join(root, 'mark.svg'))
    assert.equal(check().length, 3)
    if (process.platform !== 'win32') {
      symlinkSync(original, extra)
      assert.throws(check, /regular files/)
    }
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})
