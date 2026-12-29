import { cpSync, writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs'
import { z } from 'zod'
import {
  modelSchema,
  command,
  packet,
  configSchema,
  observation,
  outage,
} from '../packages/contracts/model.ts'
import { brand } from '../brand.ts'
const local = process.argv.includes('--local')
const target = local ? 'dist-local' : 'dist'
if (!local) {
  cpSync('site/generated', target, { recursive: true })
  cpSync('screens', 'dist/screens', { recursive: true })
  cpSync('mark.svg', 'dist/mark.svg')
  writeFileSync('dist/.nojekyll', '')
}
const notices = [
  '@fontsource-variable/inter',
  '@fontsource/ibm-plex-mono',
  'lucide-preact',
  'json-bigint',
  'bignumber.js',
  'preact',
  'zod',
]
let text = readFileSync('LICENSE', 'utf8')
for (const n of notices) {
  const root = 'node_modules/' + n + '/'
  const pkg = JSON.parse(readFileSync(root + 'package.json', 'utf8'))
  const file = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENCE.md', 'LICENSE-MIT'].find((f) =>
    existsSync(root + f),
  )
  if (!file) throw Error('Missing notice: ' + n)
  text += '\n\n' + n + ' ' + pkg.version + ' · ' + pkg.license + '\n' + readFileSync(root + file, 'utf8')
}
writeFileSync(target + '/licenses.txt', text)
mkdirSync('artifacts/schemas', { recursive: true })
for (const [name, schema] of Object.entries({
  model: modelSchema,
  command,
  packet,
  config: configSchema,
  observation,
  outage,
})) {
  writeFileSync('artifacts/schemas/' + name + '-v1.json', JSON.stringify(z.toJSONSchema(schema), null, 2))
}
console.log(brand.name, brand.version, target)
