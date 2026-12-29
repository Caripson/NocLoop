import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { brand } from '../brand.ts'
mkdirSync('artifacts', { recursive: true })
const name = brand.name + '-' + brand.version
const sbom = execFileSync(process.execPath, [
  process.env.npm_execpath!,
  'sbom',
  '--sbom-format=cyclonedx',
  '--omit=dev',
])
writeFileSync('artifacts/sbom.cdx.json', sbom)
const files = [
  'sbom.cdx.json',
  'Start.html',
  brand.name + '-demo.html',
  brand.name + '-translate.html',
  brand.name + '-theme.html',
]
// Create the offline handoff from an explicit allowlist. No local settings,
// generated reports, screenshots or installation files belong in this ZIP.
const kit = name + '-offline'
execFileSync('git', [
  'archive',
  '--format=zip',
  '--prefix=' + kit + '/',
  ...files.filter((f) => f.endsWith('.html')).map((f) => '--add-file=artifacts/' + f),
  '-o',
  'artifacts/' + kit + '.zip',
  'HEAD',
  '--',
  'LICENSE',
])
files.push(kit + '.zip')
for (const type of ['source', 'pages']) {
  const out = name + '-' + type + '.tar.gz'
  if (type === 'source')
    execFileSync('git', [
      'archive',
      '--format=tar.gz',
      '--prefix=' + name + '/',
      '-o',
      'artifacts/' + out,
      'HEAD',
    ])
  else execFileSync('tar', ['-czf', 'artifacts/' + out, '-C', 'dist', '.'])
  files.push(out)
}
const lines = files.map(
  (f) =>
    createHash('sha256')
      .update(readFileSync('artifacts/' + f))
      .digest('hex') +
    '  ' +
    f,
)
writeFileSync('artifacts/SHA256SUMS', lines.join('\n') + '\n')
console.log(lines.join('\n'))
