import assert from 'node:assert/strict'
import { existsSync, globSync, readFileSync } from 'node:fs'
import { basename, dirname, resolve, sep } from 'node:path'
import { test } from 'node:test'

// The guides use inline Markdown links and single-source HTML pictures.
// Also run from source archives, where there is no Git index.
function references(file: string) {
  const page = readFileSync(file, 'utf8')
  return Array.from(page.matchAll(/(?:\]\(|\b(?:src|srcset)=")([^"\s)]+)/g), (match) => match[1]).filter(
    (target) => !/^(?:https?:|mailto:)/i.test(target),
  )
}

test('repository guides link to existing local files and headings', () => {
  for (const file of globSync(['*.md', 'docs/**/*.md', 'locales/*.md'])) {
    for (const ref of references(file)) {
      const [path, anchor] = ref.split('#').map(decodeURIComponent)
      const target = path ? resolve(dirname(file), path) : resolve(file)
      const context = file + ' → ' + ref
      assert.ok(target.startsWith(process.cwd() + sep) && existsSync(target), context)
      if (!anchor || !target.endsWith('.md')) continue
      const headings = Array.from(readFileSync(target, 'utf8').matchAll(/^#+ (.+)$/gm), (match) =>
        match[1]
          .trim()
          .toLowerCase()
          .replace(/[^\p{L}\p{N}_ -]/gu, '')
          .replaceAll(' ', '-'),
      )
      assert.ok(headings.includes(anchor), context)
    }
  }
})

test('English and Swedish guides use matching localised screenshots in both colour schemes', () => {
  const sets = new Map<string, Set<string>>()
  for (const file of ['README.md', 'docs/en.md', 'docs/sv.md']) {
    const pictures = new Set<string>()
    for (const ref of references(file).filter((path) => path.endsWith('.webp'))) {
      const name = basename(ref)
      const swedish = /-sv[.-]/.test(name)
      assert.equal(swedish, file === 'docs/sv.md', file + ' → ' + ref)
      assert.match(readFileSync(resolve(dirname(file), ref)).toString('ascii', 0, 12), /^RIFF[\s\S]{4}WEBP$/)
      pictures.add(name.replace(/-(en|sv)(?=[.-])/, ''))
    }
    for (const view of ['home', 'offline']) {
      assert.ok(pictures.has(view + '-light.webp') && pictures.has(view + '-dark.webp'), file + ' → ' + view)
    }
    if (file !== 'README.md') {
      for (const tool of ['designer', 'theme', 'language', 'translate', 'review', 'tour', 'chart', 'mcp']) {
        assert.ok(pictures.has(tool + '.webp') && pictures.has(tool + '-dark.webp'), file + ' → ' + tool)
      }
      sets.set(file, pictures)
    }
  }
  assert.deepEqual(sets.get('docs/en.md'), sets.get('docs/sv.md'))
})
