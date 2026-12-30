import { readFileSync, existsSync } from 'node:fs'
export function licenses(offline?: 'demo' | 'translate' | 'theme' | 'start', referrals = false) {
  const notices = [
    '@fontsource-variable/inter',
    '@fontsource/ibm-plex-mono',
    'lucide-preact',
    ...(offline === 'demo' || offline === 'start' ? [] : ['json-bigint', 'bignumber.js']),
    ...(referrals ? ['vanilla-cookieconsent'] : []),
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

  if (!offline) text += '\n\nLato · OFL-1.1\n' + readFileSync('packages/views/fonts/OFL.txt', 'utf8')
  return text
}
