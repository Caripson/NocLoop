import { copyFileSync, writeFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, relative, join, sep } from 'node:path'
import { licenses } from './notices.ts'
import { z } from 'zod'
import {
  modelSchema,
  themeSchema,
  themeFile,
  command,
  packet,
  configSchema,
  observation,
  outage,
} from '../packages/contracts/model.ts'
import { brand } from '../brand.ts'
import { evidenceSchema } from '../packages/views/evidence.ts'
import { recordSite } from './site-files.ts'
const local = process.argv.includes('--local')
const target = local ? 'dist-local' : 'dist'
// Load the preference before first paint, including on deep links. The demo
// has no persistent storage access, even to the site's public colour setting.
const script = readFileSync('site/appearance.js')
const init = join(
  target,
  'assets',
  'appearance-' + createHash('sha256').update(script).digest('hex').slice(0, 12) + '.js',
)
writeFileSync(init, script)
for (const name of readdirSync(target, { recursive: true, encoding: 'utf8' })) {
  if (!name.endsWith('.html') || name === join('demo', 'index.html')) continue
  const file = join(target, name)
  const src = relative(dirname(file), init).split(sep).join('/')
  const html = readFileSync(file, 'utf8')
  if (!html.includes('<title>')) throw Error('Missing document title')
  writeFileSync(file, html.replace('<title>', '<script src="' + src + '"></script><title>'))
}
if (!local) {
  for (const file of ['robots.txt', 'sitemap.xml'])
    copyFileSync(join('site/generated', file), join(target, file))
  copyFileSync('mark.svg', 'dist/mark.svg')
  writeFileSync('dist/.nojekyll', '')
}
writeFileSync(target + '/licenses.txt', licenses())
mkdirSync('artifacts/schemas', { recursive: true })
for (const [name, schema] of Object.entries({
  model: modelSchema,
  theme: themeSchema,
  'theme-file': themeFile,
  command,
  packet,
  evidence: evidenceSchema,
  config: configSchema,
  observation,
  outage,
})) {
  writeFileSync('artifacts/schemas/' + name + '-v1.json', JSON.stringify(z.toJSONSchema(schema), null, 2))
}
if (!local) recordSite()
console.log(brand.name, brand.version, target)
