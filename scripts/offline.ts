import { build } from 'vite'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { brand } from '../brand.ts'
import { licenses } from './notices.ts'
const result = await build({
  configFile: false,
  envDir: false,
  publicDir: false,
  plugins: [
    {
      name: 'simulation-messages-only',
      enforce: 'pre',
      load(id) {
        if (!id.endsWith('.json') || resolve(dirname(id)) !== resolve('locales')) return null
        const pack = JSON.parse(readFileSync(id, 'utf8'))
        pack.messages = Object.fromEntries(
          Object.entries(pack.messages).filter(([key]) => /^(wall|fault|sample|demo|defaults)\./.test(key)),
        )
        return JSON.stringify(pack)
      },
    },
  ],
  build: {
    write: false,
    target: 'es2022',
    lib: { entry: 'apps/web/demo.tsx', formats: ['iife'], name: 'Tour' },
    minify: true,
  },
})
const bundled = Array.isArray(result) ? result[0] : result
if (!('output' in bundled)) throw Error('Missing output')
const files = bundled.output
const js = files.find((v) => v.type === 'chunk')?.code
const sheet = files.find((v) => v.fileName.endsWith('.css'))
if (!js || !sheet || sheet.type !== 'asset' || /<\/script/i.test(js)) throw Error('Bundle')
const css = String(sheet.source)
const hash = (text: string) => "'sha256-" + createHash('sha256').update(text).digest('base64') + "'"
const csp =
  "default-src 'none'; script-src " +
  hash(js) +
  '; style-src ' +
  hash(css) +
  "; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'"
mkdirSync('artifacts', { recursive: true })
writeFileSync(
  'artifacts/' + brand.name + '-demo.html',
  '<!doctype html><html lang="sv"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' +
    csp +
    '"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    brand.name +
    ' · Demo</title><style>' +
    css +
    '</style><div id="root"></div><details class="credits"><summary>Licenser · Licenses</summary><pre>' +
    licenses(true).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') +
    '</pre></details><script>' +
    js +
    '</script></html>',
)
