import { cpSync, writeFileSync, mkdirSync } from 'node:fs'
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
const local = process.argv.includes('--local')
const target = local ? 'dist-local' : 'dist'
if (!local) {
  cpSync('site/generated', target, { recursive: true })
  cpSync('screens', 'dist/screens', { recursive: true })
  cpSync('mark.svg', 'dist/mark.svg')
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
console.log(brand.name, brand.version, target)
