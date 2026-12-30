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
import { iconSizes } from './site-assets.ts'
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
  if (!name.endsWith('.html')) continue
  const file = join(target, name)
  const src = relative(dirname(file), init).split(sep).join('/')
  let html = readFileSync(file, 'utf8')
  if (!html.includes('<title>')) throw Error('Missing document title')
  if (!local) {
    const sizes = iconSizes.map((n) => n + 'x' + n).join(' ')
    const link = (path: string, type: string, size: string) => {
      const href = relative(dirname(file), join(target, path)).split(sep).join('/')
      return '<link rel="icon" type="image/' + type + '" sizes="' + size + '" href="' + href + '">'
    }
    html = html.replace(
      '</head>',
      link('favicon.ico', 'x-icon', sizes) +
        link('favicon-96.png', 'png', '96x96') +
        link('favicon.svg', 'svg+xml', 'any') +
        '</head>',
    )
  }
  if (name !== join('demo', 'index.html'))
    html = html.replace('<title>', '<script src="' + src + '"></script><title>')
  writeFileSync(file, html)
}
if (!local) {
  for (const file of [
    'robots.txt',
    'sitemap.xml',
    'favicon.ico',
    'favicon-96.png',
    'favicon.svg',
    '404.html',
  ])
    copyFileSync(join('site/generated', file), join(target, file))
  copyFileSync('site/404.css', 'dist/404.css')
  copyFileSync('mark.svg', 'dist/mark.svg')
  writeFileSync('dist/.nojekyll', '')
}
writeFileSync(
  target + '/licenses.txt',
  licenses(undefined, !local && !!process.env.NOCLOOP_UPTIMEROBOT_AFFILIATE_ID),
)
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
