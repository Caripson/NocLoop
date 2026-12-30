import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { join, dirname, resolve } from 'node:path'
import { brand } from '../brand.ts'
import { checkedSiteFiles } from './site-files.ts'
function requireCondition(condition: boolean, reason: string) {
  if (!condition) throw Error(reason)
}
function files(root: string): string[] {
  return readdirSync(root).flatMap((name) => {
    const p = join(root, name)
    return statSync(p).isDirectory() ? files(p) : [p]
  })
}
const git = existsSync('.git')
  ? execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean)
  : []
const published = checkedSiteFiles()
const dist = published.map((file) => join('dist', file))
const browserScript = readFileSync('dist/app/index.html', 'utf8').match(
  /<script type="module"[^>]+src="\.\.\/(assets\/[^"]+\.js)"/,
)?.[1]
requireCondition(!!browserScript, 'Missing browser entry point')
const examples = new Set(
  ['en', 'sv'].flatMap((code) =>
    ['patrol', 'incident', 'recovery'].flatMap((scene) =>
      ['', '-light'].map((scheme) => 'screens/' + scene + '-' + code + scheme + '.webp'),
    ),
  ),
)
for (const path of examples) {
  const file = join('dist', path)
  requireCondition(
    dist.includes(file) && readFileSync(file).equals(readFileSync(path)),
    'Missing or changed example: ' + path,
  )
}
for (const path of published) {
  if (path.endsWith('.webp') || path.startsWith('screens/'))
    requireCondition(examples.has(path), 'Unexpected preview asset')
}
const offline = 'artifacts/' + brand.name + '-demo.html'
const editor = 'artifacts/' + brand.name + '-translate.html'
const designer = 'artifacts/' + brand.name + '-theme.html'
const start = 'artifacts/Start.html'
const standalone = [offline, editor, designer, start]
const partner = process.env.NOCLOOP_UPTIMEROBOT_AFFILIATE_ID
const about = new Set([join('dist', 'about', 'index.html'), join('dist', 'sv', 'about', 'index.html')])
for (const file of [...git, ...dist, ...files('dist-local'), ...standalone]) {
  requireCondition(!/(?:^|\/)\.env|\.key$|\.pem$|\.log$|\.vault$|\.har$/.test(file), 'Private file: ' + file)
  const body = readFileSync(file, 'utf8')
  if (dist.includes(file) || file.startsWith(join('dist-local', '/')) || standalone.includes(file)) {
    const enabled = partner && about.has(file)
    requireCondition(
      (body.match(/\?red=/g) ?? []).length === (enabled ? 1 : 0) &&
        (!enabled || body.includes('href="https://uptimerobot.com/?red=' + partner + '"')),
      'Unexpected UptimeRobot referral in ' + file,
    )
  }
  requireCondition(
    !/(?:gh[pousr]_[A-Za-z0-9]{28,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|github_pat_[A-Za-z0-9_]{45,}|Bearer [A-Za-z0-9._-]{26,}|(?:UPTIMEROBOT_READ_ONLY_KEY|main-key)\s*=\s*[A-Za-z0-9_-]{12,})/.test(
      body,
    ),
    'Potential credential in ' + file,
  )
  if (standalone.includes(file)) {
    requireCondition(body.startsWith('<!doctype html><html lang="en">'), 'Offline default language: ' + file)
    for (const tag of ['script', 'style']) {
      const code = body.split('<' + tag + '>')[1]?.split('</' + tag + '>')[0]
      const hash = code && createHash('sha256').update(code).digest('base64')
      requireCondition(!!hash && body.includes(tag + "-src 'sha256-" + hash + "'"), 'Embedded hash: ' + file)
    }
    requireCondition(
      body.includes("connect-src 'none'") &&
        body.includes("form-action 'none'") &&
        !/\bfetch\(|indexedDB\.open|localStorage|sessionStorage|BroadcastChannel|api\.uptimerobot\.com|unsafe-inline|unsafe-eval/i.test(
          body,
        ),
      'Standalone file: ' + file,
    )
  }
  if (file === editor || file === designer)
    requireCondition(
      body.includes('json-bigint 1.0.0') && body.includes('bignumber.js ') && body.includes('zod '),
      'Editor licenses',
    )
  if (file === designer)
    requireCondition(
      body.includes('img-src data:;') &&
        !/indexedDB|api\/v1\/|127\.0\.0\.1|localhost|data:font\/ttf/i.test(body),
      'Theme file isolation',
    )
  if (file === offline || file === start)
    requireCondition(
      body.includes("connect-src 'none'") &&
        body.includes("script-src 'sha256-") &&
        !/api\.uptimerobot\.com|indexedDB|BroadcastChannel|localhost|127\.0\.0\.1|unsafe-inline|unsafe-eval/i.test(
          body,
        ),
      'Offline isolation',
    )
  if (file.endsWith('licenses.txt')) requireCondition(body.includes('Lato · OFL-1.1'), 'Missing font license')
  if (!dist.includes(file)) continue
  if (file.endsWith('.js')) {
    // The operator may open this one connector window by hand. Keep the
    // prohibition on every other loopback URL and on the companion API.
    const script = file === join('dist', browserScript!) ? body.replace('http://127.0.0.1:4197/', '') : body
    requireCondition(
      !/localhost|127\.0\.0\.1|\/api\/v1\/pair|api\.emailjs|mailgun\.net|smtp:|amazonaws\.com|TESTCANARY|FAKE-local-token|only-TEST-KEY|X-CSRF-Token/i.test(
        script,
      ),
      'Hosted isolation: ' + file,
    )
  }
  if (!file.endsWith('.html')) continue
  if (file === join('dist', 'demo', 'index.html')) {
    requireCondition(!body.includes('assets/appearance-'), 'Demo preference isolation')
  }
  requireCondition(
    body.includes("form-action 'none'") &&
      body.includes("script-src 'self'") &&
      !body.includes('unsafe-inline') &&
      !body.includes('unsafe-eval'),
    'CSP: ' + file,
  )
  requireCondition(
    !/<script[^>]+src="https?:|<input|<form|<iframe/i.test(body),
    'Remote script or form in static HTML: ' + file,
  )
  for (const [, url] of body.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (url.startsWith('https://') || url.startsWith('#')) continue
    const target = resolve(dirname(file), url.split('#')[0])
    requireCondition(
      !url.startsWith('/') &&
        target.startsWith(resolve('dist')) &&
        existsSync(url.split('#')[0].endsWith('/') ? join(target, 'index.html') : target),
      'Broken link: ' + file + ' ' + url,
    )
  }
}
for (const route of [
  '',
  'en/',
  'sv/',
  'sv/guide/',
  'sv/about/',
  'guide/',
  'en/guide/',
  'about/',
  'en/about/',
  'app/',
  'demo/',
  'theme/',
  'translate/',
]) {
  const html = readFileSync('dist/' + route + 'index.html', 'utf8')
  requireCondition(
    html.includes('lang="' + (route.startsWith('sv/') ? 'sv' : 'en') + '"') && html.includes(brand.name),
    'Locale: ' + route,
  )
}
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
const licenses = new Set<string>()
for (const [path, pkg] of Object.entries(lock.packages) as [
  string,
  { license?: string; integrity?: string },
][]) {
  if (!path.includes('node_modules/') || path.startsWith('node_modules/@nocloop/')) continue
  requireCondition(!!pkg.integrity, 'Unpinned package: ' + path)
  requireCondition(!!pkg.license && !/AGPL|SSPL|BUSL|UNLICENSED/.test(pkg.license), 'Review license: ' + path)
  licenses.add(pkg.license!)
}
console.log(
  'Scanned',
  git.length,
  'tracked files and',
  dist.length,
  'hosted files. Licenses:',
  [...licenses].sort().join(', '),
)
