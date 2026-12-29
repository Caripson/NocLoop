import { execFileSync } from 'node:child_process'
import { lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { createHash } from 'node:crypto'
import { brand } from '../brand.ts'
mkdirSync('artifacts', { recursive: true })
const name = brand.name + '-' + brand.version
const raw = execFileSync(process.execPath, [
  process.env.npm_execpath!,
  'sbom',
  '--sbom-format=cyclonedx',
  '--omit=dev',
])
// npm can use the checkout folder as the root component name. Keep the
// actual generation time and serial number, but never embed a workspace name.
const sbom = JSON.parse(raw.toString('utf8'))
if (sbom.bomFormat !== 'CycloneDX' || sbom.metadata?.component?.version !== brand.version)
  throw Error('Unexpected root component')
sbom.metadata.component.name = brand.name
writeFileSync('artifacts/sbom.cdx.json', JSON.stringify(sbom, null, 2) + '\n')

function packagePages(out: string) {
  if (!lstatSync('dist').isDirectory()) throw Error('Missing built site')
  const paths = readdirSync('dist', { recursive: true, withFileTypes: true })
    .flatMap((entry) => {
      if (entry.isDirectory()) return []
      if (!entry.isFile()) throw Error('Only regular files can enter the site archive')
      return [relative('dist', join(entry.parentPath, entry.name)).split(sep).join('/')]
    })
    .sort()
  if (!paths.includes('index.html') || !paths.includes('app/index.html')) throw Error('Incomplete site')
  // Use only generated files. A plain tar of the working directory would
  // include the local username, group, file modes and build timestamps.
  const tree = execFileSync('git', ['hash-object', '-t', 'tree', '--stdin'], {
    input: '',
    encoding: 'utf8',
  }).trim()
  const timestamp = execFileSync('git', ['show', '-s', '--format=%cI', 'HEAD'], { encoding: 'utf8' }).trim()
  execFileSync('git', [
    '-c',
    'tar.umask=0022',
    'archive',
    '--format=tar.gz',
    '--mtime=' + timestamp,
    ...paths.flatMap((file) => [
      '--prefix=' + file.slice(0, file.lastIndexOf('/') + 1),
      '--add-file=dist/' + file,
    ]),
    '--prefix=',
    '-o',
    out,
    tree,
  ])
}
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
for (const file of files) {
  if (!lstatSync('artifacts/' + file).isFile()) throw Error('Expected regular preview files')
}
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
  else packagePages('artifacts/' + out)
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
